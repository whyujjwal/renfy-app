/**
 * Fuzzy scoring for pickers and search boxes. Space-separated words; every word must match some field
 * (case-insensitive substring). Exact beats prefix beats a match buried inside.
 * Ported from LearnHarness `src/core/fuzzy.ts` (AGPL-3.0).
 */

/** Score one candidate, or null when any word matches no field. Higher is better. */
export function fuzzyScore(query: string, ...fields: string[]): number | null {
	const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
	if (words.length === 0) return 0;
	const hay = fields.map((f) => f.toLowerCase());
	let total = 0;
	for (const word of words) {
		let best = -1;
		for (const f of hay) {
			if (f === word) best = Math.max(best, 100);
			else if (f.startsWith(word)) best = Math.max(best, 60);
			else {
				const at = f.indexOf(word);
				if (at !== -1) best = Math.max(best, 30 - Math.min(at, 27));
			}
		}
		if (best < 0) return null;
		total += best;
	}
	// The whole query sitting together in one field beats the words being scattered.
	if (hay.some((f) => f.includes(words.join(" ")))) total += 50;
	return total;
}
