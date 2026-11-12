import { approxWords } from "@renfy/core/graph-extract";

/** A reading size in words, not tokens. */
export function thresholdLabel(tokens: number): string {
	return `About ${approxWords(tokens).toLocaleString("en-US")} words`;
}

/** The words of a failed request, or a calm default. */
export function messageOf(err: unknown, fallback: string): string {
	return err instanceof Error && err.message ? err.message : fallback;
}
