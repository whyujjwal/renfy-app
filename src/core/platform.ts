/**
 * WHERE RENFY RUNS (Renfy platform). "personal": the desktop app on one
 * person's computer, every feature. "hosted": one person's private Renfy on
 * a shared server behind the sign-in gateway (hosting/), started with
 * RENFY_HOSTED=1. Features tied to one machine or one account, or that
 * could aim server requests at private addresses, are off when hosted.
 */
import type { PublicBudget } from "./budget.ts";

export type PlatformMode = "personal" | "hosted";

export interface PlatformFeatures {
	/** ChatGPT and native subscription sign-ins on this machine. */
	subscriptions: boolean;
	/** The Claude Code CLI on this machine. */
	claudeCode: boolean;
	/** A custom OpenAI-compatible endpoint (any base URL). */
	customProvider: boolean;
	/** The tutor reading the learner's own files and folders. */
	fileAccess: boolean;
}

export interface PlatformInfo {
	mode: PlatformMode;
	/** Where the source code is (AGPL-3.0: hosted users can get it). */
	sourceUrl: string;
	features: PlatformFeatures;
	/** Work is running that a restart would cut off (jobs, designs, turns). */
	busy: boolean;
	/** Hosted only: the person's monthly tutoring, in percent and dates. */
	budget?: PublicBudget;
}

export const DEFAULT_SOURCE_URL = "https://github.com/amosblomqvist/learnharness";

export function platformFeatures(mode: PlatformMode): PlatformFeatures {
	const personal = mode === "personal";
	return { subscriptions: personal, claudeCode: personal, customProvider: personal, fileAccess: personal };
}
