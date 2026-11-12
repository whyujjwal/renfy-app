/**
 * Find in session: a literal, case-insensitive search of the text on screen.
 * Ported from LearnHarness `src/core/session-find.ts` (AGPL-3.0).
 */
export interface TextMatch {
	start: number;
	end: number;
}

export function findTextMatches(text: string, query: string): TextMatch[] {
	if (!query) return [];
	// Escape what was typed: it is never a pattern. RegExp keeps the original UTF-16 offsets,
	// which lower-casing the text would not (İ changes length).
	const literal = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
	return Array.from(text.matchAll(new RegExp(literal, "giu")), (m) => ({ start: m.index, end: m.index + m[0].length }));
}

/** The next or previous match, wrapping round. -1 when there are none. */
export function stepMatch(index: number, count: number, direction: 1 | -1): number {
	if (!count) return -1;
	return (((index + direction) % count) + count) % count;
}
