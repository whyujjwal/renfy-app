import assert from "node:assert/strict";
import { test } from "node:test";
import type { LibraryChapterView, LibraryEntry, LibraryMaterialView, LibrarySectionView } from "@renfy/core/course-library";
import { chapterHeading, curatedAction, curatedHeader, materialRow, sectionRow } from "../components/tracks/curated-logic.ts";

const entry: LibraryEntry = { id: "js", title: "JavaScript", summary: "Write real programs.", sections: 3, hours: 2, unit: "section", level: "intermediate", area: "programming", prerequisites: "You have written a little code." };

test("the header says level and shelf, size and what to know first", () => {
	assert.deepEqual(curatedHeader(entry), { title: "JavaScript", summary: "Write real programs.", shelf: "Intermediate, programming", scale: "3 sections, about 2 hours", knowFirst: "Know first: You have written a little code." });
	assert.equal(curatedHeader({ ...entry, prerequisites: undefined }).knowFirst, null);
	assert.equal(curatedHeader({ ...entry, level: undefined, area: undefined }).shelf, "");
});

test("the main button adds, says Adding, or opens the learner's copy", () => {
	assert.deepEqual(curatedAction({ copyId: null, adding: false, checking: false }), { kind: "add", label: "Add to my tracks", disabled: false });
	assert.deepEqual(curatedAction({ copyId: null, adding: true, checking: false }), { kind: "add", label: "Adding", disabled: true });
	assert.deepEqual(curatedAction({ copyId: null, adding: false, checking: true }), { kind: "add", label: "Add to my tracks", disabled: true });
	assert.deepEqual(curatedAction({ copyId: "js-4k2x", adding: false, checking: false }), { kind: "open", label: "Open your copy", disabled: false, trackId: "js-4k2x" });
});

const m = (o: Partial<LibraryMaterialView> = {}): LibraryMaterialView => ({ id: "b", title: "Eloquent JavaScript", author: "Marijn Haverbeke", kind: "book", url: "https://example.org/ejs", why: "Clear and free.", free: true, ...o });

test("a material says its kind in plain words, its author and whether it is free, and links only to web pages", () => {
	assert.deepEqual(materialRow(m()), { title: "Eloquent JavaScript", line: "Book, Marijn Haverbeke, free", why: "Clear and free.", link: "https://example.org/ejs" });
	assert.equal(materialRow(m({ kind: "video", author: undefined, free: false })).line, "Video series, may cost money");
	assert.equal(materialRow(m({ url: "javascript:alert(1)" })).link, null);
});

test("a chapter says its number, title and how many sections", () => {
	const ch = (chapter: number, n: number): LibraryChapterView => ({ chapter, title: "Values", sections: Array.from({ length: n }, (_, i) => ({ id: `${chapter}.${i}`, title: "x", isIntro: false, minutes: 5 })) });
	assert.deepEqual(chapterHeading(ch(1, 2), "section"), { number: "1", title: "Values", count: "2 sections" });
	assert.equal(chapterHeading(ch(0, 1), "section").number, "-");
	assert.equal(chapterHeading(ch(1, 1), "problem").count, "1 problem");
});

const s = (o: Partial<LibrarySectionView> = {}): LibrarySectionView => ({ id: "1.1", title: "Numbers", isIntro: false, minutes: 90, url: "https://example.org/js/1.1", where: "Chapter 1, part 2", ...o });

test("a section row has its number, title, time, where and an Open link", () => {
	assert.deepEqual(sectionRow(s(), 1), { number: "1.1", title: "Numbers", time: "1 hour 30 min, over several sittings", where: "Chapter 1, part 2", difficulty: null, link: "https://example.org/js/1.1", openLabel: "Open material: Numbers" });
	assert.equal(sectionRow(s({ isIntro: true }), 1).title, "Introduction");
	assert.equal(sectionRow(s(), 0).number, null);
	assert.equal(sectionRow(s({ url: "ftp://x" }), 1).link, null);
});

test("a problem row shows its difficulty", () => {
	const r = sectionRow(s({ kind: "problem", difficulty: "hard", minutes: 20 }), 1);
	assert.equal(r.difficulty, "Hard");
	assert.equal(r.openLabel, "Open problem: Numbers");
	assert.equal(r.time, "about 20 min");
});
