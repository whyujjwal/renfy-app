import { libraryEntryOf, type LibraryEntry } from "@renfy/core/course-library";
import { parseCourseDefinition, type CourseDefinition } from "@renfy/core/course";
import algos from "../library/algos.json" with { type: "json" };
import d2l from "../library/d2l.json" with { type: "json" };
import econ from "../library/econ.json" with { type: "json" };
import js from "../library/js.json" with { type: "json" };

export type { LibraryEntry, CourseDefinition };

/**
 * The curated tracks. To add one: put its file in library/ and add ONE line to this list
 * (an import above and its row below). Check it first with scripts/check-track.ts. Nothing else
 * needs editing: the app, the public pages, the sitemap and llms.txt all read this list.
 */
const RAW: Array<[string, unknown]> = [
	["algos", algos],
	["d2l", d2l],
	["econ", econ],
	["js", js],
];

function parseOne(name: string, raw: unknown): CourseDefinition {
	try {
		return parseCourseDefinition(raw);
	} catch (err) {
		throw new Error(`Library track "${name}" is not valid: ${err instanceof Error ? err.message : String(err)}`);
	}
}

/** The curated tracks, parsed once at import time (an invalid file throws here). */
export const LIBRARY: CourseDefinition[] = RAW.map(([name, raw]) => parseOne(name, raw));

export function libraryEntries(): LibraryEntry[] {
	return LIBRARY.map(libraryEntryOf);
}

export function libraryTrack(id: string): CourseDefinition | undefined {
	return LIBRARY.find((t) => t.id === id);
}
