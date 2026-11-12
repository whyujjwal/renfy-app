/**
 * Dictation: stream the microphone to Deepgram and collect what was said. No React in here, and every outside
 * thing (token, microphone, socket) comes in through `DictationEnv`, so it is tested with fakes.
 *
 * Patterns kept from LearnHarness's dictation (AGPL-3.0): audio captured before the socket opens is queued and
 * sent in order; the words are held and handed over once, when dictation ends; stopping turns the microphone off
 * first, then asks Deepgram to flush, with a short safety timer in case the socket never closes.
 */
import { deepgramListenUrl, type DictationLanguage } from "@renfy/core/dictation";

export const DICTATION_KEYLESS = "Dictation needs a Deepgram key. Add one in Settings, Dictation.";

export interface SocketLike {
	readyState: number;
	send(data: string | ArrayBuffer): void;
	close(): void;
	onopen: (() => void) | null;
	onmessage: ((e: { data: string }) => void) | null;
	onclose: (() => void) | null;
	onerror: (() => void) | null;
}

export interface DictationEnv {
	/** A short-lived token from the server. Rejects with an ApiError status 409 when no key is saved. */
	fetchToken(): Promise<string>;
	/** Start capturing. `onAudio` gets 16 kHz mono 16-bit frames; `onLevel` gets 0..1 loudness. */
	openMic(onAudio: (frame: ArrayBuffer) => void, onLevel: (rms: number) => void): Promise<{ stop(): void }>;
	openSocket(url: string, token: string): SocketLike;
}

export type DictationState = "idle" | "connecting" | "listening" | "stopping";

const OPEN = 1;
/** About 32 seconds of audio at 128 ms a frame. */
const QUEUE_MAX = 256;

function micMessage(e: unknown): string {
	if (e instanceof DOMException && (e.name === "NotAllowedError" || e.name === "SecurityError")) return "The microphone is blocked. Allow it for this site in your browser, then try again.";
	if (e instanceof DOMException && e.name === "NotFoundError") return "No microphone was found. Plug one in, then try again.";
	return "The microphone could not start. Check it, then try again.";
}

export class DictationSession {
	/** Latest loudness, 0..1. The meter reads this; it is never reset to zero. */
	level = 0;
	private state: DictationState = "idle";
	private gen = 0;
	private mic: { stop(): void } | null = null;
	private socket: SocketLike | null = null;
	private queue: ArrayBuffer[] = [];
	private words: string[] = [];
	private reconnects = 0;
	private finish: ((text: string) => void) | null = null;
	private ended: Promise<string> | null = null;
	private timer: ReturnType<typeof setTimeout> | null = null;

	constructor(
		private readonly env: DictationEnv,
		private readonly language: DictationLanguage | string,
		private readonly onState: (s: DictationState) => void,
		private readonly opts: { closeWaitMs?: number } = {},
	) {}

	private set(s: DictationState) {
		this.state = s;
		this.onState(s);
	}

	async start(): Promise<void> {
		const gen = ++this.gen;
		this.set("connecting");
		const [token, mic] = await Promise.allSettled([
			this.env.fetchToken(),
			this.env.openMic(
				(frame) => this.audio(frame),
				(rms) => void (this.level = rms),
			),
		]);
		if (mic.status === "fulfilled") this.mic = mic.value;
		if (gen !== this.gen) {
			// Cancelled while setting up.
			if (mic.status === "fulfilled") mic.value.stop();
			return;
		}
		if (token.status === "rejected" || mic.status === "rejected") {
			this.teardown();
			this.set("idle");
			if (token.status === "rejected") {
				const status = (token.reason as { status?: number })?.status;
				throw new Error(status === 409 ? DICTATION_KEYLESS : status === 429 ? "That is a lot in a short time. Wait a minute, then try again." : "Dictation could not start. Check your connection, then try again.");
			}
			throw new Error(micMessage((mic as PromiseRejectedResult).reason));
		}
		this.connect(token.value, gen);
	}

	private connect(token: string, gen: number) {
		const socket = this.env.openSocket(deepgramListenUrl(this.language as DictationLanguage), token);
		this.socket = socket;
		socket.onopen = () => {
			if (gen !== this.gen || this.socket !== socket) return;
			const pending = this.queue;
			this.queue = [];
			for (const frame of pending) socket.send(frame);
			if (this.state === "connecting") this.set("listening");
		};
		socket.onmessage = (e) => {
			if (gen !== this.gen) return;
			try {
				const msg = JSON.parse(e.data) as { is_final?: boolean; channel?: { alternatives?: Array<{ transcript?: string }> } };
				const text = msg.channel?.alternatives?.[0]?.transcript?.trim();
				if (msg.is_final && text) this.words.push(text);
			} catch {
				// Not a transcript message (metadata); ignore it.
			}
		};
		socket.onclose = () => {
			if (gen !== this.gen || this.socket !== socket) return;
			if (this.state === "stopping") return this.complete();
			if (this.state === "listening" && this.reconnects < 1) {
				this.reconnects += 1;
				this.socket = null;
				void this.env.fetchToken().then(
					(t) => gen === this.gen && this.connect(t, gen),
					() => gen === this.gen && this.complete(),
				);
				return;
			}
			this.complete();
		};
		socket.onerror = () => {};
	}

	private audio(frame: ArrayBuffer) {
		const s = this.socket;
		if (s && s.readyState === OPEN) s.send(frame);
		else {
			this.queue.push(frame);
			if (this.queue.length > QUEUE_MAX) this.queue.shift();
		}
	}

	private teardown() {
		if (this.timer) clearTimeout(this.timer);
		this.timer = null;
		this.mic?.stop();
		this.mic = null;
		const s = this.socket;
		this.socket = null;
		if (s && s.readyState !== 3) {
			try {
				s.close();
			} catch {
				// already closing
			}
		}
		this.queue = [];
	}

	private complete() {
		this.teardown();
		const text = this.words.join(" ");
		this.words = [];
		this.reconnects = 0;
		this.set("idle");
		this.finish?.(text);
		this.finish = null;
	}

	/** End and keep the words: resolves with what was said once Deepgram has sent its last phrase. */
	stop(): Promise<string> {
		if (this.ended) return this.ended;
		if (this.state === "idle") return Promise.resolve("");
		if (this.state === "connecting" && !this.socket) {
			this.cancel();
			return Promise.resolve("");
		}
		const promise = new Promise<string>((resolve) => {
			this.finish = (text) => {
				this.ended = null;
				resolve(text);
			};
		});
		this.ended = promise;
		this.set("stopping");
		// The microphone first, so nothing more is captured; then ask Deepgram to flush.
		this.mic?.stop();
		this.mic = null;
		const s = this.socket;
		if (s && s.readyState === OPEN) {
			try {
				s.send(JSON.stringify({ type: "CloseStream" }));
				this.timer = setTimeout(() => this.complete(), this.opts.closeWaitMs ?? 3000);
			} catch {
				this.complete();
			}
		} else {
			this.complete();
		}
		return promise;
	}

	/** End and throw the words away. */
	cancel(): void {
		this.gen += 1;
		this.words = [];
		this.teardown();
		this.set("idle");
		this.finish?.("");
		this.finish = null;
		this.ended = null;
	}
}
