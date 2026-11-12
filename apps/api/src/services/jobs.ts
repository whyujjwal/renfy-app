/**
 * The background job runner. It polls the `jobs` table every 2 seconds, claims
 * queued jobs whose time has come (UPDATE ... WHERE status = 'queued', so two
 * runners never take the same job), runs at most 2 at once, and retries a
 * failing job once. A job left "running" by a crashed server is picked up
 * again once its lock is old.
 */
import { and, asc, eq, lte, sql } from "drizzle-orm";
import { jobs, trackDesigns } from "@renfy/db";
import { nowOf, type AppDeps } from "../lib/deps.ts";
import { runDesignJob, type DesignJobOptions } from "./designs.ts";
import { JobDeferred, runGraphJob } from "./graph/job.ts";
import { jobKinds } from "./job-kinds.ts";

export interface JobRunner {
	stop(): void;
}

export const POLL_MS = 2000;
export const MAX_CONCURRENT = 2;
export const MAX_ATTEMPTS = 2;
/** A running job whose lock is older than this was lost with its server. */
export const STALE_LOCK_MS = 15 * 60_000;

export type JobRunOptions = DesignJobOptions;

type JobRow = typeof jobs.$inferSelect;

const active = new Set<string>();
let timer: ReturnType<typeof setInterval> | null = null;
let ticking = false;

async function handle(deps: AppDeps, job: JobRow, opts: JobRunOptions): Promise<void> {
	try {
		if (job.kind === "design") await runDesignJob(deps, job, opts);
		else if (job.kind === "graph") await runGraphJob(deps, job);
		else if (jobKinds[job.kind]) await jobKinds[job.kind]!(deps, job);
		else throw new Error(`unknown job kind ${job.kind}`);
		await deps.db.update(jobs).set({ status: "done", error: null, updatedAt: nowOf(deps) }).where(eq(jobs.id, job.id));
	} catch (err) {
		if (err instanceof JobDeferred) {
			// Not a failure: wait, and do not count this try.
			await deps.db
				.update(jobs)
				.set({ status: "queued", lockedAt: null, runAt: err.until, attempts: sql`greatest(${jobs.attempts} - 1, 0)`, error: null, updatedAt: nowOf(deps) })
				.where(eq(jobs.id, job.id));
			return;
		}
		const message = err instanceof Error ? err.message : String(err);
		const retry = job.attempts < MAX_ATTEMPTS;
		await deps.db
			.update(jobs)
			.set({ status: retry ? "queued" : "error", error: message.slice(0, 500), lockedAt: null, runAt: nowOf(deps), updatedAt: nowOf(deps) })
			.where(eq(jobs.id, job.id));
	}
}

/** Put lost jobs back in the queue, or give up on them after the last attempt. */
async function recoverStale(deps: AppDeps): Promise<void> {
	const cutoff = new Date(nowOf(deps).getTime() - STALE_LOCK_MS);
	const lost = await deps.db
		.select()
		.from(jobs)
		.where(and(eq(jobs.status, "running"), lte(jobs.lockedAt, cutoff)));
	for (const job of lost) {
		if (active.has(job.id)) continue;
		if (job.attempts < MAX_ATTEMPTS) {
			await deps.db.update(jobs).set({ status: "queued", lockedAt: null, updatedAt: nowOf(deps) }).where(and(eq(jobs.id, job.id), eq(jobs.status, "running")));
		} else {
			await deps.db.update(jobs).set({ status: "error", error: "lost with the server", updatedAt: nowOf(deps) }).where(eq(jobs.id, job.id));
			if (job.kind === "design") {
				const id = String(job.payload.designId ?? "");
				await deps.db
					.update(trackDesigns)
					.set({ status: "error", error: "Something went wrong while designing your track. Try again.", updatedAt: nowOf(deps) })
					.where(and(eq(trackDesigns.id, id), eq(trackDesigns.status, "running")));
			}
		}
	}
}

/** Claim up to the free slots' worth of due jobs and start them. Returns the running promises. */
async function claim(deps: AppDeps, opts: JobRunOptions): Promise<Promise<void>[]> {
	const free = MAX_CONCURRENT - active.size;
	if (free <= 0) return [];
	const now = nowOf(deps);
	const due = await deps.db
		.select({ id: jobs.id })
		.from(jobs)
		.where(and(eq(jobs.status, "queued"), lte(jobs.runAt, now)))
		.orderBy(asc(jobs.runAt))
		.limit(free);
	const started: Promise<void>[] = [];
	for (const { id } of due) {
		if (active.size >= MAX_CONCURRENT) break;
		const [job] = await deps.db
			.update(jobs)
			.set({ status: "running", lockedAt: now, attempts: sql`${jobs.attempts} + 1`, updatedAt: now })
			.where(and(eq(jobs.id, id), eq(jobs.status, "queued")))
			.returning();
		if (!job) continue;
		active.add(job.id);
		started.push(
			handle(deps, job, opts)
				.catch((err) => console.error("[jobs] could not finish a job:", err instanceof Error ? err.message : err))
				.finally(() => active.delete(job.id)),
		);
	}
	return started;
}

/** Run the jobs that are due now and wait for them. For tests. Returns how many it ran. */
export async function runJobsOnce(deps: AppDeps, opts: JobRunOptions = {}): Promise<number> {
	await recoverStale(deps);
	const started = await claim(deps, opts);
	await Promise.all(started);
	return started.length;
}

export function startJobRunner(deps: AppDeps, opts: JobRunOptions = {}): JobRunner {
	stopJobRunner();
	const tick = async () => {
		if (ticking) return;
		ticking = true;
		try {
			await recoverStale(deps);
			await claim(deps, opts);
		} catch (err) {
			console.error("[jobs] poll failed:", err instanceof Error ? err.message : err);
		} finally {
			ticking = false;
		}
	};
	timer = setInterval(() => void tick(), POLL_MS);
	timer.unref?.();
	void tick();
	return { stop: stopJobRunner };
}

export function stopJobRunner(): void {
	if (timer) clearInterval(timer);
	timer = null;
}
