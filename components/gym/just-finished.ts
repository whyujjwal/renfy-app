/**
 * THE FINISH FLAG (Renfy coach): when a learner leaves a "Set complete" panel
 * for Today, the set they just finished is noted in sessionStorage. The rack
 * on Today reads it once, plays that set's tick popping in, and clears it, so
 * an ordinary visit to Today shows nothing new.
 */
import type { SetKey } from "@/src/core";

const KEY = "renfy:just-finished";
const KEYS: readonly SetKey[] = ["warmup", "main", "cooldown"];

/** The set key for a position in today's workout (0 warm up, 1 learn, 2 practise). */
export const setKeyAt = (index: number): SetKey | null => KEYS[index] ?? null;

export function markJustFinished(key: SetKey | null): void {
	if (!key) return;
	try {
		globalThis.sessionStorage.setItem(KEY, key);
	} catch {
		// Storage can be blocked: the flag is only a flourish.
	}
}

/** Read and clear the flag. */
export function takeJustFinished(): SetKey | null {
	try {
		const value = globalThis.sessionStorage.getItem(KEY);
		globalThis.sessionStorage.removeItem(KEY);
		return (KEYS as readonly string[]).includes(value ?? "") ? (value as SetKey) : null;
	} catch {
		return null;
	}
}
