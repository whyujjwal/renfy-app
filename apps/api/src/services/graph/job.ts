/**
 * Graph extraction as a background job (kind "graph"), run by the same runner as track design.
 *
 * Payload: { userId, sourceId, kind: "chat" | "notes", force?, text?, title?, done? }.
 *
 * - It runs on the learner's budget as helper work. When the budget is used up the job is not
 *   failed: it goes back in the queue for later and tries again, so it catches up when tutoring
 *   returns (`JobDeferred`).
 * - A learner on their own key is not limited by Renfy's budget and the usage is recorded as theirs.
 * - Only one job per source waits at a time.
 */
import { and, eq, inArray, sql } from "drizzle-orm";
import { jobs } from "@renfy/db";
import { nowOf, type AppDeps } from "../../lib/deps.ts";
import { DEFERRED_RETRY_MS, extractChat, extractNotes, GraphDeferred, uncoveredTokens } from "./extract.ts";
import { getSettings } from "./store.ts";
import { loadChat } from "../tutor/store.ts";

/** Thrown to put a job back in the queue for later without counting a failed attempt. */
export class JobDeferred extends Error {
	constructor(
		message: string,
		readonly until: Date,
	) {
		super(message);
	}
}

export interface GraphJobPayload {
	userId: string;
	sourceId: string;
	kind: "chat" | "notes";
	force?: boolean;
	text?: string;
	title?: string;
	/** Notes chunks already folded in, so a retry carries on. */
	done?: number;
}

/** Is a job for this source already waiting or running? */
async function alreadyQueued(deps: AppDeps, userId: string, sourceId: string): Promise<boolean> {
	const rows = await deps.db
		.select({ id: jobs.id })
		.from(jobs)
		.where(and(eq(jobs.kind, "graph"), inArray(jobs.status, ["queued", "running"]), sql`${jobs.payload}->>'userId' = ${userId}`, sql`${jobs.payload}->>'sourceId' = ${sourceId}`))
		.limit(1);
	return rows.length > 0;
}

/** Queue an extraction. Returns false when one for the same source is already waiting. */
export async function queueExtraction(deps: AppDeps, payload: GraphJobPayload): Promise<boolean> {
	if (await alreadyQueued(deps, payload.userId, payload.sourceId)) return false;
	const now = nowOf(deps);
	await deps.db.insert(jobs).values({ id: crypto.randomUUID(), kind: "graph", payload: payload as unknown as Record<string, unknown>, status: "queued", runAt: now, createdAt: now, updatedAt: now });
	return true;
}

/**
 * After a tutor turn: queue a reading of the session once enough unread teacher prose has built up
 * (the learner's extraction threshold). Never throws and never slows the turn.
 */
export async function maybeQueueAfterTurn(deps: AppDeps, userId: string, chatId: string): Promise<void> {
	try {
		const { settings } = await getSettings(deps.db, userId);
		if (!settings.enabled) return;
		const chat = await loadChat(deps.db, userId, chatId);
		if (!chat) return;
		const unread = await uncoveredTokens(deps.db, userId, chat);
		if (unread === null || unread < settings.extractionTokens) return;
		await queueExtraction(deps, { userId, sourceId: chat.id, kind: "chat" });
	} catch (err) {
		console.error("[graph] could not queue a reading:", err instanceof Error ? err.message : err);
	}
}

/** The job body. Throws `JobDeferred` to wait, or any other error to be retried once and then given up on. */
export async function runGraphJob(deps: AppDeps, job: { id: string; payload: Record<string, unknown>; attempts: number }): Promise<void> {
	const p = job.payload as unknown as GraphJobPayload;
	try {
		if (p.kind === "notes") {
			const text = typeof p.text === "string" ? p.text : "";
			await extractNotes(deps, p.userId, p.sourceId, text, p.title ?? "Notes", {
				from: p.done ?? 0,
				onChunkDone: async (done) => {
					await deps.db.update(jobs).set({ payload: { ...job.payload, done } }).where(eq(jobs.id, job.id));
				},
			});
			// The text is not kept once it has been read.
			await deps.db.update(jobs).set({ payload: { userId: p.userId, sourceId: p.sourceId, kind: "notes" } }).where(eq(jobs.id, job.id));
		} else {
			await extractChat(deps, p.userId, p.sourceId, { force: p.force === true });
		}
	} catch (err) {
		if (err instanceof GraphDeferred) throw new JobDeferred(err.message, err.until);
		throw err;
	}
}

export { DEFERRED_RETRY_MS };
