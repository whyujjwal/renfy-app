import assert from "node:assert/strict";
import { test } from "node:test";
import type { LibraryEntry } from "@renfy/core/course-library";
import { libraryCard, shelfFilterOptions, shelfSections } from "../components/tracks/logic.ts";

const e = (id: string, extra: Partial<LibraryEntry> = {}): LibraryEntry => ({ id, title: id, summary: "s", sections: 12, hours: 5, unit: "section", level: "foundations", area: "maths", ...extra });
const entries = [e("os", { area: "systems", level: "advanced" }), e("calc"), e("sicp", { area: "programming", level: "intermediate", prerequisites: "You can code." })];

test("sections follow the shelves' order with the easier track first", () => {
	assert.deepEqual(shelfSections(entries, {}, "area").map((s) => [s.label, s.entries.map((x) => x.id)]), [
		["Computer systems", ["os"]],
		["Maths", ["calc"]],
		["Programming", ["sicp"]],
	]);
});

test("a new learner sees foundations before advanced when grouped by level", () => {
	assert.deepEqual(shelfSections(entries, {}, "level").map((s) => s.label), ["Foundations", "Intermediate", "Advanced"]);
	assert.deepEqual(shelfSections(entries, { level: "advanced" }, "level").map((s) => s.label), ["Advanced"]);
});

test("the filters offer only the shelves and levels that exist, each with All first", () => {
	const o = shelfFilterOptions(entries);
	assert.deepEqual(o.areas.map((x) => x.label), ["All subjects", "Computer systems", "Maths", "Programming"]);
	assert.deepEqual(o.levels.map((x) => x.value), ["all", "foundations", "intermediate", "advanced"]);
	assert.deepEqual(shelfFilterOptions([e("a")]), { areas: [], levels: [] });
});

test("a card says level and shelf, size, and what to know first", () => {
	assert.deepEqual(libraryCard(entries[2]!), { shelf: "Intermediate, programming", scale: "12 sections, about 5 hours", knowFirst: "You can code." });
	assert.equal(libraryCard(entries[0]!).knowFirst, null);
});
