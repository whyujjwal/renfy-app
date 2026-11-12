/**
 * Background work a learner can see: a `jobs` queue row plus a `job_meta` row that says who it is for,
 * what to call it, what it is doing and what it found. Any job kind can register itself here with
 * `createLearnerJob`; the Background agents list reads both these jobs and track designs.
 */
import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { WORK_LABELS, type BackgroundJob, type WorkStatus } from "@renfy/core/teaching";
import { chats, jobMeta, jobs, trackDesigns, type Db } from "@renfy/db";
import { nowOf, type AppDeps } from "../lib/deps.ts";
import { rateLimit } from "../lib/rate-limit.ts";

/** Most pieces of background work one learner may have waiting or running at once. */
export const MAX_ACTIVE_JOBS = 3;
/** Most pieces of background work one learner may start in an hour. */
export const MAX_JOBS_PER_HOUR = 20;

export type JobResult = { text?: string; svg?: string; html?: string; notes?: string; error?: string };

export interface NewLearnerJob {
	userId: string;
	chatId?: string | null;
	toolUseId?: string | null;
	kind: string;
	title: string;
	payload: Record<string, unknown>;
}

export type Started = { ok: true; jobId: string; existing: boolean } | { ok: false; error: string };

/** Queue a job for a learner and register what they will see. One job per tool call: asking twice returns the first. */
export async function createLearnerJob(deps: AppDeps, job: NewLearnerJob): Promise<Started> {
	const { db } = deps;
	const now = nowOf(deps);
	if (job.chatId && job.toolUseId) {
		const [again] = await db
			.select({ jobId: jobMeta.jobId })
			.from(jobMeta)
			.where(and(eq(jobMeta.chatId, job.chatId), eq(jobMeta.toolUseId, job.toolUseId)))
			.limit(1);
		if (again) return { ok: true, jobId: again.jobId, existing: true };
	}
	const [active] = await db
		.select({ n: sql<number>`count(*)::int` })
		.from(jobMeta)
		.innerJoin(jobs, eq(jobs.id, jobMeta.jobId))
		.where(and(eq(jobMeta.userId, job.userId), inArray(jobs.status, ["queued", "running"])));
	if ((active?.n ?? 0) >= MAX_ACTIVE_JOBS) return { ok: false, error: "Three pieces of background work are already running. Wait for one to finish." };
	if (!(await rateLimit(db, `background:${job.userId}`, MAX_JOBS_PER_HOUR, 3600, now))) {
		return { ok: false, error: "Many pieces of background work were started in the last hour. Wait a while before starting more." };
	}
	const jobId = crypto.randomUUID();
	await db.transaction(async (tx) => {
		await tx.insert(jobs).values({ id: jobId, kind: job.kind, payload: job.payload, status: "queued", runAt: now });
		await tx.insert(jobMeta).values({
			jobId,
			userId: job.userId,
			chatId: job.chatId ?? null,
			toolUseId: job.toolUseId ?? null,
			kind: job.kind,
			title: job.title.slice(0, 160),
			createdAt: now,
			updatedAt: now,
		});
	});
	return { ok: true, jobId, existing: false };
}

export async function setActivity(deps: AppDeps, jobId: string, text: string): Promise<void> {
	await deps.db
		.update(jobMeta)
		.set({ activity: text.slice(0, 200), updatedAt: nowOf(deps) })
		.where(eq(jobMeta.jobId, jobId))
		.catch((err) => console.error("[background] could not write activity:", err instanceof Error ? err.message : err));
}

/** Keep what a job found (or why it could not). */
export async function saveResult(deps: AppDeps, jobId: string, result: JobResult): Promise<void> {
	await deps.db.update(jobMeta).set({ result, activity: null, updatedAt: nowOf(deps) }).where(eq(jobMeta.jobId, jobId));
}

export async function metaOf(db: Db, jobId: string) {
	const [row] = await db.select().from(jobMeta).where(eq(jobMeta.jobId, jobId)).limit(1);
	return row ?? null;
}

/** False once the learner stopped the job, so a long job can give up between steps. */
export async function stillWanted(db: Db, jobId: string): Promise<boolean> {
	const [row] = await db.select({ status: jobs.status }).from(jobs).where(eq(jobs.id, jobId)).limit(1);
	return row?.status === "running" || row?.status === "queued";
}

const statusOf = (status: string, result: JobResult | null): WorkStatus => {
	if (result?.error) return "error";
	if (status === "queued" || status === "running" || status === "done" || status === "error") return status;
	return "error";
};
export { statusOf as workStatus };

const clip = (text: string, n: number) => (text.length > n ? `${text.slice(0, n - 1).trimEnd()}...` : text);

/** The learner's background work, newest first: tutor jobs and track designs. */
export async function listBackground(db: Db, userId: string, limit = 50): Promise<BackgroundJob[]> {
	const rows = await db
		.select({ meta: jobMeta, status: jobs.status, error: jobs.error, chatTitle: chats.title })
		.from(jobMeta)
		.innerJoin(jobs, eq(jobs.id, jobMeta.jobId))
		.leftJoin(chats, eq(chats.id, jobMeta.chatId))
		.where(eq(jobMeta.userId, userId))
		.orderBy(desc(jobMeta.createdAt))
		.limit(limit);
	const out: BackgroundJob[] = rows.map(({ meta, status, error }) => {
		const result = (meta.result ?? null) as JobResult | null;
		const st = statusOf(status, result);
		const body = result?.text ?? result?.notes ?? null;
		return {
			id: meta.jobId,
			kind: meta.kind,
			label: WORK_LABELS[meta.kind] ?? meta.kind,
			title: meta.title,
			status: st,
			activity: st === "queued" ? "Waiting to start" : st === "running" ? meta.activity : null,
			summary: body ? clip(body.replace(/\s+/g, " ").trim(), 280) : null,
			text: meta.kind === "research" && result?.text ? result.text.slice(0, 12_000) : null,
			error: st === "error" ? (result?.error ?? error ?? "It stopped before it finished.") : null,
			chatId: meta.chatId,
			trackId: null,
			designId: null,
			createdAt: meta.createdAt.toISOString(),
			updatedAt: meta.updatedAt.toISOString(),
		};
	});

	const designs = await db.select().from(trackDesigns).where(eq(trackDesigns.userId, userId)).orderBy(desc(trackDesigns.createdAt)).limit(limit);
	for (const d of designs) {
		if (d.status === "cancelled") continue;
		const goal = String((d.input as { goal?: unknown }).goal ?? "A track");
		const st: WorkStatus = d.status === "running" ? "running" : d.status === "error" ? "error" : "done";
		const last = (d.activity as Array<{ text?: string }>).at(-1)?.text ?? null;
		out.push({
			id: `design-${d.id}`,
			kind: "design",
			label: WORK_LABELS.design!,
			title: clip(goal, 160),
			status: st,
			activity: st === "running" ? last : null,
			summary: st === "done" ? (d.status === "accepted" ? "Added to your tracks." : "A plan is ready to read.") : null,
			text: null,
			error: st === "error" ? (d.error ?? "It stopped before it finished.") : null,
			chatId: null,
			trackId: d.trackId,
			designId: d.id,
			createdAt: d.createdAt.toISOString(),
			updatedAt: d.updatedAt.toISOString(),
		});
	}
	return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, limit);
}

/** Stop a learner's own job that has not finished. Returns false when there is no such job to stop. */
export async function stopLearnerJob(deps: AppDeps, userId: string, jobId: string): Promise<boolean> {
	const meta = await metaOf(deps.db, jobId);
	if (!meta || meta.userId !== userId) return false;
	const now = nowOf(deps);
	const stopped = await deps.db
		.update(jobs)
		.set({ status: "error", error: "Stopped", updatedAt: now })
		.where(and(eq(jobs.id, jobId), inArray(jobs.status, ["queued", "running"])))
		.returning({ id: jobs.id });
	if (stopped.length === 0) return true;
	await deps.db
		.update(jobMeta)
		.set({ result: { error: "You stopped this." }, activity: null, deliveredAt: now, updatedAt: now })
		.where(and(eq(jobMeta.jobId, jobId), isNull(jobMeta.result)));
	return true;
}
