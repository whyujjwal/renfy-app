/**
 * Find in session: a literal, case-insensitive search of the text on screen.
 * Ported from LearnHarness `src/core/session-find.ts` (AGPL-3.0).
 */
export interface TextMatch {
	start: number;
	end: number;
}

export function findTextMatches(text: string, query: string): TextMatch[] {
	if (!query.trim()) return [];
	// Escape what was typed: it is never a pattern. RegExp keeps the original UTF-16 offsets,
	// which lower-casing the text would not (İ changes length).
	const literal = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
	// A space typed in the box stands for any run of spaces or line breaks: a sentence often breaks
	// across lines in the page's markup, and nobody types that.
	const spaced = literal.replace(/\s+/g, "\\s+");
	return Array.from(text.matchAll(new RegExp(spaced, "giu")), (m) => ({ start: m.index, end: m.index + m[0].length }));
}

/** A place in one of several pieces of text: which piece, and how far into it. */
export interface SegmentPoint {
	segment: number;
	offset: number;
}

export interface SegmentMatch {
	start: SegmentPoint;
	/** Just after the match's last character. */
	end: SegmentPoint;
}

/**
 * Matches in text that is on the page as several pieces in a row: a sentence with a bold phrase or
 * a word of code in it is three pieces, and a phrase the learner looks for may run across them.
 * The pieces are read as one text, and each match says where it starts and ends among them.
 */
export function findAcrossSegments(segments: readonly string[], query: string): SegmentMatch[] {
	const matches = findTextMatches(segments.join(""), query);
	if (matches.length === 0) return [];
	const starts: number[] = [];
	let total = 0;
	for (const s of segments) {
		starts.push(total);
		total += s.length;
	}
	// A match starts in the piece that holds its first character and ends in the one that holds its last.
	const startOf = (pos: number): SegmentPoint => {
		let i = segments.length - 1;
		while (i > 0 && (starts[i]! > pos || segments[i]!.length === 0)) i--;
		return { segment: i, offset: pos - starts[i]! };
	};
	const endOf = (pos: number): SegmentPoint => {
		let i = 0;
		while (i < segments.length - 1 && starts[i]! + segments[i]!.length < pos) i++;
		return { segment: i, offset: pos - starts[i]! };
	};
	return matches.map((m) => ({ start: startOf(m.start), end: endOf(m.end) }));
}

/** The next or previous match, wrapping round. -1 when there are none. */
export function stepMatch(index: number, count: number, direction: 1 | -1): number {
	if (!count) return -1;
	return (((index + direction) % count) + count) % count;
}
