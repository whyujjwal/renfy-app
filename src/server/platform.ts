/**
 * The running platform (Renfy): personal (desktop) or hosted (behind the
 * sign-in gateway, RENFY_HOSTED=1), what that allows, and whether work is
 * running that a restart would cut off. GET /api/platform serves it.
 */
import os from "node:os";
import type { FileAccessPolicy } from "../agent/tools/file-access.ts";
import { extractionStatuses } from "../agent/subagents/extraction.ts";
import { anyRunningJob } from "../store/jobs.ts";
import { anyTurnRunning } from "./turn-liveness.ts";
import { DEFAULT_SOURCE_URL, platformFeatures, type PlatformInfo, type PlatformMode } from "../core/platform.ts";

export function platformMode(env: Record<string, string | undefined> = process.env): PlatformMode {
	return env.RENFY_HOSTED === "1" ? "hosted" : "personal";
}

export function isHosted(env: Record<string, string | undefined> = process.env): boolean {
	return platformMode(env) === "hosted";
}

/** Hosted people can only read inside their own (empty) HOME. */
export function hostedFileAccessPolicy(): FileAccessPolicy {
	return { restricted: true, folders: [os.homedir()] };
}

/** The 403 every hosted-off route answers with, or null when allowed. */
export function hostedRefusal(env: Record<string, string | undefined> = process.env): Response | null {
	if (!isHosted(env)) return null;
	return Response.json({ error: "Not available on the hosted Renfy." }, { status: 403, headers: { "Cache-Control": "no-store" } });
}

/** Work a restart would cut off: background jobs, extractions, live turns.
 *  (Course designs are added by the course-design work.) */
export function serverBusy(): boolean {
	return extractionStatuses().length > 0 || anyTurnRunning() || anyRunningJob();
}

export function platformInfo(env: Record<string, string | undefined> = process.env): PlatformInfo {
	const mode = platformMode(env);
	return {
		mode,
		sourceUrl: env.RENFY_SOURCE_URL?.trim() || DEFAULT_SOURCE_URL,
		features: platformFeatures(mode),
		busy: serverBusy(),
	};
}
