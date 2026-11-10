/**
 * The welcome's pure parts (Renfy coach, Part A): the greeting, the shelf's
 * size line, the learner-name setting and the library entry's unit.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { libraryEntryOf } from "../src/core/course-library.ts";
import { parseCourseDefinition } from "../src/core/course.ts";
import { cleanLearnerName, LEARNER_NAME_MAX, sanitizeUserSettings } from "../src/core/settings.ts";
import { greetingFor, greetingLine, shelfSize, shelfSizeParts, welcomeTitle } from "../src/core/welcome.ts";
import { parseStudySettingsBody } from "../src/server/settings-body.ts";

describe("greeting", () => {
	it("is morning before 12, afternoon before 18, evening after", () => {
		assert.equal(greetingFor(0), "Good morning");
		assert.equal(greetingFor(11), "Good morning");
		assert.equal(greetingFor(12), "Good afternoon");
		assert.equal(greetingFor(17), "Good afternoon");
		assert.equal(greetingFor(18), "Good evening");
		assert.equal(greetingFor(23), "Good evening");
	});
	it("names the learner, or gives the date alone", () => {
		assert.equal(greetingLine("Maya", 9, "Tuesday 10 November"), "Good morning, Maya. Tuesday 10 November.");
		assert.equal(greetingLine("  ", 9, "Tuesday 10 November"), "Tuesday 10 November");
	});
	it("titles the welcome", () => {
		assert.equal(welcomeTitle(""), "Welcome to Renfy");
		assert.equal(welcomeTitle(" Maya "), "Welcome, Maya");
	});
});

describe("shelf size", () => {
	it("says sections or problems, in words", () => {
		assert.equal(shelfSize({ sections: 16, hours: 6, unit: "section" }), "16 sections, about 6 hours of material");
		assert.equal(shelfSize({ sections: 30, hours: 1, unit: "problem" }), "30 problems, about 1 hour");
		assert.equal(shelfSize({ sections: 1, hours: 1, unit: "section" }), "1 section, about 1 hour of material");
		assert.equal(shelfSize({ sections: 3, hours: 2 }), "3 sections, about 2 hours of material");
	});
	it("comes in two halves, so a card can break the line between them", () => {
		assert.deepEqual(shelfSizeParts({ sections: 124, hours: 23, unit: "section" }), { count: "124 sections", time: "about 23 hours of material" });
		assert.deepEqual(shelfSizeParts({ sections: 33, hours: 12, unit: "problem" }), { count: "33 problems", time: "about 12 hours" });
	});
});

describe("learner name", () => {
	it("is trimmed, collapsed and capped", () => {
		assert.equal(cleanLearnerName("  Maya   Rao "), "Maya Rao");
		assert.equal(cleanLearnerName(5), "");
		assert.equal(cleanLearnerName("x".repeat(100)).length, LEARNER_NAME_MAX);
	});
	it("cuts by whole characters, never through a surrogate pair", () => {
		const cut = cleanLearnerName("\u{1F600}".repeat(LEARNER_NAME_MAX + 10));
		assert.equal(Array.from(cut).length, LEARNER_NAME_MAX);
		assert.equal(cut, "\u{1F600}".repeat(LEARNER_NAME_MAX));
		assert.doesNotMatch(cut, /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/);
	});
	it("is kept by the study parser and the record sanitizer, and an empty one clears it", () => {
		const ok = parseStudySettingsBody({ learnerName: " Maya " });
		assert.ok(ok.ok && ok.settings.learnerName === "Maya");
		const empty = parseStudySettingsBody({ learnerName: "" });
		assert.ok(empty.ok && empty.settings.learnerName === undefined);
		assert.equal(parseStudySettingsBody({ learnerName: 4 }).ok, false);
		assert.equal(sanitizeUserSettings({ version: 1, study: { learnerName: " Sam " } })?.study?.learnerName, "Sam");
	});
});

describe("library entry unit", () => {
	const base = { id: "t", code: "T", title: "T", origin: "library", materials: [] };
	const section = (id: string, kind?: string) => ({ id, chapter: 1, chapterTitle: "A", title: id, isIntro: false, words: 0, minutes: 30, ...(kind ? { kind } : {}) });
	it("is problem only when every section is a problem", () => {
		assert.equal(libraryEntryOf(parseCourseDefinition({ ...base, sections: [section("1.1", "problem"), section("1.2", "problem")] })).unit, "problem");
		assert.equal(libraryEntryOf(parseCourseDefinition({ ...base, sections: [section("1.1", "problem"), section("1.2")] })).unit, "section");
		assert.equal(libraryEntryOf(parseCourseDefinition({ ...base, sections: [section("1.1")] })).unit, "section");
	});
});
