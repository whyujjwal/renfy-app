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

import { SHARING_NOTE, communityCard, webLink } from "../components/tracks/logic.ts";
import type { CommunityTrack } from "@renfy/core/community";

const c = (o: Partial<CommunityTrack> = {}): CommunityTrack => ({ id: "c1", title: "T", description: "d", sections: 6, hours: 2, unit: "section", materials: ["Seeing the data", "Open stats"], by: "Maya", learners: 3, approvedAt: "2026-11-02T00:00:00Z", added: null, ...o });

test("a community card says who, how many learners, how big and what it is built on", () => {
	assert.deepEqual(communityCard(c()), { by: "by Maya", learners: "3 learners added it", scale: "6 sections, about 2 hours", materials: "Built on Seeing the data, Open stats" });
	assert.equal(communityCard(c({ by: null, learners: 0 })).by, "by a Renfy learner");
	assert.equal(communityCard(c({ learners: 0 })).learners, "Nobody has added it yet");
	assert.equal(communityCard(c({ learners: 1 })).learners, "1 learner added it");
	assert.equal(communityCard(c({ materials: [] })).materials, null);
	assert.equal(communityCard(c({ unit: "problem", sections: 1, hours: 1 })).scale, "1 problem, about 1 hour");
});

test("only web links open", () => {
	assert.equal(webLink("https://example.org/a"), "https://example.org/a");
	assert.equal(webLink("javascript:alert(1)"), null);
	assert.equal(webLink(null), null);
	assert.equal(webLink("not a link"), null);
});

test("the phone says sharing is done on the web, in one line", () => {
	assert.match(SHARING_NOTE, /web/);
	assert.doesNotMatch(SHARING_NOTE, /\n|[!→]/);
});
