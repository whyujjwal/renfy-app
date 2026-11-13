/** What a learner can read about a curated track before adding it. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseCourseDefinition } from "../src/course.ts";
import { MATERIAL_KIND_WORDS, copyOfLibrary, isCopyOf, libraryEntryOf, libraryTrackViewOf } from "../src/course-library.ts";

const track = parseCourseDefinition({
	id: "ostep",
	code: "OS",
	title: "Operating systems with OSTEP",
	url: "https://example.org/ostep/",
	summary: "For people who can program.",
	origin: "library",
	level: "advanced",
	area: "systems",
	prerequisites: "You can write C.",
	materials: [
		{ id: "book", title: "Three Easy Pieces", author: "Arpaci-Dusseau", url: "https://example.org/ostep/", kind: "book", free: true, why: "A clear, free book." },
		{ id: "vid", title: "Lectures", url: "https://example.org/v", kind: "video", free: false, why: "Watch." },
	],
	sections: [
		{ id: "1.1", chapter: 1, chapterTitle: "Virtualization", title: "Processes", isIntro: false, file: "/Users/me/secret/1.md", url: "https://example.org/a.pdf", words: 4000, minutes: 25, where: "Chapter 4", materialId: "book" },
		{ id: "1.2", chapter: 1, chapterTitle: "Virtualization", title: "Scheduling", isIntro: false, words: 1000, materialId: "book" },
		{ id: "1.3", chapter: 1, chapterTitle: "Virtualization", title: "Tiny", isIntro: false, words: 10 },
		{ id: "2.1", chapter: 2, chapterTitle: "Concurrency", title: "Locks", isIntro: false, words: 0, minutes: 30, kind: "problem", difficulty: "hard" },
	],
});

describe("libraryTrackViewOf", () => {
	const view = libraryTrackViewOf(track);

	it("carries the catalogue entry and the home page", () => {
		assert.deepEqual(view.entry, libraryEntryOf(track));
		assert.equal(view.url, "https://example.org/ostep/");
	});

	it("lists the materials with their kind", () => {
		assert.deepEqual(view.materials[0], { id: "book", title: "Three Easy Pieces", author: "Arpaci-Dusseau", kind: "book", url: "https://example.org/ostep/", why: "A clear, free book.", free: true });
		assert.equal(view.materials[1]!.author, undefined);
		assert.equal(view.materials[1]!.free, false);
	});

	it("groups the sections into chapters in order, with minutes by the usual rule", () => {
		assert.deepEqual(view.chapters.map((c) => [c.chapter, c.title, c.sections.length]), [[1, "Virtualization", 3], [2, "Concurrency", 1]]);
		assert.deepEqual(view.chapters[0]!.sections.map((s) => s.minutes), [25, 5, 1]);
		assert.equal(view.chapters[0]!.sections[0]!.where, "Chapter 4");
		assert.equal(view.chapters[1]!.sections[0]!.kind, "problem");
		assert.equal(view.chapters[1]!.sections[0]!.difficulty, "hard");
	});

	it("never includes a local file path", () => {
		assert.equal(JSON.stringify(view).includes("secret"), false);
		assert.equal("file" in view.chapters[0]!.sections[0]!, false);
	});
});

describe("MATERIAL_KIND_WORDS", () => {
	it("says each kind in plain words", () => {
		assert.equal(MATERIAL_KIND_WORDS.video, "video series");
		assert.equal(MATERIAL_KIND_WORDS.docs, "official guide");
	});
});

describe("the learner's own copy", () => {
	it("recognises a track made from a curated track", () => {
		assert.equal(isCopyOf("js", "js"), true);
		assert.equal(isCopyOf("js-4k2x", "js"), true);
		assert.equal(isCopyOf("js-4k2x9", "js"), false);
		assert.equal(isCopyOf("jsx-4k2x", "js"), false);
	});

	it("finds the copy among active and archived tracks, library ones only", () => {
		const mine = [{ id: "js-ab12", origin: "designed" }, { id: "js-cd34", origin: "library" }];
		assert.equal(copyOfLibrary(mine, "js"), "js-cd34");
		assert.equal(copyOfLibrary(mine, "algos"), null);
	});
});
