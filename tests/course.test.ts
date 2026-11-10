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
	applyReviewVerdict,
	EMPTY_COURSE_PROGRESS,
	buildCourseView,
	courseLessonPrompt,
	coursePracticePrompt,
	coursePracticeTitle,
	courseReviewPrompt,
	courseReviewTitle,
	courseSessionTitle,
	d2lCourse,
	lessonPrompt,
	lessonTitle,
	parseCourseDefinition,
	parseCourseProgress,
	parseCourseSections,
	sectionIdFromTitle,
	sectionLabel,
	type CourseDefinition,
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

describe("course: review results", () => {
	it("starting a review records a result beside its date", () => {
		const p0 = applyCourseUpdate(EMPTY_COURSE_PROGRESS, { sectionId: "1.1", done: true }, new Date("2026-11-01T10:00:00"));
		const p1 = applyCourseUpdate(p0, { sectionId: "1.1", reviewChatId: "c1", reviewSure: 3 }, new Date("2026-11-02T10:00:00"));
		assert.deepEqual(p1.sections["1.1"]!.reviewResults, [{ sure: 3 }]);
	});
	it("a review started before its due day is marked early", () => {
		const p0 = applyCourseUpdate(EMPTY_COURSE_PROGRESS, { sectionId: "1.1", done: true }, new Date("2026-11-01T10:00:00"));
		const p1 = applyCourseUpdate(p0, { sectionId: "1.1", reviewChatId: "c1" }, new Date("2026-11-01T12:00:00"));
		assert.deepEqual(p1.sections["1.1"]!.reviewResults, [{ early: true }]);
	});
	it("old reviews are padded with null when a new one is added", () => {
		const old = parseCourseProgress({ sections: { "1.1": { done: true, doneAt: "2026-10-01T10:00:00", reviews: ["2026-10-02T10:00:00"], reviewChatIds: ["c0"] } } });
		const p1 = applyCourseUpdate(old, { sectionId: "1.1", reviewChatId: "c1" }, new Date("2026-11-02T10:00:00"));
		assert.deepEqual(p1.sections["1.1"]!.reviewResults, [null, {}]);
	});
	it("a verdict lands on the review that ran in that session, once", () => {
		let p = applyCourseUpdate(EMPTY_COURSE_PROGRESS, { sectionId: "1.1", done: true }, new Date("2026-11-01T10:00:00"));
		p = applyCourseUpdate(p, { sectionId: "1.1", reviewChatId: "c1", reviewSure: 2 }, new Date("2026-11-02T10:00:00"));
		p = applyReviewVerdict(p, "1.1", "c1", "got", "Recalled all three ideas.");
		assert.deepEqual(p.sections["1.1"]!.reviewResults, [{ sure: 2, verdict: "got", note: "Recalled all three ideas." }]);
		assert.equal(applyReviewVerdict(p, "1.1", "c1", "lost", "x"), p); // already judged: unchanged
		assert.equal(applyReviewVerdict(p, "1.1", "nope", "got", "x"), p);
	});
	it("unticking wipes results with the reviews", () => {
		let p = applyCourseUpdate(EMPTY_COURSE_PROGRESS, { sectionId: "1.1", done: true }, new Date("2026-11-01T10:00:00"));
		p = applyCourseUpdate(p, { sectionId: "1.1", reviewChatId: "c1" }, new Date("2026-11-02T10:00:00"));
		p = applyCourseUpdate(p, { sectionId: "1.1", done: false }, new Date("2026-11-03T10:00:00"));
		assert.equal(p.sections["1.1"]!.reviewResults, undefined);
	});
	it("reads results leniently and never marks an undated section early", () => {
		const p = parseCourseProgress({ sections: { "1.1": { done: true, reviews: ["a"], reviewResults: [{ sure: 9, verdict: "nope", note: "x".repeat(300), early: true }, 5] } } });
		assert.deepEqual(p.sections["1.1"]!.reviewResults, [{ note: "x".repeat(200), early: true }, null]);
		const q = applyCourseUpdate(parseCourseProgress({ sections: { "1.1": { done: true } } }), { sectionId: "1.1", reviewChatId: "c1" }, new Date("2026-11-02T10:00:00"));
		assert.deepEqual(q.sections["1.1"]!.reviewResults, [{}]);
	});
	it("the view carries results, dates and where the section came from", () => {
		const p = applyCourseUpdate(
			applyCourseUpdate(EMPTY_COURSE_PROGRESS, { sectionId: "2.1", done: true }, new Date("2026-11-01T10:00:00")),
			{ sectionId: "2.1", reviewChatId: "c1", reviewSure: 1 },
			new Date("2026-11-02T10:00:00"),
		);
		const imported = parseCourseProgress({ sections: { "21.1": { done: true } } });
		const view = buildCourseView(d2lCourse(sections), { version: 1, sections: { ...p.sections, ...imported.sections } }, [], "2026-11-03");
		const all = view.chapters.flatMap((c) => c.sections);
		const a = all.find((s) => s.id === "2.1")!;
		assert.deepEqual(a.reviewResults, [{ sure: 1 }]);
		assert.deepEqual(a.reviewDates, ["2026-11-02"]);
		assert.equal(a.worked, false);
		assert.equal(a.imported, false);
		assert.equal(all.find((s) => s.id === "21.1")!.imported, true);
	});
});

describe("course: the view", () => {
	it("groups chapters in book order, counts ticks, and picks the first unticked section", () => {
		const progress = applyCourseUpdate(applyCourseUpdate(empty, { sectionId: "0.1", done: true }, new Date()), { sectionId: "1", done: true }, new Date());
		const view = buildCourseView(d2lCourse(sections), progress, []);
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
		assert.equal(buildCourseView(d2lCourse(sections), p, []).next, null);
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
		const view = buildCourseView(d2lCourse(sections), progress, chats);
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

describe("the rename to Renfy: ~/Learning/learnharness-data becomes ~/Learning/renfy-data", () => {
	const setup = () => {
		const base = fs.mkdtempSync(path.join(os.tmpdir(), "lh-rename-"));
		const old = path.join(base, "Learning", "learnharness-data");
		const home = path.join(base, "Learning", "renfy-data");
		fs.mkdirSync(path.join(old, "data", "chats"), { recursive: true });
		fs.writeFileSync(path.join(old, "data", "chats", "chat_1.json"), "{\"id\":\"chat_1\"}");
		fs.writeFileSync(path.join(old, "auth.json"), "{}", { mode: 0o600 });
		return { base, old, home };
	};

	it("renames the old folder once, keeping every file and its permissions", async () => {
		const { renfyLearningHome } = await import("../config.ts");
		const { base, old, home } = setup();
		const originalLog = console.log;
		console.log = () => {};
		try {
			assert.equal(renfyLearningHome(home, old), home);
			assert.equal(fs.existsSync(old), false);
			assert.equal(fs.readFileSync(path.join(home, "data", "chats", "chat_1.json"), "utf-8"), "{\"id\":\"chat_1\"}");
			assert.equal(fs.statSync(path.join(home, "auth.json")).mode & 0o777, 0o600);
			// A later start: nothing left to move.
			assert.equal(renfyLearningHome(home, old), home);
		} finally {
			console.log = originalLog;
			fs.rmSync(base, { recursive: true, force: true });
		}
	});

	it("never touches an existing renfy-data, and starts fresh when there is no old folder", async () => {
		const { renfyLearningHome } = await import("../config.ts");
		const { base, old, home } = setup();
		try {
			fs.mkdirSync(home, { recursive: true });
			assert.equal(renfyLearningHome(home, old), home);
			assert.ok(fs.existsSync(path.join(old, "data", "chats", "chat_1.json")), "the old folder stays where it was");
			const fresh = path.join(base, "fresh", "renfy-data");
			assert.equal(renfyLearningHome(fresh, path.join(base, "fresh", "learnharness-data")), fresh);
			assert.equal(fs.existsSync(fresh), false, "nothing is created");
		} finally {
			fs.rmSync(base, { recursive: true, force: true });
		}
	});

	it("keeps using the old folder when the rename fails", async () => {
		const { renfyLearningHome } = await import("../config.ts");
		const { base, old } = setup();
		const originalError = console.error;
		console.error = () => {};
		try {
			// A file where the new folder's parent should be makes the rename fail.
			const blocked = path.join(base, "blocked");
			fs.writeFileSync(blocked, "");
			assert.equal(renfyLearningHome(path.join(blocked, "renfy-data"), old), old);
			assert.ok(fs.existsSync(path.join(old, "data", "chats", "chat_1.json")));
		} finally {
			console.error = originalError;
			fs.rmSync(base, { recursive: true, force: true });
		}
	});
});

describe("lesson saving: the one-time move out of the code folder", () => {
	const setup = () => {
		const base = fs.mkdtempSync(path.join(os.tmpdir(), "lh-move-"));
		const root = path.join(base, "repo");
		const home = path.join(base, "Learning", "renfy-data");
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
				assert.equal(learningDataRoot(root, path.join(blocked, "renfy-data")), path.join(root, "data"));
			} finally {
				console.error = originalError;
			}
			assert.ok(fs.existsSync(path.join(root, "data", "chats", "chat_1.json")));
		} finally {
			fs.rmSync(base, { recursive: true, force: true });
		}
	});
});

// ── Courses for any subject (Renfy platform, Task 1) ─────────────────────────

const designedRaw = {
	id: "c_la1",
	code: "LA",
	title: "Linear Algebra for Machine Learning",
	origin: "designed",
	createdAt: "2026-11-09T00:00:00.000Z",
	summary: "From vectors to the singular value decomposition.",
	background: "I know Python and school algebra",
	hoursPerWeek: 4,
	materials: [
		{ id: "m1", title: "Mathematics for Machine Learning", author: "Deisenroth, Faisal and Ong", url: "https://mml-book.github.io/", kind: "book", free: true, why: "Free, and written for machine learning." },
	],
	sections: [
		{ id: "1.1", chapter: 1, chapterTitle: "Vectors and matrices", title: "Vectors", isIntro: false, url: "https://mml-book.github.io/", words: 0, minutes: 40, objectives: ["Add and scale vectors", "Explain what a basis is"], where: "Chapter 2, sections 2.1 to 2.4", materialId: "m1", practice: "Write a vector as a combination of basis vectors" },
		{ id: "1.2", chapter: 1, chapterTitle: "Vectors and matrices", title: "Matrices", isIntro: false, url: "https://mml-book.github.io/", words: 0, minutes: 45, objectives: ["Multiply matrices"], where: "Chapter 2, section 2.2", materialId: "m1" },
		{ id: "2.1", chapter: 2, chapterTitle: "Decompositions", title: "Eigenvalues", isIntro: false, url: "https://mml-book.github.io/", words: 0, minutes: 50, objectives: ["Find eigenvalues of a 2x2 matrix"], where: "Chapter 4, section 4.2", materialId: "m1" },
	],
};
const designed: CourseDefinition = parseCourseDefinition(designedRaw);
const L = (i: number): CourseSection => designed.sections[i]!;

describe("course: any subject", () => {
	it("names sessions after the course code", () => {
		assert.equal(courseSessionTitle(designed, L(0)), "LA 1.1: Vectors");
		assert.equal(courseReviewTitle(designed, L(0)), "Review of LA 1.1: Vectors");
		assert.equal(coursePracticeTitle(designed, L(0)), "Practice: LA 1.1: Vectors");
		assert.equal(courseSessionTitle(d2lCourse(sections), S(3)), "D2L 2.1: Data Manipulation");
	});

	it("matches session titles only for its own course code", () => {
		assert.equal(sectionIdFromTitle("LA 1.1: Vectors", "LA"), "1.1");
		assert.equal(sectionIdFromTitle("D2L 2.1: Data Manipulation", "LA"), null);
		assert.equal(sectionIdFromTitle("Teach me from the book Dive into Deep Learning (d2l.ai), Section 2.1: Data", "LA"), null);
		assert.equal(sectionIdFromTitle("D2L2 2.1: Data Manipulation", "D2L"), null);
		assert.equal(sectionIdFromTitle("D2L2 2.1: Data Manipulation", "D2L2"), "2.1");
	});

	it("tells the tutor to read a web lesson with web_fetch and cover its goals", () => {
		const prompt = courseLessonPrompt(designed, L(0));
		assert.match(prompt, /https:\/\/mml-book\.github\.io\//);
		assert.match(prompt, /web_fetch/);
		assert.match(prompt, /Add and scale vectors/);
		assert.match(prompt, /Explain what a basis is/);
		assert.match(prompt, /Chapter 2, sections 2\.1 to 2\.4/);
		assert.match(prompt, /Linear Algebra for Machine Learning/);
		assert.match(prompt, /about 40 minutes/);
		assert.match(prompt, /I know Python and school algebra/);
	});

	it("keeps the D2L wording for the book on this Mac", () => {
		assert.equal(courseLessonPrompt(d2lCourse(sections), S(3)), lessonPrompt(S(3)));
		assert.match(courseReviewPrompt(d2lCourse(sections), S(3)), /^Give me a short review of Section 2\.1: Data Manipulation from the book Dive into Deep Learning \(d2l\.ai\)\. Material: \/b\/02\.01-data-manipulation\.md/);
	});

	it("reads a web section's review material with web_fetch", () => {
		const prompt = courseReviewPrompt(designed, L(1));
		assert.match(prompt, /^Give me a short review of Section 1\.2: Matrices from my learning track "Linear Algebra for Machine Learning"/);
		assert.match(prompt, /web_fetch/);
	});

	it("asks for a practice workout on a section", () => {
		const prompt = coursePracticePrompt(designed, L(0));
		assert.match(prompt, /three problems/);
		assert.match(prompt, /Write a vector as a combination of basis vectors/);
		assert.match(prompt, /https:\/\/mml-book\.github\.io\//);
	});

	it("refuses a course file with a bad id, a repeated section, a missing material or a non-web link", () => {
		assert.throws(() => parseCourseDefinition({ ...designedRaw, id: "../x" }), /course id/);
		assert.throws(() => parseCourseDefinition({ ...designedRaw, sections: [designedRaw.sections[0], designedRaw.sections[0]] }), /appears twice/);
		assert.throws(() => parseCourseDefinition({ ...designedRaw, sections: [{ ...designedRaw.sections[0], materialId: "m9" }] }), /m9/);
		assert.throws(() => parseCourseDefinition({ ...designedRaw, materials: [{ ...designedRaw.materials[0], url: "ftp://example.com/book" }] }), /web link/);
	});

	it("records a practice session and the day it ran", () => {
		const now = new Date("2026-11-09T10:00:00.000Z");
		const p = applyCourseUpdate(empty, { sectionId: "1.1", practiceChatId: "p1" }, now);
		assert.deepEqual(p.sections["1.1"]!.practiceChatIds, ["p1"]);
		assert.deepEqual(p.sections["1.1"]!.practices, ["2026-11-09T10:00:00.000Z"]);
		const again = applyCourseUpdate(p, { sectionId: "1.1", practiceChatId: "p1" }, now);
		assert.deepEqual(again.sections["1.1"]!.practiceChatIds, ["p1"], "the same session is not counted twice");
	});

	it("builds the view of a designed course with its minutes, materials and practice sessions", () => {
		const chats = [
			{ id: "t", title: "LA 1.2: Matrices", updatedAt: "2026-11-08T00:00:00.000Z", kind: "teach" },
			{ id: "p", title: "Practice: LA 1.1: Vectors", updatedAt: "2026-11-09T00:00:00.000Z", kind: "practice" },
			{ id: "d2l", title: "D2L 2.1: Data Manipulation", updatedAt: "2026-11-09T00:00:00.000Z", kind: "teach" },
		];
		const view = buildCourseView(designed, empty, chats, "2026-11-09");
		assert.equal(view.id, "c_la1");
		assert.equal(view.code, "LA");
		assert.equal(view.origin, "designed");
		assert.equal(view.materials.length, 1);
		assert.equal(view.total, 3);
		assert.equal(view.minutesLeft, 135);
		assert.equal(view.next?.id, "1.1");
		assert.deepEqual(view.chapters[0]!.sections[1]!.sessions.map((c) => c.id), ["t"]);
		assert.deepEqual(view.chapters[0]!.sections[0]!.practiceSessions.map((c) => c.id), ["p"]);
		assert.equal(view.chapters.flatMap((c) => c.sections).some((s) => s.sessions.some((c) => c.id === "d2l")), false);
	});
});

// ── Learning centre groundwork: problems, imported tracks, takeaways ─────────

const practiceRaw = {
	id: "dsa-a2z",
	code: "DSA",
	title: "Striver A2Z DSA",
	origin: "imported",
	materials: [],
	sections: [
		{ id: "1.1", chapter: 1, chapterTitle: "Arrays", title: "Two Sum", isIntro: false, url: "https://leetcode.com/problems/two-sum/", words: 0, minutes: 20, kind: "problem", difficulty: "easy" },
		{ id: "1.2", chapter: 1, chapterTitle: "Arrays", title: "3Sum", isIntro: false, url: "https://leetcode.com/problems/3sum/", words: 0, minutes: 30, kind: "problem", difficulty: "medium" },
		{ id: "1.3", chapter: 1, chapterTitle: "Arrays", title: "Read: hashing basics", isIntro: false, url: "https://example.com/hashing", words: 0, minutes: 15, kind: "lesson", difficulty: "brutal" },
	],
};

describe("course: practice tracks and takeaways", () => {
	it("reads problem sections, their difficulty and an imported origin", () => {
		const track = parseCourseDefinition(practiceRaw);
		assert.equal(track.origin, "imported");
		assert.equal(track.sections[0]!.kind, "problem");
		assert.equal(track.sections[0]!.difficulty, "easy");
		assert.equal(track.sections[2]!.kind, undefined, "lesson is the default and is not stored");
		assert.equal(track.sections[2]!.difficulty, undefined, "an unknown difficulty is dropped");
	});

	it("labels a problem as a problem", () => {
		const track = parseCourseDefinition(practiceRaw);
		assert.equal(sectionLabel(track.sections[0]!), "Problem 1.1: Two Sum");
		assert.equal(sectionLabel(track.sections[2]!), "Section 1.3: Read: hashing basics");
	});

	it("coaches a problem instead of teaching it, and asks it again in a review", () => {
		const track = parseCourseDefinition(practiceRaw);
		const coach = courseLessonPrompt(track, track.sections[0]!);
		assert.match(coach, /Coach me through Problem 1\.1: Two Sum/);
		assert.match(coach, /https:\/\/leetcode\.com\/problems\/two-sum\//);
		assert.match(coach, /web_fetch/);
		assert.match(coach, /one hint at a time/);
		assert.match(coach, /Don't show me a full solution unless I ask/);
		const again = courseReviewPrompt(track, track.sections[0]!);
		assert.match(again, /^Give me Problem 1\.1: Two Sum \(easy\) again/);
		const variations = coursePracticePrompt(track, track.sections[0]!);
		assert.match(variations, /variations of Problem 1\.1: Two Sum/);
	});

	it("saves a takeaway with its time, shows it in the view, and clears it with an empty one", () => {
		const now = new Date("2026-11-09T10:00:00.000Z");
		let p = applyCourseUpdate(empty, { sectionId: "1.1", done: true }, now);
		p = applyCourseUpdate(p, { sectionId: "1.1", takeaway: "  Hash maps turn the pair search into one pass.  " }, now);
		assert.equal(p.sections["1.1"]!.takeaway, "Hash maps turn the pair search into one pass.");
		assert.equal(p.sections["1.1"]!.takeawayAt, "2026-11-09T10:00:00.000Z");
		assert.equal(parseCourseProgress(JSON.parse(JSON.stringify(p))).sections["1.1"]!.takeaway, "Hash maps turn the pair search into one pass.");
		const view = buildCourseView(parseCourseDefinition(practiceRaw), p, [], "2026-11-09");
		assert.equal(view.chapters[0]!.sections[0]!.takeaway, "Hash maps turn the pair search into one pass.");
		p = applyCourseUpdate(p, { sectionId: "1.1", takeaway: "" }, now);
		assert.equal(p.sections["1.1"]!.takeaway, undefined);
		assert.equal(p.sections["1.1"]!.takeawayAt, undefined);
		assert.equal(applyCourseUpdate(empty, { sectionId: "1.2", takeaway: "x".repeat(900) }, now).sections["1.2"]!.takeaway!.length, 500);
	});

	it("brings a takeaway back in the section's review", () => {
		const track = parseCourseDefinition(designedRaw);
		const prompt = courseReviewPrompt(track, { ...track.sections[0]!, takeaway: "A basis is a minimal spanning set." } as CourseSection & { takeaway: string });
		assert.match(prompt, /When I finished this I wrote: "A basis is a minimal spanning set\."/);
	});
});

// ── Ready-made tracks: book wording only for books ───────────────────────────

describe("course: ready-made track wording", () => {
	const mat = (kind: string, extra: Record<string, unknown> = {}) => ({ id: "m", title: "Source Title", author: "An Author", url: "https://src.example.org/start", kind, free: true, why: "Because.", ...extra });
	const lib = (material: ReturnType<typeof mat>, section: Record<string, unknown>) =>
		parseCourseDefinition({
			id: "x", code: "X", title: "Subject with Source", origin: "library", url: "https://src.example.org/",
			materials: [material],
			sections: [{ id: "1.1", chapter: 1, chapterTitle: "Unit One", title: "The Idea", isIntro: false, url: "https://src.example.org/idea", words: 500, materialId: "m", ...section }],
		});

	it("pins the D2L messages, the library copy and the local-file one", () => {
		const local = lessonPrompt(S(3));
		assert.equal(
			local,
			"Teach me from the book Dive into Deep Learning (d2l.ai), Section 2.1: Data Manipulation. Lesson material: /b/02.01-data-manipulation.md - read it first and follow its order, notation and its PyTorch code. Show the book's figures from that file when they help.",
		);
		const d2l = lib(mat("book", { title: "Dive into Deep Learning", url: "https://d2l.ai" }), { framework: "PyTorch", url: "https://d2l.ai/chapter_preliminaries/ndarray.html" });
		const d2lLib = { ...d2l, title: "Dive into Deep Learning", url: "https://d2l.ai" };
		assert.equal(
			courseLessonPrompt(d2lLib, d2lLib.sections[0]!),
			"Teach me from the book Dive into Deep Learning (d2l.ai), Section 1.1: The Idea. Lesson material: https://d2l.ai/chapter_preliminaries/ndarray.html - read it first with web_fetch and follow its order, notation and its PyTorch code. Show the book's figures when they help.",
		);
	});

	it("names a book by its material, with its code language when the section has one", () => {
		const c = lib(mat("book", { title: "Eloquent JavaScript, 4th edition", url: "https://eloquentjavascript.net/" }), { framework: "JavaScript" });
		assert.equal(
			courseLessonPrompt(c, c.sections[0]!),
			"Teach me from the book Eloquent JavaScript, 4th edition (eloquentjavascript.net), Section 1.1: The Idea. Lesson material: https://src.example.org/idea - read it first with web_fetch and follow its order, notation and its JavaScript code. Show the book's figures when they help.",
		);
	});

	it("leaves out example code when a book section has no framework", () => {
		const c = lib(mat("book", { title: "Pro Git", url: "https://git-scm.com/book/en/v2" }), {});
		const p = courseLessonPrompt(c, c.sections[0]!);
		assert.match(p, /^Teach me from the book Pro Git \(git-scm\.com\), Section 1\.1: The Idea\./);
		assert.match(p, /follow its order and notation\./);
		assert.doesNotMatch(p, /code/);
	});

	it("uses the learning-track wording for docs and exercises", () => {
		for (const kind of ["docs", "exercises", "course"]) {
			const c = lib(mat(kind), {});
			assert.equal(
				courseLessonPrompt(c, c.sections[0]!),
				`Teach me Section 1.1: The Idea, from my learning track "Subject with Source" (unit: Unit One). Material: Source Title by An Author (https://src.example.org/idea) - read it first with web_fetch, follow it, and explain it in your own words with short quotes where they help.`,
			);
		}
	});

	it("leaves the lesson-length sentence out of ready-made tracks only", () => {
		const c = lib(mat("docs"), { minutes: 1 });
		assert.doesNotMatch(courseLessonPrompt(c, c.sections[0]!), /Plan the lesson/);
		const d = parseCourseDefinition({ ...JSON.parse(JSON.stringify(c)), origin: "designed" });
		assert.match(courseLessonPrompt(d, d.sections[0]!), /Plan the lesson for about 1 minutes\./);
	});

	it("says honestly that a video cannot be watched", () => {
		const c = lib(mat("video", { title: "Essence of linear algebra", author: "Grant Sanderson (3Blue1Brown)" }), { words: 0, minutes: 5, where: "Video, 5:09" });
		assert.equal(
			courseLessonPrompt(c, c.sections[0]!),
			'Teach me Section 1.1: The Idea, from my learning track "Subject with Source" (unit: Unit One). Material: Essence of linear algebra by Grant Sanderson (3Blue1Brown), Video, 5:09 (https://src.example.org/idea). It is a video, which you cannot watch: read the page with web_fetch for any written version, teach the ideas it covers in the same order in your own words, and tell me when to watch the video myself.',
		);
	});

	it("coaches a problem from the track, not from a book", () => {
		const c = lib(mat("exercises", { title: "LeetCode problem set" }), { kind: "problem", difficulty: "easy", title: "Contains Duplicate", words: 0, minutes: 15 });
		assert.match(courseLessonPrompt(c, c.sections[0]!), /^Coach me through Problem 1\.1: Contains Duplicate \(easy\) from my learning track "Subject with Source"\./);
	});

	it("words reviews and practice for a non-book track as a track", () => {
		const c = lib(mat("docs"), {});
		const review = courseReviewPrompt(c, c.sections[0]!);
		const practice = coursePracticePrompt(c, c.sections[0]!);
		for (const p of [review, practice]) {
			assert.match(p, /from my learning track "Subject with Source"/);
			assert.doesNotMatch(p, /the book/);
		}
		const p2 = lib(mat("exercises"), { kind: "problem", difficulty: "hard", title: "Hard One", words: 0, minutes: 40 });
		assert.match(courseReviewPrompt(p2, p2.sections[0]!), /from my learning track "Subject with Source"/);
		assert.match(coursePracticePrompt(p2, p2.sections[0]!), /from my learning track "Subject with Source"/);
	});
});
