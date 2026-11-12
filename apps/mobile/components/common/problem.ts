import { ApiError } from "@renfy/client";
import type { BudgetNotice } from "@renfy/core/budget";

export interface Problem {
	message: string;
	notice?: BudgetNotice;
}

export const GENERIC_FAILURE = "That did not work. Check your connection and try again.";

/** What to tell the learner when a call fails: the server's own words when it gave some, else a plain line. */
export function problemOf(err: unknown, fallback: string = GENERIC_FAILURE): Problem {
	if (err instanceof ApiError) return err.notice ? { message: err.message, notice: err.notice } : { message: err.message || fallback };
	return { message: fallback };
}
