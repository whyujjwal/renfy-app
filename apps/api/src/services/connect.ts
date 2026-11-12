/**
 * Renfy Connect, server side. A learner's own computer (the apps/connect program) pairs with a
 * device token, collects model requests over HTTPS long polling and posts the streamed events back.
 * Postgres is the meeting point, so the requester and the computer may be on different API instances.
 *
 *   pairing   createDevice / listDevices / revokeDevice / authenticateDevice
 *   computer  pollForJob (claim a queued request), appendEvents (store its streamed events)
 *   requester runViaConnect (queue a request, read its events as they arrive)
 *   upkeep    cleanupConnect
 *
 * Nothing here runs anything. A request is data for a model; a reply is text, tool requests
 * (handed back to the caller), usage and a stop reason. See docs/connect.md.
 */
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { and, asc, count, eq, gt, gte, inArray, isNull, lt, sql } from "drizzle-orm";
import {
	CONNECT_LIMITS,
	CONNECT_PROVIDER_LABELS,
	ConnectEvent,
	ConnectModelRequest,
	DEVICE_TOKEN_PREFIX,
	ONLINE_WINDOW_MS,
	isOnline,
	requestBytes,
	type ConnectDeviceView,
	type ConnectEventsBody,
	type ConnectPollJob,
	type ConnectProviderReport,
	type CreatedConnectDevice,
} from "@renfy/core/connect";
import { aiUsage, connectDevices, connectEvents, connectJobs, user, type ConnectDeviceRow, type Db } from "@renfy/db";
import { nowOf, type AppDeps } from "../lib/deps.ts";
import { computerModelIds, syncComputerConnection } from "./models/computer.ts";

export class ConnectError extends Error {
	constructor(
		message: string,
		readonly status: 400 | 404 | 409 | 413 | 429 = 400,
	) {
		super(message);
	}
}

/** Jobs older than this are deleted, with their events. A call never lasts this long. */
export const JOB_KEEP_MS = 60 * 60 * 1000;
/** How many requests one learner may have waiting or running at once. */
export const MAX_ACTIVE_JOBS = 8;

// ------------------------------------------------------------------ pairing

export function hashToken(token: string): string {
	return createHash("sha256").update(token).digest("hex");
}

function viewOf(row: ConnectDeviceRow, now: Date): ConnectDeviceView {
	return {
		id: row.id,
		name: row.name,
		createdAt: row.createdAt.toISOString(),
		lastUsedAt: row.lastUsedAt ? row.lastUsedAt.toISOString() : null,
		online: isOnline(row.lastUsedAt, now),
		providers: row.providers as ConnectProviderReport[],
	};
}

export async function listDevices(db: Db, userId: string, now: Date): Promise<ConnectDeviceView[]> {
	const rows = await db
		.select()
		.from(connectDevices)
		.where(and(eq(connectDevices.userId, userId), isNull(connectDevices.revokedAt)))
		.orderBy(asc(connectDevices.createdAt));
	return rows.map((r) => viewOf(r, now));
}

/** Makes a device and its token. The token is returned here and never stored: only its hash is. */
export async function createDevice(db: Db, userId: string, name: string, now: Date): Promise<CreatedConnectDevice> {
	const [counted] = await db
		.select({ n: count() })
		.from(connectDevices)
		.where(and(eq(connectDevices.userId, userId), isNull(connectDevices.revokedAt)));
	if ((counted?.n ?? 0) >= CONNECT_LIMITS.maxDevicesPerLearner) {
		throw new ConnectError(`You can pair up to ${CONNECT_LIMITS.maxDevicesPerLearner} computers. Remove one you no longer use, then try again.`, 409);
	}
	const token = DEVICE_TOKEN_PREFIX + randomBytes(32).toString("base64url");
	const [row] = await db
		.insert(connectDevices)
		.values({ id: randomUUID(), userId, name, tokenHash: hashToken(token), createdAt: now })
		.returning();
	await syncComputerConnection(db, userId, now);
	return { device: viewOf(row!, now), token };
}

export async function revokeDevice(db: Db, userId: string, id: string, now: Date): Promise<boolean> {
	const rows = await db
		.update(connectDevices)
		.set({ revokedAt: now })
		.where(and(eq(connectDevices.id, id), eq(connectDevices.userId, userId), isNull(connectDevices.revokedAt)))
		.returning({ id: connectDevices.id });
	if (rows.length === 0) return false;
	// Anything this computer was in the middle of ends now; the requester is told.
	await db
		.update(connectJobs)
		.set({ status: "cancelled", finishedAt: now })
		.where(and(eq(connectJobs.deviceId, id), eq(connectJobs.status, "claimed")));
	await syncComputerConnection(db, userId, now);
	return true;
}

/** The device behind a token, or null when the token is unknown or revoked. Also null for a banned learner. */
export async function authenticateDevice(db: Db, token: string): Promise<{ device: ConnectDeviceRow; banned: boolean } | null> {
	if (!token.startsWith(DEVICE_TOKEN_PREFIX) || token.length > 200) return null;
	const rows = await db.select().from(connectDevices).where(and(eq(connectDevices.tokenHash, hashToken(token)), isNull(connectDevices.revokedAt))).limit(1);
	const device = rows[0];
	if (!device) return null;
	const [u] = await db.select({ banned: user.banned }).from(user).where(eq(user.id, device.userId)).limit(1);
	return { device, banned: u?.banned === true };
}

// ------------------------------------------------------------------ the computer's side

async function touch(db: Db, device: ConnectDeviceRow, providers: ConnectProviderReport[] | null, now: Date) {
	await db
		.update(connectDevices)
		.set({ lastUsedAt: now, ...(providers ? { providers } : {}) })
		.where(eq(connectDevices.id, device.id));
}

/** Claims the oldest queued request this computer can serve. Atomic: two computers never get the same one. */
export async function claimJob(db: Db, device: ConnectDeviceRow, providers: ConnectProviderReport[], now: Date): Promise<ConnectPollJob | null> {
	const ids = providers.map((p) => p.id);
	if (ids.length === 0) return null;
	const candidates = await db
		.select()
		.from(connectJobs)
		.where(and(eq(connectJobs.userId, device.userId), eq(connectJobs.status, "queued"), inArray(connectJobs.provider, ids)))
		.orderBy(asc(connectJobs.createdAt))
		.limit(20);
	for (const c of candidates) {
		const offers = providers.some((p) => p.id === c.provider && p.models.some((m) => m.id === c.model));
		if (!offers) continue;
		const won = await db
			.update(connectJobs)
			.set({ status: "claimed", deviceId: device.id, claimedAt: now })
			.where(and(eq(connectJobs.id, c.id), eq(connectJobs.status, "queued"), eq(connectJobs.userId, device.userId)))
			.returning({ id: connectJobs.id });
		if (won.length === 1) return { jobId: c.id, request: c.request as ConnectPollJob["request"] };
	}
	return null;
}

const sleep = (ms: number, signal?: AbortSignal) =>
	new Promise<void>((resolve) => {
		if (signal?.aborted) return resolve();
		const t = setTimeout(done, ms);
		function done() {
			clearTimeout(t);
			signal?.removeEventListener("abort", done);
			resolve();
		}
		signal?.addEventListener("abort", done, { once: true });
	});

const sameModels = (a: ConnectProviderReport[], b: ConnectProviderReport[]) => computerModelIds([a]).join("\n") === computerModelIds([b]).join("\n");

/** One long poll: note the computer, then wait up to `waitSeconds` for work. */
export async function pollForJob(
	deps: Pick<AppDeps, "db" | "now">,
	device: ConnectDeviceRow,
	providers: ConnectProviderReport[],
	waitSeconds: number,
	signal?: AbortSignal,
	stepMs = 500,
	busy = false,
): Promise<ConnectPollJob | null> {
	await touch(deps.db, device, providers, nowOf(deps));
	// What this computer offers changed: bring the learner's My computer models up to date.
	if (!sameModels(device.providers as ConnectProviderReport[], providers)) await syncComputerConnection(deps.db, device.userId, nowOf(deps));
	if (busy) return null; // online, but already serving as much as it allows
	const deadline = Date.now() + waitSeconds * 1000;
	for (;;) {
		const job = await claimJob(deps.db, device, providers, nowOf(deps));
		if (job) return job;
		if (signal?.aborted || Date.now() + stepMs > deadline) return null;
		await sleep(stepMs, signal);
	}
}

export type AppendResult = { ok: true; cancel: boolean };

/** Stores a batch of events a computer streamed for its job. A retry of a seq already stored changes nothing. */
export async function appendEvents(db: Db, device: ConnectDeviceRow, jobId: string, body: ConnectEventsBody, batchBytes: number, now: Date): Promise<AppendResult> {
	await touch(db, device, null, now);
	const [job] = await db
		.select()
		.from(connectJobs)
		.where(and(eq(connectJobs.id, jobId), eq(connectJobs.userId, device.userId), eq(connectJobs.deviceId, device.id)))
		.limit(1);
	if (!job) throw new ConnectError("That request is not yours to answer", 404);
	if (job.status === "cancelled") return { ok: true, cancel: true };
	if (job.status !== "claimed") return { ok: true, cancel: false };

	const [totals] = await db
		.select({ n: count(), bytes: sql<string>`coalesce(sum(${connectEvents.bytes}), 0)` })
		.from(connectEvents)
		.where(eq(connectEvents.jobId, jobId));
	if ((totals?.n ?? 0) + body.events.length > CONNECT_LIMITS.maxEventsPerJob || Number(totals?.bytes ?? 0) + batchBytes > CONNECT_LIMITS.maxEventBytesPerJob) {
		await db.update(connectJobs).set({ status: "error", finishedAt: now }).where(and(eq(connectJobs.id, jobId), eq(connectJobs.status, "claimed")));
		await db
			.insert(connectEvents)
			.values({ jobId, seq: CONNECT_LIMITS.maxEventsPerJob + 1, event: { type: "error", message: "The reply from your computer was larger than Renfy accepts." }, bytes: 0 })
			.onConflictDoNothing();
		throw new ConnectError("That reply is larger than Renfy accepts", 413);
	}

	await db
		.insert(connectEvents)
		.values(body.events.map((e) => ({ jobId, seq: e.seq, event: e.event as Record<string, unknown>, bytes: JSON.stringify(e.event).length })))
		.onConflictDoNothing();

	const ending = body.events.find((e) => e.event.type === "stop" || e.event.type === "error");
	if (ending) {
		await db
			.update(connectJobs)
			.set({ status: ending.event.type === "stop" ? "done" : "error", finishedAt: now })
			.where(and(eq(connectJobs.id, jobId), eq(connectJobs.status, "claimed")));
	}
	return { ok: true, cancel: false };
}

// ------------------------------------------------------------------ the requester's side

export interface RunViaConnectOptions {
	/** Stops the call and tells the computer to stop. */
	signal?: AbortSignal;
	/** Recorded with the usage row. */
	chatId?: string | null;
	work?: "turn" | "judge" | "design" | "compaction";
	/**
	 * Write the ai_usage row here (the default). The model layer turns this off: its caller records usage
	 * once for every client, from the usage the client returns.
	 */
	recordUsage?: boolean;
	/** Test seams and tuning. Defaults: poll 250 ms, pick-up 30 s, quiet 120 s, whole call 330 s. */
	pollMs?: number;
	pickupTimeoutMs?: number;
	idleTimeoutMs?: number;
	totalTimeoutMs?: number;
}

const err = (message: string): ConnectEvent => ({ type: "error", message });

/**
 * Sends a model request to one of the learner's computers and yields its events as they arrive.
 * Problems come back as one `error` event, never a throw. Usage is recorded as the learner's own
 * (ai_usage.own_key = true, $0), so it is never counted against Renfy's budget.
 *
 * `request` is `unknown` on purpose: whatever the caller passes is checked here, and anything that is
 * not a well-formed model request is refused before it is queued.
 */
export async function* runViaConnect(deps: Pick<AppDeps, "db" | "now">, userId: string, request: unknown, opts: RunViaConnectOptions = {}): AsyncGenerator<ConnectEvent> {
	const { db } = deps;
	const parsed = ConnectModelRequest.safeParse(request);
	if (!parsed.success) {
		yield err("That was not a valid request for your computer.");
		return;
	}
	const req = parsed.data;
	if (requestBytes(req) > CONNECT_LIMITS.maxRequestBytes) {
		yield err("That request is too large to send to your computer.");
		return;
	}

	const now = nowOf(deps);
	const devices = await db
		.select()
		.from(connectDevices)
		.where(and(eq(connectDevices.userId, userId), isNull(connectDevices.revokedAt), gte(connectDevices.lastUsedAt, new Date(now.getTime() - ONLINE_WINDOW_MS))));
	if (devices.length === 0) {
		yield err("My computer is not connected. Start Renfy Connect on your computer, then try again.");
		return;
	}
	const offered = devices.some((d) => (d.providers as ConnectProviderReport[]).some((p) => p.id === req.provider && p.models.some((m) => m.id === req.model)));
	if (!offered) {
		yield err(`Your computer does not offer ${req.model} on ${CONNECT_PROVIDER_LABELS[req.provider]}. Choose another model.`);
		return;
	}
	const [activeRow] = await db
		.select({ n: count() })
		.from(connectJobs)
		.where(and(eq(connectJobs.userId, userId), inArray(connectJobs.status, ["queued", "claimed"]), gt(connectJobs.createdAt, new Date(now.getTime() - JOB_KEEP_MS))));
	if ((activeRow?.n ?? 0) >= MAX_ACTIVE_JOBS) {
		yield err("Too many requests are waiting for your computer. Wait a moment, then try again.");
		return;
	}

	const jobId = randomUUID();
	await db.insert(connectJobs).values({ id: jobId, userId, provider: req.provider, model: req.model, request: req as unknown as Record<string, unknown>, createdAt: now });

	const pollMs = opts.pollMs ?? 250;
	const pickupMs = opts.pickupTimeoutMs ?? 30_000;
	const idleMs = opts.idleTimeoutMs ?? 120_000;
	const totalMs = opts.totalTimeoutMs ?? CONNECT_LIMITS.requestTimeoutMs + 30_000;
	const started = Date.now();
	let progressAt = started;
	let claimedSeen = false;
	let lastSeq = -1;
	let finished = false;

	const cancel = async () => {
		await db
			.update(connectJobs)
			.set({ status: "cancelled", finishedAt: nowOf(deps) })
			.where(and(eq(connectJobs.id, jobId), inArray(connectJobs.status, ["queued", "claimed"])));
	};

	try {
		for (;;) {
			if (opts.signal?.aborted) return;
			const rows = await db
				.select()
				.from(connectEvents)
				.where(and(eq(connectEvents.jobId, jobId), gt(connectEvents.seq, lastSeq)))
				.orderBy(asc(connectEvents.seq))
				.limit(200);
			for (const row of rows) {
				if (row.seq !== lastSeq + 1 && row.seq <= CONNECT_LIMITS.maxEventsPerJob) break; // a gap: wait for the missing one
				lastSeq = row.seq;
				progressAt = Date.now();
				const ev = ConnectEvent.safeParse(row.event);
				if (!ev.success) continue;
				if (ev.data.type === "usage" && opts.recordUsage !== false) await recordConnectUsage(db, userId, req.provider, req.model, ev.data, opts, nowOf(deps));
				yield ev.data;
				if (ev.data.type === "stop" || ev.data.type === "error") {
					finished = true;
					return;
				}
			}
			if (rows.length > 0) continue;

			const [job] = await db.select({ status: connectJobs.status }).from(connectJobs).where(eq(connectJobs.id, jobId)).limit(1);
			if (!job || job.status === "cancelled") {
				finished = true;
				yield err("Your computer was disconnected before it finished. Check Renfy Connect is running, then try again.");
				return;
			}
			if (job.status === "claimed" && !claimedSeen) {
				claimedSeen = true;
				progressAt = Date.now();
			}
			if (job.status === "queued" && Date.now() - started > pickupMs) {
				await cancel();
				finished = true;
				yield err("Your computer did not pick this up. Check Renfy Connect is running, then try again.");
				return;
			}
			if (job.status === "claimed" && Date.now() - progressAt > idleMs) {
				await cancel();
				finished = true;
				yield err("Your computer stopped answering. Check Renfy Connect, then try again.");
				return;
			}
			if (Date.now() - started > totalMs) {
				await cancel();
				finished = true;
				yield err("Your computer took too long to answer. Try again with a shorter message.");
				return;
			}
			await sleep(pollMs, opts.signal);
		}
	} finally {
		if (!finished) await cancel();
	}
}

async function recordConnectUsage(db: Db, userId: string, provider: string, model: string, usage: { inputTokens: number; outputTokens: number }, opts: RunViaConnectOptions, at: Date) {
	if (usage.inputTokens + usage.outputTokens === 0) return;
	await db.insert(aiUsage).values({
		id: randomUUID(),
		userId,
		chatId: opts.chatId ?? null,
		work: opts.work ?? "turn",
		model: `connect:${provider}/${model}`,
		inputTokens: usage.inputTokens,
		outputTokens: usage.outputTokens,
		// The learner's own subscription or machine pays, so Renfy's ledger counts it as $0 and never against the budget.
		usd: 0,
		estimated: false,
		ownKey: true,
		createdAt: at,
	});
}

// ------------------------------------------------------------------ upkeep

/** Deletes jobs (and, by cascade, their events) older than an hour. Returns how many jobs went. */
export async function cleanupConnect(db: Db, now: Date): Promise<number> {
	const rows = await db
		.delete(connectJobs)
		.where(lt(connectJobs.createdAt, new Date(now.getTime() - JOB_KEEP_MS)))
		.returning({ id: connectJobs.id });
	return rows.length;
}
