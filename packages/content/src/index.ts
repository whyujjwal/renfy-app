import { libraryEntryOf, type LibraryEntry } from "@renfy/core/course-library";
import { parseCourseDefinition, type CourseDefinition } from "@renfy/core/course";
import algebra from "../library/algebra.json" with { type: "json" };
import algorithms from "../library/algorithms.json" with { type: "json" };
import algos from "../library/algos.json" with { type: "json" };
import analysis from "../library/analysis.json" with { type: "json" };
import crypto from "../library/crypto.json" with { type: "json" };
import ctfp from "../library/ctfp.json" with { type: "json" };
import d2l from "../library/d2l.json" with { type: "json" };
import dbsys from "../library/dbsys.json" with { type: "json" };
import distsys from "../library/distsys.json" with { type: "json" };
import dlpapers from "../library/dlpapers.json" with { type: "json" };
import econ from "../library/econ.json" with { type: "json" };
import fcla from "../library/fcla.json" with { type: "json" };
import inference from "../library/inference.json" with { type: "json" };
import interp from "../library/interp.json" with { type: "json" };
import js from "../library/js.json" with { type: "json" };
import lf from "../library/lf.json" with { type: "json" };
import networks from "../library/networks.json" with { type: "json" };
import ostep from "../library/ostep.json" with { type: "json" };
import probability from "../library/probability.json" with { type: "json" };
import rl from "../library/rl.json" with { type: "json" };
import sicp from "../library/sicp.json" with { type: "json" };
import sre from "../library/sre.json" with { type: "json" };

export type { LibraryEntry, CourseDefinition };

/**
 * The curated tracks. To add one: put its file in library/ and add ONE line to this list
 * (an import above and its row below). Check it first with scripts/check-track.ts. Nothing else
 * needs editing: the app, the public pages, the sitemap and llms.txt all read this list.
 */
const RAW: Array<[string, unknown]> = [
	["interp", interp],
	["sre", sre],
	["ostep", ostep],
	["networks", networks],
	["dbsys", dbsys],
	["distsys", distsys],
	["fcla", fcla],
	["probability", probability],
	["analysis", analysis],
	["algebra", algebra],
	["d2l", d2l],
	["rl", rl],
	["dlpapers", dlpapers],
	["inference", inference],
	["algos", algos],
	["sicp", sicp],
	["algorithms", algorithms],
	["crypto", crypto],
	["lf", lf],
	["ctfp", ctfp],
	["js", js],
	["econ", econ],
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
