/**
 * Quick search (Renfy mind gym): the index of everything a learner can jump
 * to, and the ranked search over it.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { applyCourseUpdate, buildCourseView, EMPTY_COURSE_PROGRESS, parseCourseDefinition } from "../src/core/course.ts";
import { buildQuickIndex, groupQuick, searchQuick } from "../src/core/quick-search.ts";

const la = parseCourseDefinition({
	id: "c-la01",
	code: "LA",
	title: "Linear Algebra",
	origin: "designed",
	materials: [{ id: "m1", title: "Book", url: "https://example.com/", kind: "book", free: true, why: "Good." }],
	sections: [
		{ id: "1.1", chapter: 1, chapterTitle: "Vectors", title: "Vectors and spaces", isIntro: false, url: "https://example.com/", words: 0, minutes: 30, materialId: "m1" },
		{ id: "1.2", chapter: 1, chapterTitle: "Vectors", title: "Dot products", isIntro: false, url: "https://example.com/", words: 0, minutes: 30, materialId: "m1" },
		{ id: "2.1", chapter: 2, chapterTitle: "Matrices", title: "Eigenvalues", isIntro: false, url: "https://example.com/", words: 0, minutes: 30, materialId: "m1" },
	],
});
const dsa = parseCourseDefinition({
	id: "c-dsa1",
	code: "DSA",
	title: "DSA sheet",
	origin: "imported",
	materials: [],
	sections: [{ id: "1.1", chapter: 1, chapterTitle: "Arrays", title: "Two Sum", isIntro: false, words: 0, minutes: 20, kind: "problem" }],
});

const TODAY = "2026-11-09";
const done = applyCourseUpdate(EMPTY_COURSE_PROGRESS, { sectionId: "1.1", done: true }, new Date("2026-11-07T10:00:00.000Z"));
const withSession = applyCourseUpdate(done, { sectionId: "1.2", chatId: "chat_open" }, new Date("2026-11-08T10:00:00.000Z"));
const chats = [{ id: "chat_open", title: "LA 1.2: Dot products", updatedAt: "2026-11-08T10:00:00.000Z" }];
const index = buildQuickIndex({
	courses: [buildCourseView(la, withSession, chats, TODAY), buildCourseView(dsa, EMPTY_COURSE_PROGRESS, [], TODAY)],
	sessions: [
		{ id: "chat_old", title: "Why is the sky blue", updatedAt: "2026-11-01T10:00:00.000Z" },
		{ id: "chat_open", title: "LA 1.2: Dot products", updatedAt: "2026-11-08T10:00:00.000Z" },
		{ id: "chat_prac", title: "Practice: LA 1.1", kind: "practice", updatedAt: "2026-11-09T08:00:00.000Z" },
	],
});
const byId = (id: string) => index.find((i) => i.id === id)!;

describe("the quick search index", () => {
	it("lists the pages and the things to start", () => {
		assert.deepEqual(index.filter((i) => i.group === "go").map((i) => i.href), ["/", "/tracks", "/progress", "/week", "/notebook", "/recall", "/profile", "/graph", "/welcome", "/settings"]);
		assert.deepEqual(index.filter((i) => i.group === "do").map((i) => i.title), ["New lesson", "New practice session", "Add a track", "Import a list"]);
	});

	it("lists every track with its progress, and knows a problem track", () => {
		assert.deepEqual(index.filter((i) => i.group === "track").map((i) => [i.title, i.hint, i.unit]), [
			["Linear Algebra", "1 of 3", "section"],
			["DSA sheet", "0 of 1", "problem"],
		]);
		assert.equal(byId("track:c-la01").href, "/tracks/c-la01");
	});

	it("lists every section; one with a lesson open goes back into the lesson", () => {
		assert.equal(index.filter((i) => i.group === "section").length, 4);
		assert.deepEqual([byId("section:c-la01:1.1").title, byId("section:c-la01:1.1").hint, byId("section:c-la01:1.1").href], ["1.1 Vectors and spaces", "Linear Algebra, done", "/tracks/c-la01"]);
		assert.deepEqual([byId("section:c-la01:1.2").hint, byId("section:c-la01:1.2").href], ["Linear Algebra, lesson open", "/chat/chat_open"]);
		assert.equal(byId("section:c-la01:2.1").hint, "Linear Algebra");
	});

	it("lists sessions newest first and marks practice", () => {
		const sessions = index.filter((i) => i.group === "session");
		assert.deepEqual(sessions.map((i) => i.id), ["session:chat_prac", "session:chat_open", "session:chat_old"]);
		assert.equal(sessions[0]!.hint, "Practice session");
		assert.equal(sessions[0]!.practice, true);
		assert.equal(sessions[2]!.hint, "Lesson");
	});

	it("leaves out archived tracks and tracks that could not be read", () => {
		const archived = { ...buildCourseView(la, EMPTY_COURSE_PROGRESS, [], TODAY), archived: true };
		const broken = { ...buildCourseView(dsa, EMPTY_COURSE_PROGRESS, [], TODAY), available: false };
		const empty = buildQuickIndex({ courses: [archived, broken], sessions: [] });
		assert.equal(empty.filter((i) => i.group === "track" || i.group === "section").length, 0);
	});
});

describe("searching", () => {
	it("with nothing typed shows pages, starters, tracks and recent sessions, not every section", () => {
		const r = searchQuick(index, "  ");
		assert.equal(r.filter((i) => i.group === "section").length, 0);
		assert.equal(r.filter((i) => i.group === "go").length, 10);
		assert.equal(r.filter((i) => i.group === "track").length, 2);
		assert.equal(r.filter((i) => i.group === "session").length, 3);
	});

	it("finds a section by a word in its title", () => {
		const r = searchQuick(index, "eigen");
		assert.equal(r[0]!.id, "section:c-la01:2.1");
	});

	it("finds a section by its number", () => {
		assert.ok(searchQuick(index, "1.2").some((i) => i.id === "section:c-la01:1.2"));
	});

	it("prefers a title match to a match in the quiet line", () => {
		const r = searchQuick(index, "linear");
		assert.equal(r[0]!.id, "track:c-la01");
		assert.ok(r.some((i) => i.group === "section"), "sections of that track still match through their line");
	});

	it("finds pages and sessions too, and nothing for nonsense", () => {
		assert.equal(searchQuick(index, "notebook")[0]!.href, "/notebook");
		assert.equal(searchQuick(index, "recall")[0]!.href, "/recall");
		assert.equal(searchQuick(index, "sky blue")[0]!.id, "session:chat_old");
		assert.deepEqual(searchQuick(index, "zzzqqq"), []);
	});

	it("groups results in a fixed order", () => {
		const groups = groupQuick(searchQuick(index, "")).map((g) => g.group);
		assert.deepEqual(groups, ["go", "do", "track", "session"]);
	});
});
