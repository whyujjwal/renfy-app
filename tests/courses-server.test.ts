/**
 * The courses surface (Renfy platform, Task 3): D2L plus saved courses, the
 * ready-made library, progress updates, archive/rename/remove. Runs on a temp
 * data root and a temp D2L section list; never the learner's real data.
 */
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { describe, it } from "node:test";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "renfy-courses-server-"));
process.env.RENFY_DATA_DIR = path.join(tmp, "data");
const sectionsFile = path.join(tmp, "sections.json");
fs.writeFileSync(sectionsFile, JSON.stringify([
	{ id: "2", chapter: 2, chapterTitle: "Preliminaries", title: "Preliminaries", isIntro: true, framework: "PyTorch", file: "/b/02.md", url: "https://d2l.ai/chapter_preliminaries/index.html", words: 400 },
	{ id: "2.1", chapter: 2, chapterTitle: "Preliminaries", title: "Data Manipulation", isIntro: false, framework: "PyTorch", file: "/b/02.01.md", url: "https://d2l.ai/chapter_preliminaries/ndarray.html", words: 2000 },
]));
process.env.RENFY_COURSE_FILE = sectionsFile;

const server = await import("../src/server/courses.ts");
const store = await import("../src/store/courses.ts");
const { parseCourseDefinition, uniqueCourseCode } = await import("../src/core/course.ts");

const designed = parseCourseDefinition({
	id: "c-la000001",
	code: "LA",
	title: "Linear Algebra",
	origin: "designed",
	createdAt: "2026-11-09T00:00:00.000Z",
	materials: [{ id: "m1", title: "Book", url: "https://example.com/book", kind: "book", free: true, why: "Good." }],
	sections: [
		{ id: "1.1", chapter: 1, chapterTitle: "Start", title: "Vectors", isIntro: false, url: "https://example.com/book", words: 0, minutes: 30, materialId: "m1" },
		{ id: "1.2", chapter: 1, chapterTitle: "Start", title: "Matrices", isIntro: false, url: "https://example.com/book", words: 0, minutes: 40, materialId: "m1" },
	],
});
store.writeStoredCourse(designed);

describe("courses server", () => {
	it("lists D2L first, then saved courses, with progress in each summary", () => {
		const summaries = server.courseSummaries();
		assert.deepEqual(summaries.map((c) => c.id), ["d2l", "c-la000001"]);
		const la = summaries[1]!;
		assert.equal(la.total, 2);
		assert.equal(la.done, 0);
		assert.equal(la.nextTitle, "Vectors");
		assert.equal(la.minutesLeft, 70);
		assert.equal(la.archived, false);
	});

	it("adds a ready-made course with its own id and a code that does not clash", () => {
		const library = server.listLibrary();
		const d2l = library.find((e) => e.id === "d2l");
		assert.ok(d2l, "the D2L library course ships with the app");
		assert.ok(d2l.sections > 100);
		const added = server.addLibraryCourse("d2l");
		assert.ok(added);
		assert.match(added.id, /^d2l-[a-z0-9]{4}$/);
		assert.equal(added.code, "D2L2");
		assert.equal(added.origin, "library");
		assert.ok(added.sections.every((s) => s.url?.startsWith("https://d2l.ai/") && !s.file));
		assert.ok(server.courseSummaries().some((c) => c.id === added.id));
		assert.equal(server.addLibraryCourse("nope"), null);
	});

	it("updates progress and refuses unknown sections", () => {
		const missing = server.updateCourseById("c-la000001", { sectionId: "9.9", done: true });
		assert.deepEqual(missing, { ok: false, status: 404, error: "No such section" });
		const ok = server.updateCourseById("c-la000001", { sectionId: "1.1", done: true });
		assert.equal(ok.ok, true);
		assert.equal(ok.ok && ok.view.done, 1);
		assert.equal(server.courseViewById("c-la000001")?.next?.id, "1.2");
		assert.equal(server.updateCourseById("c-nothere", { sectionId: "1.1", done: true }).ok, false);
	});

	it("takes how sure a learner was only with a review session, and only 1 to 3", async () => {
		const chat = (await import("../src/store/chats.ts")).chatStore.createChat("Practice: LA 1.2: Matrices", "practice");
		server.updateCourseById("c-la000001", { sectionId: "1.2", done: true });
		const sure = "Pick how sure you are.";
		assert.deepEqual(server.updateCourseById("c-la000001", { sectionId: "1.2", reviewChatId: chat.id, reviewSure: 4 }), { ok: false, status: 400, error: sure });
		assert.deepEqual(server.updateCourseById("c-la000001", { sectionId: "1.2", done: true, reviewSure: 2 }), { ok: false, status: 400, error: sure });
		const ok = server.updateCourseById("c-la000001", { sectionId: "1.2", reviewChatId: chat.id, reviewSure: 2 });
		assert.equal(ok.ok, true);
		assert.deepEqual(store.readCourseProgressFor("c-la000001").sections["1.2"]!.reviewResults, [{ sure: 2, early: true }]);
	});

	it("saves a takeaway on its own and refuses one that isn't text", () => {
		const saved = server.updateCourseById("c-la000001", { sectionId: "1.2", takeaway: "Matrices are linear maps." });
		assert.equal(saved.ok, true);
		assert.equal(saved.ok && saved.view.chapters[0]!.sections[1]!.takeaway, "Matrices are linear maps.");
		assert.deepEqual(server.updateCourseById("c-la000001", { sectionId: "1.2", takeaway: 5 }), { ok: false, status: 400, error: "takeaway must be text" });
	});

	it("won't remove or rename D2L, but can archive it", () => {
		assert.deepEqual(server.removeCourse("d2l"), { ok: false, status: 400, error: "The D2L book track can't be removed. You can archive it." });
		assert.equal(server.editCourse("d2l", { title: "Mine" }).ok, false);
		assert.equal(server.editCourse("d2l", { archived: true }).ok, true);
		assert.equal(server.courseSummaries().find((c) => c.id === "d2l")?.archived, true);
		assert.equal(server.availableCourses().some((c) => c.id === "d2l"), false);
		assert.equal(server.editCourse("d2l", { archived: false }).ok, true);
		assert.equal(server.availableCourses()[0]?.id, "d2l");
	});

	it("renames and removes a saved course", () => {
		const renamed = server.editCourse("c-la000001", { title: "Linear Algebra, properly" });
		assert.equal(renamed.ok && renamed.course.title, "Linear Algebra, properly");
		assert.deepEqual(server.removeCourse("c-la000001"), { ok: true });
		assert.equal(server.courseViewById("c-la000001"), null);
	});

	it("only offers ready-made courses you don't already have", () => {
		assert.equal(server.listLibrary().some((e) => e.id === "d2l"), true);
		assert.equal(server.libraryToAdd().some((e) => e.id === "d2l"), false, "the D2L book is already here");
	});

	it("imports a pasted list as a track, with the ticked items already done", () => {
		const before = server.availableCourses({ includeArchived: true }).length;
		const outcome = server.importTrack({
			title: "  Striver Sheet ",
			kind: "problem",
			text: "# Arrays\n- [x] Two Sum - Easy\n- [ ] Three Sum (medium)\n# Graphs\n- Islands https://leetcode.com/problems/number-of-islands/",
		});
		assert.equal(outcome.ok, true);
		if (!outcome.ok) return;
		const { course } = outcome;
		assert.match(course.id, /^imp-[a-z0-9]{6}$/);
		assert.equal(course.origin, "imported");
		assert.equal(course.title, "Striver Sheet");
		assert.equal(course.sections.length, 3);
		assert.equal(server.availableCourses({ includeArchived: true }).length, before + 1);
		const view = server.courseViewById(course.id);
		assert.equal(view?.done, 1);
		assert.equal(view?.next?.id, "1.2");
		const first = view?.chapters[0]?.sections[0];
		assert.equal(first?.done, true);
		assert.equal(first?.kind, "problem");
		assert.equal(first?.difficulty, "easy");
		// Ticked before Renfy: done, but not dated today, not a study day and no review pile.
		assert.equal(first?.doneAt, undefined);
		assert.equal(first?.review, null);
		assert.equal(view?.chapters[1]?.sections[0]?.url, "https://leetcode.com/problems/number-of-islands/");
	});

	it("imports a list of things to study as lessons, and keeps codes apart", () => {
		const a = server.importTrack({ title: "Reading list", kind: "lesson", text: "Chapter one\nChapter two" });
		const b = server.importTrack({ title: "Reading list", kind: "lesson", text: "Chapter one" });
		assert.ok(a.ok && b.ok);
		if (!a.ok || !b.ok) return;
		assert.ok(a.course.sections.every((s) => s.kind === undefined));
		assert.notEqual(a.course.code, b.course.code);
		assert.notEqual(a.course.id, b.course.id);
	});

	it("refuses an import with nothing in it, and a malformed one, in plain words", () => {
		const nothing = "Renfy found nothing to import. Paste one item per line.";
		assert.deepEqual(server.importTrack({ title: "T", kind: "problem", text: "---\n\n123" }), { ok: false, status: 400, error: nothing });
		assert.deepEqual(server.importTrack({ title: "T", kind: "problem", text: "   " }), { ok: false, status: 400, error: "Paste the list you want to import." });
		assert.deepEqual(server.importTrack({ title: " ", kind: "problem", text: "A" }), { ok: false, status: 400, error: "Give the track a name of 1 to 120 characters." });
		assert.deepEqual(server.importTrack({ title: "x".repeat(121), kind: "problem", text: "A" }), { ok: false, status: 400, error: "Give the track a name of 1 to 120 characters." });
		assert.deepEqual(server.importTrack({ title: "T", kind: "other", text: "A" }), { ok: false, status: 400, error: "kind must be problem or lesson" });
		assert.deepEqual(server.importTrack({ title: "T", kind: "problem", text: "a".repeat(200 * 1024 + 1) }), { ok: false, status: 400, error: "That list is too long. The most Renfy can read is 200 KB." });
		assert.equal(server.importTrack(null).ok, false);
	});

	it("makes course codes unique", () => {
		assert.equal(uniqueCourseCode("LA", ["LA", "LA2"]), "LA3");
		assert.equal(uniqueCourseCode("ML", ["LA"]), "ML");
		assert.equal(uniqueCourseCode("ABCDEFGHIJKL", ["ABCDEFGHIJKL"]), "ABCDEFGHIJK2");
	});
});
