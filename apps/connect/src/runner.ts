/**
 * The serving loop. It only relays model calls: poll Renfy, check the request is a well-formed model request,
 * hand it to a provider, stream the provider's events back. It has no way to run a command, read a file or
 * call a tool on Renfy's behalf; a tool request from a model is sent back to Renfy as an event and goes no further.
 */
import { CONNECT_LIMITS, type ConnectEvent, type ConnectPollJob, type ConnectProviderReport, type ConnectSeqEvent } from "@renfy/core/connect";
import { Throttled, Unpaired, type RenfyClient } from "./client.ts";
import { checkRequest, Limiter, sanitizeEvent, Scrubber } from "./guard.ts";
import type { Provider } from "./providers/types.ts";

export interface RunnerOptions {
	client: RenfyClient;
	providers: Provider[];
	log?: (line: string) => void;
	maxConcurrent?: number;
	requestTimeoutMs?: number;
	/** How long reported models are reused. */
	reportTtlMs?: number;
	flushMs?: number;
	sleep?: (ms: number, signal: AbortSignal) => Promise<void>;
}

const defaultSleep = (ms: number, signal: AbortSignal) =>
	new Promise<void>((resolve) => {
		if (signal.aborted) return resolve();
		const t = setTimeout(resolve, ms);
		signal.addEventListener("abort", () => (clearTimeout(t), resolve()), { once: true });
	});

export class Runner {
	readonly limiter: Limiter;
	private readonly log: (line: string) => void;
	private readonly stop = new AbortController();
	private readonly running = new Set<Promise<void>>();
	private report: ConnectProviderReport[] = [];
	private reportAt = 0;
	private readonly scrubber = new Scrubber();
	private readonly opts: RunnerOptions;

	constructor(opts: RunnerOptions) {
		this.opts = opts;
		this.limiter = new Limiter(opts.maxConcurrent ?? CONNECT_LIMITS.maxConcurrent);
		this.log = opts.log ?? (() => {});
	}

	stopAll() {
		this.stop.abort();
	}

	/** What this computer can serve right now: providers that are ready, with their models. */
	async providerReport(force = false): Promise<ConnectProviderReport[]> {
		const ttl = this.opts.reportTtlMs ?? 60_000;
		if (!force && this.report.length >= 0 && Date.now() - this.reportAt < ttl && this.reportAt > 0) return this.report;
		const out: ConnectProviderReport[] = [];
		for (const p of this.opts.providers) {
			try {
				const models = await p.models();
				if (models.length) out.push({ id: p.id, label: p.label, models: models.slice(0, 200) });
				this.scrubber.add(...(p.secrets?.() ?? []));
			} catch {
				// a provider that fails is simply not offered
			}
		}
		this.report = out;
		this.reportAt = Date.now();
		return out;
	}

	async run(): Promise<void> {
		const sleep = this.opts.sleep ?? defaultSleep;
		let backoff = 1000;
		while (!this.stop.signal.aborted) {
			try {
				const providers = await this.providerReport();
				const busy = this.limiter.full;
				const job = await this.opts.client.poll({ providers, ...(busy ? { busy: true } : {}) }, this.stop.signal);
				backoff = 1000;
				if (busy) await sleep(1000, this.stop.signal);
				if (job) this.dispatch(job);
			} catch (e) {
				if (this.stop.signal.aborted) break;
				if (e instanceof Unpaired) throw e;
				const wait = e instanceof Throttled ? 30_000 : backoff;
				this.log(e instanceof Throttled ? "Renfy asked for a pause. Waiting 30 seconds." : "Cannot reach Renfy. Trying again shortly.");
				backoff = Math.min(backoff * 2, 30_000);
				await sleep(wait, this.stop.signal);
			}
		}
		await Promise.allSettled([...this.running]);
	}

	private dispatch(job: ConnectPollJob) {
		const p = this.serve(job).catch(() => {});
		this.running.add(p);
		void p.finally(() => this.running.delete(p));
	}

	/** One request, start to finish. Always ends the job on Renfy's side with exactly one stop or error event. */
	async serve(job: ConnectPollJob): Promise<void> {
		const seqEvents: ConnectSeqEvent[] = [];
		let seq = 0;
		let terminal = false;
		const cancel = new AbortController();
		let flushing: Promise<void> = Promise.resolve();
		const flush = () => {
			if (seqEvents.length === 0) return flushing;
			const batch = seqEvents.splice(0, CONNECT_LIMITS.maxEventBatch);
			flushing = flushing.then(async () => {
				for (let attempt = 0; attempt < 4; attempt++) {
					try {
						const r = await this.opts.client.postEvents(job.jobId, batch);
						if (r.cancel) cancel.abort();
						return;
					} catch (e) {
						if (e instanceof Unpaired) return;
						await new Promise((res) => setTimeout(res, 300 * 2 ** attempt));
					}
				}
			});
			return flushing;
		};
		const emit = (raw: unknown) => {
			if (terminal) return;
			const ev = sanitizeEvent(raw, this.scrubber);
			if (!ev) return;
			if (ev.type === "stop" || ev.type === "error") terminal = true;
			seqEvents.push({ seq: seq++, event: ev });
			if (seqEvents.length >= 20 || terminal) void flush();
		};
		const timer = setInterval(() => void flush(), this.opts.flushMs ?? 150);

		const checked = checkRequest(job.request);
		if (!checked.ok) {
			emit({ type: "error", message: checked.reason });
		} else {
			const release = this.limiter.tryEnter();
			const provider = this.opts.providers.find((p) => p.id === checked.request.provider);
			if (!release) emit({ type: "error", message: "This computer is busy with other requests. Try again in a moment." });
			else if (!provider) emit({ type: "error", message: "This computer does not offer that provider." });
			else {
				const abort = AbortSignal.any([cancel.signal, this.stop.signal]);
				const timeout = AbortSignal.timeout(this.opts.requestTimeoutMs ?? CONNECT_LIMITS.requestTimeoutMs);
				const signal = AbortSignal.any([abort, timeout]);
				try {
					this.scrubber.add(...(provider.secrets?.() ?? []));
					for await (const ev of provider.stream(checked.request, signal)) {
						if (signal.aborted) break;
						emit(ev);
						if (terminal) break;
					}
					this.scrubber.add(...(provider.secrets?.() ?? []));
					if (!terminal) {
						emit(timeout.aborted ? { type: "error", message: "The model took too long to answer. Try again with a shorter message." } : signal.aborted ? { type: "error", message: "The request was cancelled." } : { type: "error", message: "The model stopped before it finished. Try again." });
					}
				} catch (e) {
					this.scrubber.add(...(provider.secrets?.() ?? []));
					emit({ type: "error", message: timeout.aborted ? "The model took too long to answer. Try again with a shorter message." : signal.aborted ? "The request was cancelled." : `The model could not answer. ${this.scrubber.scrub(e instanceof Error ? e.message : "").slice(0, 200)}`.trim() });
				} finally {
					release();
				}
			}
		}
		clearInterval(timer);
		await flush();
		await flushing;
		this.log(`Finished a request for ${checked.ok ? checked.request.provider : "an invalid request"}.`);
	}
}

export type { ConnectEvent };
