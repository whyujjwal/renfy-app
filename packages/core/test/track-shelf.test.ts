/**
 * How the curated tracks are laid out for a learner: by shelf (area) in the shelves' own order, easiest
 * first inside a shelf, narrowed by area and level. Nothing here knows which tracks exist.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { LibraryEntry } from "../src/course-library.ts";
import { TRACK_AREAS } from "../src/course.ts";
import { areaGroups, entryScale, entryShelfLine, levelGroups, shelfAreas, shelfLevels } from "../src/track-shelf.ts";

const e = (id: string, extra: Partial<LibraryEntry> = {}): LibraryEntry => ({ id, title: id.toUpperCase(), summary: "s", sections: 10, hours: 4, unit: "section", level: "foundations", area: "maths", ...extra });

const entries: LibraryEntry[] = [
	e("real", { area: "maths", level: "advanced", title: "Real analysis" }),
	e("os", { area: "systems", level: "advanced", title: "Operating systems" }),
	e("calc", { area: "maths", level: "foundations", title: "Calculus" }),
	e("dist", { area: "systems", level: "intermediate", title: "Distributed systems" }),
	e("sicp", { area: "programming", level: "intermediate", title: "SICP" }),
	e("algos", { area: "theory", level: "intermediate", title: "Algorithms", unit: "problem", sections: 33 }),
	e("loose", { area: undefined, level: undefined, title: "Loose" }),
];

describe("groups by area", () => {
	it("follows the order of the shelves, skips an empty one, and puts the easier track first", () => {
		const g = areaGroups(entries);
		assert.deepEqual(g.map((x) => x.area), ["systems", "maths", "theory", "programming", null].sort((a, b) => order(a) - order(b)));
		const maths = g.find((x) => x.area === "maths")!;
		assert.deepEqual(maths.entries.map((x) => x.id), ["calc", "real"]);
		assert.equal(maths.label, "Maths");
		assert.deepEqual(g.find((x) => x.area === "systems")!.entries.map((x) => x.id), ["dist", "os"]);
		assert.equal(g.find((x) => x.area === "ml"), undefined);
	});

	it("keeps a track with no shelf at the end under a plain name, never drops it", () => {
		const g = areaGroups(entries);
		assert.equal(g.at(-1)!.area, null);
		assert.equal(g.at(-1)!.label, "More tracks");
		assert.deepEqual(g.at(-1)!.entries.map((x) => x.id), ["loose"]);
	});

	it("narrows by area and by level", () => {
		assert.deepEqual(areaGroups(entries, { area: "maths" }).map((x) => x.area), ["maths"]);
		assert.deepEqual(areaGroups(entries, { level: "advanced" }).flatMap((x) => x.entries.map((y) => y.id)), ["os", "real"]);
		assert.deepEqual(areaGroups(entries, { area: "maths", level: "intermediate" }), []);
		assert.deepEqual(areaGroups([]), []);
	});
});

describe("groups by level", () => {
	it("shows foundations, then intermediate, then advanced, each by shelf", () => {
		const g = levelGroups(entries);
		assert.deepEqual(g.map((x) => x.level), ["foundations", "intermediate", "advanced", null]);
		assert.deepEqual(g[1]!.entries.map((x) => x.id), ["dist", "algos", "sicp"]);
		assert.equal(g[0]!.label, "Foundations");
		assert.deepEqual(levelGroups(entries, { area: "systems" }).map((x) => x.level), ["intermediate", "advanced"]);
	});
});

describe("what the filters offer", () => {
	it("lists only shelves and levels that have a track, in their own order", () => {
		assert.deepEqual(shelfAreas(entries), ["systems", "maths", "theory", "programming"]);
		assert.deepEqual(shelfLevels(entries), ["foundations", "intermediate", "advanced"]);
		assert.deepEqual(shelfAreas([]), []);
	});
});

describe("what a card says", () => {
	it("counts sections or problems and hours", () => {
		assert.equal(entryScale(e("a", { sections: 1, hours: 1 })), "1 section, about 1 hour");
		assert.equal(entryScale(e("a", { sections: 33, hours: 12, unit: "problem" })), "33 problems, about 12 hours");
	});
	it("keeps CS capitalised", () => {
		assert.equal(entryShelfLine(e("a", { level: "intermediate", area: "theory" })), "Intermediate, CS theory and languages");
	});
	it("names level and shelf, or says nothing when there are none", () => {
		assert.equal(entryShelfLine(e("a", { level: "advanced", area: "ml" })), "Advanced, machine learning");
		assert.equal(entryShelfLine(e("a", { level: "advanced", area: undefined })), "Advanced");
		assert.equal(entryShelfLine(e("a", { level: undefined, area: undefined })), "");
	});
});

function order(a: string | null) {
	return a === null ? 99 : (TRACK_AREAS as readonly string[]).indexOf(a);
}
