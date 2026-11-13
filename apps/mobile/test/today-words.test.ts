import assert from "node:assert/strict";
import { test } from "node:test";
import { greetingFor, greetingLine, setNumber, shelfSize, timeAgo, trackPicture, weekLine, welcomeTitle, workoutLine, learnTimeLine } from "../components/today/words.ts";

test("greeting follows the hour and drops without a name", () => {
	assert.equal(greetingFor(8), "Good morning");
	assert.equal(greetingFor(12), "Good afternoon");
	assert.equal(greetingFor(19), "Good evening");
	assert.equal(greetingLine("Maya", 9, "Tuesday 10 November"), "Good morning, Maya. Tuesday 10 November.");
	assert.equal(greetingLine("  ", 9, "Tuesday 10 November"), "Tuesday 10 November");
});

test("welcome title and shelf size read plainly", () => {
	assert.equal(welcomeTitle(""), "Welcome to Renfy");
	assert.equal(welcomeTitle("Ana"), "Welcome, Ana");
	assert.equal(shelfSize({ sections: 16, hours: 6 }), "16 sections, about 6 hours of material");
	assert.equal(shelfSize({ sections: 30, hours: 15, unit: "problem" }), "30 problems, about 15 hours");
	assert.equal(shelfSize({ sections: 1, hours: 1, unit: "problem" }), "1 problem, about 1 hour");
});

test("week and workout lines", () => {
	assert.match(weekLine({ current: 3, lastSevenDays: 4, studiedToday: false }), /3 days in a row\. Study today/);
	assert.match(weekLine({ current: 0, lastSevenDays: 0, studiedToday: false }), /No study this week yet/);
	assert.equal(weekLine({ current: 1, lastSevenDays: 2, studiedToday: true }), "You studied 2 of the last 7 days.");
	assert.equal(workoutLine(45), "About 45 minutes today.");
	assert.equal(workoutLine(0), "Nothing planned yet.");
});

test("sets are numbered one to three", () => {
	assert.deepEqual(["warmup", "main", "cooldown"].map((k) => setNumber(k as "warmup")), [1, 2, 3]);
});

test("a track picture is the cube for problems, a coloured closed book otherwise", () => {
	assert.equal(trackPicture({ id: "x", unit: "problem" }), "cube");
	assert.equal(trackPicture({ id: "d2l" }), "book-closed-cobalt");
	assert.match(trackPicture({ id: "js-4k2x" }), /^book-closed-(cobalt|coral|mint|violet|sun)$/);
});

test("time ago", () => {
	const now = new Date("2026-11-12T12:00:00Z");
	assert.equal(timeAgo("2026-11-12T11:59:40Z", now), "just now");
	assert.equal(timeAgo("2026-11-12T11:55:00Z", now), "5 minutes ago");
	assert.equal(timeAgo("2026-11-12T09:00:00Z", now), "3 hours ago");
	assert.equal(timeAgo("2026-11-11T09:00:00Z", now), "yesterday");
	assert.equal(timeAgo("nonsense", now), "");
});

test("the Learn set's time says when a section is spread over several sittings", () => {
	assert.equal(learnTimeLine({ minutes: 20, sittings: 1, sectionMinutes: 20 }), "About 20 minutes.");
	assert.equal(learnTimeLine({ minutes: 1, sittings: 1, sectionMinutes: 1 }), "About 1 minute.");
	assert.equal(learnTimeLine({ minutes: 29, sittings: 4, sectionMinutes: 116 }), "About 29 minutes today. A long section: about 2 hours in all, over about 4 sittings.");
});
