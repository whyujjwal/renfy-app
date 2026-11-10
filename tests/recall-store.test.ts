/**
 * Recall's file and operations on a temp data folder: a missing or broken file
 * reads as nothing answered, answers persist, a deleted takeaway drops its
 * card, and a finished drill is two minutes in the learning log.
 */
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { describe, it } from "node:test";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "renfy-recall-"));
process.env.RENFY_DATA_DIR = path.join(tmp, "data");
process.env.RENFY_COURSE_FILE = path.join(tmp, "no-such-sections.json");

const store = await import("../src/store/recall.ts");
const server = await import("../src/server/recall.ts");
const courses = await import("../src/store/courses.ts");
const { parseCourseDefinition, applyCourseUpdate, EMPTY_COURSE_PROGRESS } = await import("../src/core/course.ts");
const route = await import("../app/api/recall/route.ts");
const logServer = await import("../src/server/learning-log.ts");

const root = path.join(tmp, "data");
const DAY = (d: number) => new Date(2026, 10, d, 10, 0);

describe("recall store", () => {
	it("reads a missing file as empty", () => assert.deepEqual(store.readRecall(root).cards, []));
	it("reads a broken file as empty and moves it aside on the next write", () => {
		fs.mkdirSync(path.dirname(store.recallFile(root)), { recursive: true });
		fs.writeFileSync(store.recallFile(root), "{not json");
		assert.deepEqual(store.readRecall(root).cards, []);
		store.writeRecall({ cards: [] }, root);
		assert.ok(fs.readdirSync(path.dirname(store.recallFile(root))).some((f) => f.startsWith("cards.corrupt-")));
		assert.deepEqual(store.readRecall(root).cards, []);
	});
});

describe("recall operations", () => {
	const def = parseCourseDefinition({
		id: "c-rc000001", code: "RC", title: "Recall track", origin: "designed", materials: [],
		sections: [1, 2].map((n) => ({ id: `1.${n}`, chapter: 1, chapterTitle: "One", title: `Topic ${n}`, isIntro: false, words: 0, minutes: 20 })),
	});
	courses.writeStoredCourse(def);

	it("starts with nothing", () => {
		const v = server.recallView(DAY(10), root);
		assert.equal(v.total, 0);
		assert.equal(v.due, 0);
	});

	it("a takeaway becomes a card due the next day; answering moves it; finishing logs two minutes", () => {
		let p = applyCourseUpdate(EMPTY_COURSE_PROGRESS, { sectionId: "1.1", done: true, takeaway: "First idea." }, DAY(5));
		p = applyCourseUpdate(p, { sectionId: "1.2", done: true, takeaway: "Second idea." }, DAY(9));
		courses.writeCourseProgressFor("c-rc000001", p);
		const v = server.recallView(DAY(10), root);
		assert.equal(v.total, 2);
		assert.equal(v.due, 2);
		assert.equal(v.cards[0]!.key, "c-rc000001:1.1", "the most overdue first");

		const ok = server.answerRecall({ key: "c-rc000001:1.1", answer: "had" }, DAY(10), root);
		assert.ok(ok.ok);
		assert.equal(server.recallView(DAY(10), root).due, 1);
		assert.equal(store.readRecall(root).cards[0]!.due, "2026-11-13");

		const bad = server.answerRecall({ key: "nope", answer: "had" }, DAY(10), root);
		assert.ok(!bad.ok && bad.status === 404);
		const worse = server.answerRecall({ key: "c-rc000001:1.2", answer: "maybe" }, DAY(10), root);
		assert.ok(!worse.ok && worse.status === 400);

		const done = server.finishRecall(2, DAY(10), root);
		assert.ok(done.ok);
		const entries = logServer.listLogEntries({}, root);
		assert.equal(entries.length, 1);
		assert.equal(entries[0]!.minutes, 2);
		assert.equal(entries[0]!.day, "2026-11-10");
		assert.ok(!server.finishRecall(0, DAY(10), root).ok);
	});

	it("the route answers GET and rejects a bad POST", async () => {
		const get = await route.GET();
		assert.equal(get.status, 200);
		assert.ok("cards" in (await get.json()));
		const post = await route.POST(new Request("http://x/api/recall", { method: "POST", body: "nonsense" }));
		assert.equal(post.status, 400);
	});

	it("a card whose takeaway was removed disappears", () => {
		const p = applyCourseUpdate(EMPTY_COURSE_PROGRESS, { sectionId: "1.2", done: true, takeaway: "Second idea." }, DAY(9));
		courses.writeCourseProgressFor("c-rc000001", p);
		const v = server.recallView(DAY(10), root);
		assert.equal(v.total, 1);
		assert.ok(!v.cards.some((c) => c.key.endsWith(":1.1")));
	});
});
