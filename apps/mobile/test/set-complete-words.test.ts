import assert from "node:assert/strict";
import { test } from "node:test";
import { pieceFor, setCompleteButtons, setCompleteWords, statsSentence, whenPhrase } from "../components/set-complete/words.ts";

const base = { problem: false, label: "Section 2.1: Vectors", today: "2026-11-12", workoutDone: false } as const;

test("when phrases", () => {
	assert.equal(whenPhrase("2026-11-12", "2026-11-12"), "today");
	assert.equal(whenPhrase("2026-11-13", "2026-11-12"), "tomorrow");
	assert.equal(whenPhrase("2026-11-15", "2026-11-12"), "in 3 days");
	assert.equal(whenPhrase("2026-12-25", "2026-11-12"), "on Friday 25 December");
});

test("a lesson says what was finished and when it comes back", () => {
	const w = setCompleteWords({ ...base, role: "lesson", nextReviewOn: "2026-11-13", minutes: 18, checks: 5, rightFirst: 4, firstEver: true });
	assert.equal(w.title, "Set complete");
	assert.equal(w.sentences[0], "You finished Section 2.1: Vectors. It comes back for a short review tomorrow, before it fades.");
	assert.equal(w.sentences[1], "About 18 minutes and 5 checks, 4 right first time.");
	assert.match(w.sentences[2]!, /first one/);
});

test("problems are solved, reviews are fresh, practice is done", () => {
	assert.match(setCompleteWords({ ...base, problem: true, role: "lesson" }).sentences[0]!, /^You solved/);
	assert.equal(setCompleteWords({ ...base, role: "review" }).sentences[0], "Section 2.1: Vectors is fresh again.");
	assert.equal(setCompleteWords({ ...base, role: "practice", workoutDone: true }).title, "Workout complete");
});

test("no data leaves the numbers out", () => {
	assert.equal(statsSentence({}), null);
	assert.equal(statsSentence({ checks: 1, rightFirst: 1 }), "1 check, 1 right first time.");
});

test("buttons and pictures", () => {
	assert.equal(setCompleteButtons({ next: "practise", workoutDone: false }).main, "Next set: Practise");
	assert.equal(setCompleteButtons({ next: null, workoutDone: true }).main, "Done for today");
	assert.equal(setCompleteButtons({ next: null, workoutDone: false }).main, "Back to today");
	assert.equal(pieceFor("review", false), "cards");
	assert.equal(pieceFor("lesson", true), "cube");
	assert.equal(pieceFor("practice", false), "dumbbell");
});
