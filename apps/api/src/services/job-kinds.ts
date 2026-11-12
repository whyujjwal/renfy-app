/** Which function runs which kind of job. A new kind of background work adds one line here. */
import type { AppDeps } from "../lib/deps.ts";
import { runDemoJob, runResearchJob, runVisualJob } from "./teaching-jobs.ts";

type JobRow = { id: string; kind: string; payload: Record<string, unknown>; attempts: number };
export type KindRunner = (deps: AppDeps, job: JobRow) => Promise<void>;

export const jobKinds: Record<string, KindRunner> = {
	research: runResearchJob,
	visual: runVisualJob,
	demo: runDemoJob,
};
