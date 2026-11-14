import assert from "node:assert/strict";
import { test } from "node:test";
import type { CourseMaterial } from "@renfy/core/course";
import * as tracks from "../components/tracks/logic.ts";

const sec = (id: string, over: Record<string, unknown> = {}) => ({ id, kind: "lesson", sessions: [], practiceSessions: [], worked: false, ...over }) as never;
const view = (sections: unknown[], over: Record<string, unknown> = {}) => ({ chapters: [{ chapter: 1, title: "One", sections, done: 0, total: sections.length }], done: 0, total: sections.length, minutesLeft: 0, ...over }) as never;

test("the track screen has Overview, Curriculum and Library, in that order", () => {
	assert.deepEqual(tracks.TRACK_SEGMENTS.map((s) => s.label), ["Overview", "Curriculum", "Library"]);
});

test("Learn and Practice carry on the latest session or start one; a problem has no Practice", () => {
	const ref = [{ id: "c1", title: "t", updatedAt: "x" }];
	assert.equal(tracks.learnLabel(sec("1.1")), "Learn");
	assert.equal(tracks.learnLabel(sec("1.1", { sessions: ref })), "Continue learning");
	assert.equal(tracks.learnLabel(sec("1.1", { kind: "problem" })), "Solve");
	assert.equal(tracks.learnLabel(sec("1.1", { kind: "problem", sessions: ref })), "Continue");
	assert.equal(tracks.practiceLabel(sec("1.1")), "Practice");
	assert.equal(tracks.practiceLabel(sec("1.1", { practiceSessions: ref })), "Continue practice");
	assert.equal(tracks.practiceLabel(sec("1.1", { kind: "problem" })), null);
	assert.equal(tracks.practiceChatId(sec("1.1", { practiceSessions: ref })), "c1");
	assert.equal(tracks.practiceChatId(sec("1.1")), null);
});

test("the progress line says what is done and how long is left", () => {
	assert.equal(tracks.trackProgressLine(view([sec("1"), sec("2")], { done: 1, total: 2, minutesLeft: 45 })), "1 of 2 sections done. About 45 minutes of study to go.");
	assert.equal(tracks.trackProgressLine(view([sec("1")], { done: 0, total: 1, minutesLeft: 1 })), "0 of 1 sections done. About 1 minute of study to go.");
	assert.equal(tracks.trackProgressLine(view([sec("1"), sec("2")], { done: 0, total: 2, minutesLeft: 150 })), "0 of 2 sections done. About 3 hours of study to go.");
	assert.equal(tracks.trackProgressLine(view([sec("1", { kind: "problem" })], { done: 1, total: 1 })), "1 of 1 problems solved. Every problem solved.");
});

test("what you'll be able to do comes from the goal, else the summary", () => {
	assert.deepEqual(tracks.outcomeLines({ goal: "Read papers", summary: "A course" }), { outcome: "Read papers", about: "A course" });
	assert.deepEqual(tracks.outcomeLines({ summary: "A course" }), { outcome: "A course", about: "" });
	assert.deepEqual(tracks.outcomeLines({}), { outcome: "", about: "" });
});

test("the next step is where to begin until something is studied", () => {
	assert.equal(tracks.nextHeading(view([sec("1")])), "Where to begin");
	assert.equal(tracks.nextHeading(view([sec("1", { worked: true })])), "Next in your track");
	assert.equal(tracks.nextHeading(view([sec("1", { kind: "problem" })], { done: 1 })), "Next problem");
});

const mat = (id: string, kind: CourseMaterial["kind"], over: Partial<CourseMaterial> = {}): CourseMaterial => ({ id, title: id, url: "https://example.test", kind, free: true, why: "", ...over });

test("the Library groups materials by kind and says what each is", () => {
	const groups = tracks.materialGroups([mat("a", "book"), mat("b", "video"), mat("c", "book")]);
	assert.deepEqual(groups.map((g) => [g.label, g.items.map((m) => m.id)]), [["Books", ["a", "c"]], ["Videos", ["b"]]]);
	assert.equal(tracks.materialMeta(mat("a", "book", { author: "Deisenroth" })), "Book, Deisenroth, free");
	assert.equal(tracks.materialMeta(mat("a", "paper", { free: false })), "Paper, may cost money");
	assert.equal(tracks.webLink("javascript:alert(1)"), null);
	assert.equal(tracks.webLink("https://d2l.ai"), "https://d2l.ai/");
});
