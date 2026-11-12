import { libraryEntryOf, type LibraryEntry } from "@renfy/core/course-library";
import { parseCourseDefinition, type CourseDefinition } from "@renfy/core/course";
import algos from "../library/algos.json" with { type: "json" };
import calculus from "../library/calculus.json" with { type: "json" };
import d2l from "../library/d2l.json" with { type: "json" };
import econ from "../library/econ.json" with { type: "json" };
import git from "../library/git.json" with { type: "json" };
import js from "../library/js.json" with { type: "json" };
import linalg from "../library/linalg.json" with { type: "json" };
import ml from "../library/ml.json" with { type: "json" };
import python from "../library/python.json" with { type: "json" };
import sql from "../library/sql.json" with { type: "json" };
import stats from "../library/stats.json" with { type: "json" };

export type { LibraryEntry, CourseDefinition };

const RAW: Array<[string, unknown]> = [
	["algos", algos],
	["calculus", calculus],
	["d2l", d2l],
	["econ", econ],
	["git", git],
	["js", js],
	["linalg", linalg],
	["ml", ml],
	["python", python],
	["sql", sql],
	["stats", stats],
];

function parseOne(name: string, raw: unknown): CourseDefinition {
	try {
		return parseCourseDefinition(raw);
	} catch (err) {
		throw new Error(`Library track "${name}" is not valid: ${err instanceof Error ? err.message : String(err)}`);
	}
}

/** The ready-made tracks, parsed once at import time (an invalid file throws here). */
export const LIBRARY: CourseDefinition[] = RAW.map(([name, raw]) => parseOne(name, raw));

export function libraryEntries(): LibraryEntry[] {
	return LIBRARY.map(libraryEntryOf);
}

export function libraryTrack(id: string): CourseDefinition | undefined {
	return LIBRARY.find((t) => t.id === id);
}
