/**
 * The D2L course and lesson saving (personal "learning" branch): the pure
 * course view, progress updates, title matching, the course store on a temp
 * data root, and the one-time data move on temp folders. Nothing here reads
 * or writes the learner's real ~/Learning folders.
 */
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { describe, it } from "node:test";
import {
	applyCourseUpdate,
	buildCourseView,
	lessonPrompt,
	lessonTitle,
	parseCourseProgress,
	parseCourseSections,
	sectionIdFromTitle,
	sectionLabel,
	type CourseProgress,
	type CourseSection,
} from "../src/core/course.ts";

const raw = [
	{ id: "0.1", chapter: 0, chapterTitle: "Front matter", title: "Preface", isIntro: false, framework: "PyTorch", file: "/b/00.01-preface.md", url: "https://d2l.ai/chapter_preface/index.html", words: 3365 },
	{ id: "1", chapter: 1, chapterTitle: "Introduction", title: "Introduction", isIntro: true, framework: "PyTorch", file: "/b/01.00-intro.md", url: "https://d2l.ai/chapter_introduction/index.html", words: 12605 },
	{ id: "2", chapter: 2, chapterTitle: "Preliminaries", title: "Preliminaries", isIntro: true, framework: "PyTorch", file: "/b/02.00-intro.md", url: "https://d2l.ai/chapter_preliminaries/index.html", words: 218 },
	{ id: "2.1", chapter: 2, chapterTitle: "Preliminaries", title: "Data Manipulation", isIntro: false, framework: "PyTorch", file: "/b/02.01-data-manipulation.md", url: "https://d2l.ai/chapter_preliminaries/ndarray.html", words: 2000 },
	{ id: "21.1", chapter: 21, chapterTitle: "Recommender Systems", title: "Overview", isIntro: false, framework: "MXNet", file: "/b/21.01.md", url: "https://d2l.ai/x.html", words: 50 },
];
const sections: CourseSection[] = parseCourseSections(raw);
const empty: CourseProgress = { version: 1, sections: {} };
const S = (i: number): CourseSection => sections[i]!;

describe("course: labels, titles and prompts", () => {
	it("labels front matter, chapter intros and sections the way the book does", () => {
		assert.equal(sectionLabel(S(0)), "Preface");
		assert.equal(sectionLabel(S(1)), "Chapter 1: Introduction");
		assert.equal(sectionLabel(S(3)), "Section 2.1: Data Manipulation");
	});

	it("names the file and the section's own framework in the lesson prompt", () => {
		assert.equal(
			lessonPrompt(S(3)),
			"Teach me from the book Dive into Deep Learning (d2l.ai), Section 2.1: Data Manipulation. Lesson material: /b/02.01-data-manipulation.md - read it first and follow its order, notation and its PyTorch code. Show the book's figures from that file when they help.",
		);
		assert.match(lessonPrompt(S(4)), /its MXNet code/);
		assert.match(lessonPrompt(S(0)), /\(d2l\.ai\), the Preface section\. Lesson material: \/b\/00\.01-preface\.md/);
	});

	it("reads the section back from course titles and older hand-typed prompts", () => {
		assert.equal(lessonTitle(S(3)), "D2L 2.1: Data Manipulation");
		assert.equal(sectionIdFromTitle("D2L 2.1 · Data Manipulation"), "2.1", "the earlier title form still matches");
		assert.equal(sectionIdFromTitle(lessonTitle(S(3))), "2.1");
		assert.equal(sectionIdFromTitle(lessonTitle(S(0))), "0.1");
		assert.equal(sectionIdFromTitle("Teach me from the book Dive into Deep Learning (d2l.ai), Chapter 1:…"), "1");
		assert.equal(sectionIdFromTitle("Teach me from the book Dive into Deep Learning (d2l.ai), Section 2.1: Data"), "2.1");
		assert.equal(sectionIdFromTitle("Why is the sky blue?"), null);
		assert.equal(sectionIdFromTitle("Chapter 3 of something else"), null);
	});
});

describe("course: parsing", () => {
	it("rejects a section list that is not one, and duplicate ids", () => {
		assert.throws(() => parseCourseSections({}), /not a list/);
		assert.throws(() => parseCourseSections([raw[0], raw[0]]), /appears twice/);
		assert.throws(() => parseCourseSections([{ id: "x" }]), /no valid id/);
	});

	it("reads unknown progress shapes as empty, and keeps only valid fields", () => {
		assert.deepEqual(parseCourseProgress(null), empty);
		assert.deepEqual(parseCourseProgress({ sections: { "2.1": { done: true, doneAt: "t", chatIds: ["a", 3], extra: 1 }, bad: 5 } }), {
			version: 1,
			sections: { "2.1": { done: true, doneAt: "t", chatIds: ["a"] } },
		});
	});
});

describe("course: updates", () => {
	const now = new Date("2026-11-09T10:00:00.000Z");

	it("ticks, keeps the first tick time, and unticks", () => {
		const ticked = applyCourseUpdate(empty, { sectionId: "2.1", done: true }, now);
		assert.deepEqual(ticked.sections["2.1"]!, { done: true, doneAt: now.toISOString() });
		const again = applyCourseUpdate(ticked, { sectionId: "2.1", done: true }, new Date("2027-01-01T00:00:00.000Z"));
		assert.equal(again.sections["2.1"]!.doneAt, now.toISOString());
		const unticked = applyCourseUpdate(again, { sectionId: "2.1", done: false }, now);
		assert.deepEqual(unticked.sections["2.1"]!, {});
		assert.deepEqual(empty, { version: 1, sections: {} }, "input never mutated");
	});

	it("remembers each session once", () => {
		let p = applyCourseUpdate(empty, { sectionId: "2.1", chatId: "c1" }, now);
		p = applyCourseUpdate(p, { sectionId: "2.1", chatId: "c1" }, now);
		p = applyCourseUpdate(p, { sectionId: "2.1", chatId: "c2", done: true }, now);
		assert.deepEqual(p.sections["2.1"]!.chatIds, ["c1", "c2"]);
		assert.equal(p.sections["2.1"]!.done, true);
	});
});

describe("course: the view", () => {
	it("groups chapters in book order, counts ticks, and picks the first unticked section", () => {
		const progress = applyCourseUpdate(applyCourseUpdate(empty, { sectionId: "0.1", done: true }, new Date()), { sectionId: "1", done: true }, new Date());
		const view = buildCourseView(sections, progress, []);
		assert.equal(view.available, true);
		assert.equal(view.total, 5);
		assert.equal(view.done, 2);
		assert.equal(view.next?.id, "2");
		assert.deepEqual(view.chapters.map((c) => [c.chapter, c.done, c.total]), [[0, 1, 1], [1, 1, 1], [2, 0, 2], [21, 0, 1]]);
		assert.equal(view.chapters[2]!.sections[1]!.minutes, 10);
		assert.equal(view.chapters[2]!.sections[0]!.minutes, 1, "at least a minute");
	});

	it("has no next section once everything is ticked", () => {
		let p = empty;
		for (const s of sections) p = applyCourseUpdate(p, { sectionId: s.id, done: true }, new Date());
		assert.equal(buildCourseView(sections, p, []).next, null);
	});

	it("attaches saved sessions and title matches, newest first, and drops deleted or practice sessions", () => {
		const progress = applyCourseUpdate(
			applyCourseUpdate(empty, { sectionId: "2.1", chatId: "saved" }, new Date()),
			{ sectionId: "2.1", chatId: "deleted" },
			new Date(),
		);
		const chats = [
			{ id: "saved", title: "Renamed by me", updatedAt: "2026-11-01T00:00:00.000Z", kind: "teach" },
			{ id: "titled", title: "D2L 2.1: Data Manipulation", updatedAt: "2026-11-05T00:00:00.000Z", kind: "teach" },
			{ id: "legacy", title: "Teach me from the book Dive into Deep Learning (d2l.ai), Chapter 1:…", updatedAt: "2026-11-02T00:00:00.000Z" },
			{ id: "practice", title: "D2L 2.1: Data Manipulation", updatedAt: "2026-11-06T00:00:00.000Z", kind: "practice" },
			{ id: "other", title: "Why is the sky blue?", updatedAt: "2026-11-07T00:00:00.000Z", kind: "teach" },
		];
		const view = buildCourseView(sections, progress, chats);
		const s21 = view.chapters[2]!.sections[1]!;
		assert.deepEqual(s21.sessions.map((c) => c.id), ["titled", "saved"]);
		assert.deepEqual(view.chapters[1]!.sections[0]!.sessions.map((c) => c.id), ["legacy"]);
		assert.equal(view.chapters[0]!.sections[0]!.sessions.length, 0);
	});
});

describe("course: storage on a temp data root", () => {
	it("reads the section list from LH_COURSE_FILE, writes progress atomically under the data root, and reports a missing list plainly", async () => {
		const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lh-course-"));
		const list = path.join(dir, "sections.json");
		fs.writeFileSync(list, JSON.stringify(raw));
		process.env.LH_COURSE_FILE = list;
		try {
			const store = await import("../src/store/course.ts");
			assert.equal(store.readCourseSections().sections.length, 5);
			const progress = applyCourseUpdate(empty, { sectionId: "2.1", done: true }, new Date());
			store.writeCourseProgress(progress);
			assert.ok(store.courseProgressFile().endsWith(path.join("course", "d2l-progress.json")));
			assert.deepEqual(store.readCourseProgress(), progress);
			process.env.LH_COURSE_FILE = path.join(dir, "missing.json");
			const missing = store.readCourseSections();
			assert.equal(missing.sections.length, 0);
			assert.match(missing.error ?? "", /No section list at/);
			fs.rmSync(store.courseProgressFile());
		} finally {
			delete process.env.LH_COURSE_FILE;
			fs.rmSync(dir, { recursive: true, force: true });
		}
	});
});

describe("lesson saving: the one-time move out of the code folder", () => {
	const setup = () => {
		const base = fs.mkdtempSync(path.join(os.tmpdir(), "lh-move-"));
		const root = path.join(base, "repo");
		const home = path.join(base, "Learning", "learnharness-data");
		fs.mkdirSync(path.join(root, "data", "chats"), { recursive: true });
		fs.writeFileSync(path.join(root, "data", "chats", "chat_1.json"), "{\"id\":\"chat_1\"}");
		fs.writeFileSync(path.join(root, "auth.json"), "{}", { mode: 0o600 });
		fs.writeFileSync(path.join(root, "chatgpt-credentials.json"), "{}", { mode: 0o600 });
		return { base, root, home };
	};

	it("moves data/ and the key files once, keeping contents and permissions", async () => {
		const { learningDataRoot } = await import("../config.ts");
		const { base, root, home } = setup();
		try {
			assert.equal(learningDataRoot(root, home), path.join(home, "data"));
			assert.equal(fs.readFileSync(path.join(home, "data", "chats", "chat_1.json"), "utf-8"), "{\"id\":\"chat_1\"}");
			assert.equal(fs.existsSync(path.join(root, "data")), false);
			assert.equal(fs.statSync(path.join(home, "auth.json")).mode & 0o777, 0o600);
			assert.ok(fs.existsSync(path.join(home, "chatgpt-credentials.json")));
			// A later start: a new repo-local data/ (say, from tests) is left alone.
			fs.mkdirSync(path.join(root, "data"));
			assert.equal(learningDataRoot(root, home), path.join(home, "data"));
			assert.ok(fs.existsSync(path.join(root, "data")));
		} finally {
			fs.rmSync(base, { recursive: true, force: true });
		}
	});

	it("never overwrites existing key files, and starts fresh when there is nothing to move", async () => {
		const { learningDataRoot } = await import("../config.ts");
		const { base, root, home } = setup();
		try {
			fs.mkdirSync(home, { recursive: true });
			fs.writeFileSync(path.join(home, "auth.json"), "{\"KEEP\":\"me\"}");
			learningDataRoot(root, home);
			assert.equal(fs.readFileSync(path.join(home, "auth.json"), "utf-8"), "{\"KEEP\":\"me\"}");
			assert.ok(fs.existsSync(path.join(root, "auth.json")), "the old one stays where it was");
			const fresh = path.join(base, "fresh-home");
			assert.equal(learningDataRoot(path.join(base, "no-repo"), fresh), path.join(fresh, "data"));
		} finally {
			fs.rmSync(base, { recursive: true, force: true });
		}
	});

	it("keeps using the old folder when the move fails", async () => {
		const { learningDataRoot } = await import("../config.ts");
		const { base, root } = setup();
		try {
			// A file where the destination folder should be makes mkdir fail.
			const blocked = path.join(base, "blocked");
			fs.writeFileSync(blocked, "");
			const originalError = console.error;
			console.error = () => {};
			try {
				assert.equal(learningDataRoot(root, path.join(blocked, "learnharness-data")), path.join(root, "data"));
			} finally {
				console.error = originalError;
			}
			assert.ok(fs.existsSync(path.join(root, "data", "chats", "chat_1.json")));
		} finally {
			fs.rmSync(base, { recursive: true, force: true });
		}
	});
});
