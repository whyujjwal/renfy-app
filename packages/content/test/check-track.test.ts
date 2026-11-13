import assert from "node:assert/strict";
import { test } from "node:test";
import type { CourseDefinition, CourseSection } from "@renfy/core/course";
import { catalogueProblems } from "../scripts/check-track.ts";

function section(id: string, chapter: number, extra: Partial<CourseSection> = {}): CourseSection {
	return { id, chapter, chapterTitle: `Chapter ${chapter}`, title: `Section ${id}`, isIntro: false, url: `https://example.org/${id}`, words: 0, minutes: 30, materialId: "book", ...extra };
}

function curated(sections?: CourseSection[]): CourseDefinition {
	return {
		id: "sample",
		code: "SMP",
		title: "A sample track",
		url: "https://example.org",
		summary: "For anyone who wants a worked example of a curated track: by the end you can read a track file and say what is missing from it.",
		origin: "library",
		level: "foundations",
		area: "programming",
		listing: { slug: "sample", subject: "Samples", heading: "Study samples", owner: "Example" },
		materials: [{ id: "book", title: "The book", author: "A. Writer", url: "https://example.org", kind: "book", free: true, why: "A free book that covers the whole subject." }],
		sections: sections ?? Array.from({ length: 8 }, (_, i) => section(`${Math.floor(i / 2) + 1}.${(i % 2) + 1}`, Math.floor(i / 2) + 1)),
	} as CourseDefinition;
}

test("a well-formed curated track has no problems", () => {
	assert.deepEqual(catalogueProblems(curated()), []);
});

test("a chapter's opening section may have the chapter number as its id", () => {
	const sections = [section("1", 1, { isIntro: true }), section("1.1", 1), section("2", 2, { isIntro: true }), section("2.1", 2), section("3", 3, { isIntro: true }), section("3.1", 3), section("4", 4, { isIntro: true }), section("4.1", 4)];
	assert.deepEqual(catalogueProblems(curated(sections)), []);
});

test("a bare chapter number is not an id unless the section opens its chapter", () => {
	const sections = curated().sections.slice();
	sections[0] = section("1", 1);
	const problems = catalogueProblems(curated(sections));
	assert.equal(problems.length, 1);
	assert.equal(problems[0]!.where, "section 1");
});

test("a section whose id names another chapter is flagged", () => {
	const sections = curated().sections.slice();
	sections[1] = section("2.1", 1);
	const problems = catalogueProblems(curated(sections));
	assert.equal(problems.length, 1);
	assert.match(problems[0]!.what, /says chapter 2 but its chapter is 1/);
	const intro = curated().sections.slice();
	intro[0] = section("2", 1, { isIntro: true });
	assert.match(catalogueProblems(curated(intro))[0]!.what, /says chapter 2 but its chapter is 1/);
});

test("a track with no level, area or listing is flagged for each", () => {
	const t = curated();
	delete t.level;
	delete t.area;
	delete t.listing;
	assert.deepEqual(catalogueProblems(t).map((p) => p.where).sort(), ["area", "level", "listing"]);
});
