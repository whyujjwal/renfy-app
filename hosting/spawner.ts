/**
 * One private Renfy server process per person, started on demand and stopped
 * when idle. Each child is the Next standalone build (<appDir>/server.js)
 * with its own data folder, key file, HOME and access secret. Node built-ins
 * only.
 */
import { spawn, type ChildProcess } from "node:child_process";
import { randomBytes } from "node:crypto";
import * as fs from "node:fs";
import net from "node:net";
import * as path from "node:path";
import type { Entitlement } from "./plans.ts";

/** Search keys are not AI-provider keys: they stay for people on Own key. */
export const SEARCH_KEY_NAMES: readonly string[] = ["TAVILY_API_KEY", "BRAVE_API_KEY", "EXA_API_KEY", "FIRECRAWL_API_KEY", "OLLAMA_API_KEY"];

export interface Child {
	port: number;
	secret: string;
	lastUsed: number;
}
export type ChildStatus = "stopped" | "starting" | "running";

export interface SpawnerOptions {
	appDir: string;
	usersDir: string;
	nodePath?: string;
	/** Shared keys passed to every child (for example OPENAI_API_KEY). */
	sharedEnv: Record<string, string>;
	sourceUrl?: string;
	/** Extra environment for one person's process (for example their TZ), read each time it starts. */
	envFor?: (userId: string) => Record<string, string>;
	/** What this person may use (plan, budget, models), or undefined for no limits. Written to their entitlement file at every start. */
	entitlementFor?: (userId: string) => Entitlement | undefined;
	idleMs: number;
	startTimeoutMs?: number;
	fetchImpl?: typeof fetch;
}

interface Entry {
	proc: ChildProcess;
	child: Child;
	state: "starting" | "running";
	/** Whether this process was started holding the shared AI keys. */
	sharedKey: boolean;
	ready: Promise<Child>;
	exited: Promise<void>;
}

const SECRET_HEADER = "x-renfy-desktop";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function freePort(): Promise<number> {
	return new Promise((resolve, reject) => {
		const srv = net.createServer();
		srv.once("error", reject);
		srv.listen(0, "127.0.0.1", () => {
			const { port } = srv.address() as net.AddressInfo;
			srv.close(() => resolve(port));
		});
	});
}

export function createSpawner(opts: SpawnerOptions) {
	const nodePath = opts.nodePath ?? process.execPath;
	const startTimeoutMs = opts.startTimeoutMs ?? 60000;
	const doFetch = opts.fetchImpl ?? fetch;
	const entries = new Map<string, Entry>();
	const failures = new Map<string, string>();
	/** Starts that have not yet registered their process, so two quick requests share one start. */
	const starting = new Map<string, Promise<Entry>>();

	function folders(userId: string) {
		const root = path.join(opts.usersDir, userId);
		return { root, entitlement: path.join(root, "entitlement.json"), usage: path.join(root, "usage.jsonl"), data: path.join(root, "data"), home: path.join(root, "home"), logs: path.join(root, "logs"), auth: path.join(root, "auth.json") };
	}

	function writeEntitlementFile(userId: string, entitlement: Entitlement): void {
		const f = folders(userId);
		fs.mkdirSync(f.root, { recursive: true });
		const tmp = `${f.entitlement}.${process.pid}.tmp`;
		fs.writeFileSync(tmp, `${JSON.stringify(entitlement, null, 2)}\n`, { mode: 0o600 });
		fs.renameSync(tmp, f.entitlement);
	}

	function probe(child: Child, signal?: AbortSignal): Promise<Response> {
		return doFetch(`http://127.0.0.1:${child.port}/api/platform`, { headers: { [SECRET_HEADER]: child.secret }, signal });
	}

	async function start(userId: string): Promise<Entry> {
		const f = folders(userId);
		for (const d of [f.data, f.home, f.logs]) fs.mkdirSync(d, { recursive: true });
		const port = await freePort();
		const child: Child = { port, secret: randomBytes(32).toString("hex"), lastUsed: Date.now() };
		const entitlement = opts.entitlementFor?.(userId);
		if (entitlement) writeEntitlementFile(userId, entitlement);
		// Own key: leave out the shared AI keys (an env key would shadow the person's own). Search keys stay.
		const shared = entitlement && !entitlement.sharedKey
			? Object.fromEntries(Object.entries(opts.sharedEnv).filter(([name]) => SEARCH_KEY_NAMES.includes(name)))
			: opts.sharedEnv;
		const env: NodeJS.ProcessEnv = {
			...shared,
			...opts.envFor?.(userId),
			NODE_ENV: "production",
			PORT: String(port),
			HOSTNAME: "127.0.0.1",
			RENFY_DATA_DIR: f.data,
			RENFY_AUTH_FILE: f.auth,
			HOME: f.home,
			RENFY_DESKTOP_API_SECRET: child.secret,
			RENFY_HOSTED: "1",
			...(entitlement ? { RENFY_ENTITLEMENT_FILE: f.entitlement, RENFY_USAGE_FILE: f.usage } : {}),
			RENFY_SOURCE_URL: opts.sourceUrl ?? "",
			PATH: process.env.PATH ?? "/usr/local/bin:/usr/bin:/bin",
		};
		const log = fs.openSync(path.join(f.logs, "server.log"), "a");
		let proc: ChildProcess;
		try {
			proc = spawn(nodePath, [path.join(opts.appDir, "server.js")], { cwd: opts.appDir, env, stdio: ["ignore", log, log] });
		} finally {
			fs.closeSync(log);
		}
		const exited = new Promise<void>((resolve) => {
			proc.once("exit", () => resolve());
			proc.once("error", () => resolve());
		});
		const entry = { proc, child, state: "starting" as const, exited, sharedKey: entitlement?.sharedKey ?? true } as Entry;
		let spawnError: Error | undefined;
		proc.once("error", (e) => (spawnError = e));
		let hasExited = false;
		void exited.then(() => {
			hasExited = true;
			if (entries.get(userId) === entry) entries.delete(userId);
		});
		entry.ready = (async () => {
			const deadline = Date.now() + startTimeoutMs;
			while (Date.now() < deadline) {
				if (hasExited) throw new Error(`Could not start your Renfy${spawnError ? `: ${spawnError.message}` : " (the server stopped right away)"}.`);
				try {
					const ctl = new AbortController();
					const timer = setTimeout(() => ctl.abort(), 2000);
					const res = await probe(child, ctl.signal).finally(() => clearTimeout(timer));
					if (res.status === 200) {
						entry.state = "running";
						return child;
					}
				} catch {
					// not listening yet
				}
				await sleep(100);
			}
			throw new Error("Could not start your Renfy in time.");
		})();
		entry.ready.catch(async () => {
			failures.set(userId, "Your Renfy did not start.");
			if (entries.get(userId) === entry) entries.delete(userId);
			proc.kill("SIGKILL");
		});
		entries.set(userId, entry);
		return entry;
	}

	async function ensure(userId: string): Promise<Child> {
		const existing = entries.get(userId);
		if (existing) {
			existing.child.lastUsed = Date.now();
			return existing.ready;
		}
		let pending = starting.get(userId);
		if (!pending) {
			failures.delete(userId);
			pending = start(userId).finally(() => starting.delete(userId));
			starting.set(userId, pending);
		}
		const entry = await pending;
		entry.child.lastUsed = Date.now();
		return entry.ready;
	}

	async function stop(userId: string): Promise<void> {
		const pending = starting.get(userId);
		if (pending) await pending.catch(() => undefined);
		const entry = entries.get(userId);
		if (!entry) return;
		entries.delete(userId);
		if (entry.proc.exitCode === null && entry.proc.signalCode === null) {
			entry.proc.kill("SIGTERM");
			const killer = setTimeout(() => entry.proc.kill("SIGKILL"), 5000);
			await entry.exited;
			clearTimeout(killer);
		}
	}

	return {
		ensure,
		stop,
		async stopAll(): Promise<void> {
			await Promise.all([...entries.keys()].map((id) => stop(id)));
		},
		/** Stops children idle longer than idleMs whose app says it is not busy. Returns the ids stopped. */
		async sweep(now: number = Date.now()): Promise<string[]> {
			const stopped: string[] = [];
			for (const [userId, entry] of [...entries]) {
				const mismatch = entry.state === "running" && Boolean(opts.entitlementFor) && opts.entitlementFor!(userId)?.sharedKey !== undefined && opts.entitlementFor!(userId)!.sharedKey !== entry.sharedKey;
				if (entry.state !== "running" || (!mismatch && now - entry.child.lastUsed <= opts.idleMs)) continue;
				try {
					const ctl = new AbortController();
					const timer = setTimeout(() => ctl.abort(), 3000);
					const res = await probe(entry.child, ctl.signal).finally(() => clearTimeout(timer));
					const info = (await res.json()) as { busy?: unknown };
					if (res.status !== 200 || info.busy !== false) continue;
				} catch {
					continue;
				}
				await stop(userId);
				stopped.push(userId);
			}
			return stopped;
		},
		status(userId: string): ChildStatus {
			const entry = entries.get(userId);
			if (entry) return entry.state;
			return starting.has(userId) ? "starting" : "stopped";
		},
		/** Writes (or rewrites) the person's entitlement file; a running process notices by itself. */
		refreshEntitlement(userId: string): Entitlement | undefined {
			const entitlement = opts.entitlementFor?.(userId);
			if (entitlement) writeEntitlementFile(userId, entitlement);
			return entitlement;
		},
		usageFile: (userId: string): string => folders(userId).usage,
		/** Why the last start failed, until the next try. */
		lastFailure: (userId: string): string | undefined => failures.get(userId),
		clearFailure: (userId: string): void => void failures.delete(userId),
		folder: (userId: string): string => folders(userId).root,
	};
}

export type Spawner = ReturnType<typeof createSpawner>;
