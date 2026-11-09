/**
 * The running platform (Renfy): personal (desktop) or hosted (behind the
 * sign-in gateway, RENFY_HOSTED=1), what that allows, and whether work is
 * running that a restart would cut off. GET /api/platform serves it.
 */
import { DEFAULT_SOURCE_URL, platformFeatures, type PlatformInfo, type PlatformMode } from "../core/platform.ts";

export function platformMode(env: Record<string, string | undefined> = process.env): PlatformMode {
	return env.RENFY_HOSTED === "1" ? "hosted" : "personal";
}

export function isHosted(env: Record<string, string | undefined> = process.env): boolean {
	return platformMode(env) === "hosted";
}

/** Work a restart would cut off. Extended as background work kinds land. */
export function serverBusy(): boolean {
	return false;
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
