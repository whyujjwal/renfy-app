/**
 * LAMPLIGHT study habits (redesign, learning fork): local days, streaks,
 * the activity calendar, spaced reviews, the course's review bookkeeping,
 * and the Today page model. Pure — no files, no clock (times are passed in).
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
	REVIEW_INTERVAL_DAYS,
	addDays,
	lastSevenDays,
	localDay,
	relativeDay,
	reviewState,
	REVIEW_STEPS,
	streakSummary,
} from "../src/core/study.ts";
import { applyCourseUpdate, buildCourseView, d2lCourse, parseCourseProgress, parseCourseSections, reviewPrompt, reviewTitle } from "../src/core/course.ts";
import { buildTodayView, sessionNeeds, type TodaySession } from "../src/core/today.ts";
import { themeClassFor } from "../src/core/settings.ts";

describe("study: days", () => {
	it("formats local days and walks across month and year ends", () => {
		assert.equal(localDay(new Date(2026, 10, 9, 23, 59)), "2026-11-09");
		assert.equal(addDays("2026-11-30", 1), "2026-12-01");
		assert.equal(addDays("2027-01-01", -1), "2026-12-31");
		assert.equal(addDays("2026-03-01", -1), "2026-02-28");
	});

	it("says relative days plainly", () => {
		assert.equal(relativeDay("2026-11-09", "2026-11-09"), "today");
		assert.equal(relativeDay("2026-11-08", "2026-11-09"), "yesterday");
		assert.equal(relativeDay("2026-11-10", "2026-11-09"), "tomorrow");
		assert.equal(relativeDay("2026-11-06", "2026-11-09"), "3 days ago");
		assert.equal(relativeDay("2026-11-12", "2026-11-09"), "in 3 days");
		assert.match(relativeDay("2026-09-01", "2026-11-09"), /Sept|Sep/);
	});

});

describe("study: streaks", () => {
	it("counts a run ending today, or one still alive from yesterday", () => {
		const days = ["2026-11-05", "2026-11-06", "2026-11-07", "2026-11-08"];
		assert.deepEqual(streakSummary(days, "2026-11-08"), { current: 4, longest: 4, studiedToday: true, lastSevenDays: 4 });
		assert.equal(streakSummary(days, "2026-11-09").current, 4, "yesterday keeps it alive");
		assert.equal(streakSummary(days, "2026-11-10").current, 0, "a missed day ends it");
	});

	it("finds the longest run anywhere, and handles nothing at all", () => {
		const days = ["2026-10-01", "2026-10-02", "2026-10-03", "2026-10-10", "2026-11-09"];
		const s = streakSummary(days, "2026-11-09");
		assert.equal(s.longest, 3);
		assert.equal(s.current, 1);
		assert.deepEqual(streakSummary([], "2026-11-09"), { current: 0, longest: 0, studiedToday: false, lastSevenDays: 0 });
	});
});

describe("study: the last seven days", () => {
	it("runs oldest to newest, ends today, and marks study days", () => {
		const week = lastSevenDays(new Set(["2026-11-09", "2026-11-07", "2026-10-01"]), "2026-11-09"); // a Monday
		assert.equal(week.length, 7);
		assert.equal(week[0]!.day, "2026-11-03");
		assert.equal(week[0]!.letter, "T");
		assert.deepEqual(week.at(-1), { day: "2026-11-09", letter: "M", studied: true, isToday: true });
		assert.equal(week[4]!.studied, true, "Saturday the 7th");
		assert.equal(week.filter((d) => d.studied).length, 2, "older days are outside the week");
	});
});

describe("study: spaced reviews", () => {
	it("schedules 1, 3, 7… days apart, from the tick and then from each review", () => {
		assert.equal(reviewState(undefined, [], [], "2026-11-09"), null);
		const fresh = reviewState("2026-11-08T10:00:00", [], [], "2026-11-09")!;
		assert.deepEqual(fresh, { dueOn: "2026-11-09", due: true, step: 0, completed: 0, total: REVIEW_INTERVAL_DAYS.length });
		const once = reviewState("2026-11-08T10:00:00", ["2026-11-09T10:00:00"], [null], "2026-11-10")!;
		assert.equal(once.dueOn, "2026-11-12");
		assert.equal(once.due, false);
		const all = reviewState("2026-01-01T10:00:00", REVIEW_INTERVAL_DAYS.map(() => "2026-02-01T10:00:00"), REVIEW_INTERVAL_DAYS.map(() => null), "2026-11-09")!;
		assert.deepEqual(all, { dueOn: null, due: false, step: REVIEW_STEPS, completed: REVIEW_STEPS, total: REVIEW_INTERVAL_DAYS.length });
	});
	it("an old review with no result counts as one step", () => {
		const s = reviewState("2026-11-01T10:00:00", ["2026-11-02T10:00:00"], [], "2026-11-03")!;
		assert.equal(s.step, 1);
		assert.equal(s.dueOn, "2026-11-05"); // 3 days after the review
	});
	it("got it moves on, shaky repeats, lost steps back and is due tomorrow", () => {
		const d = ["2026-11-02T10:00:00", "2026-11-05T10:00:00", "2026-11-12T10:00:00"];
		assert.equal(reviewState("2026-11-01T10:00:00", d.slice(0, 1), [{ verdict: "got" }], "2026-11-03")!.dueOn, "2026-11-05");
		assert.equal(reviewState("2026-11-01T10:00:00", d.slice(0, 2), [{ verdict: "got" }, { verdict: "shaky" }], "2026-11-06")!.dueOn, "2026-11-08"); // step 1 again: +3
		const lost = reviewState("2026-11-01T10:00:00", d, [{ verdict: "got" }, { verdict: "got" }, { verdict: "lost" }], "2026-11-12")!;
		assert.equal(lost.step, 1);
		assert.equal(lost.dueOn, "2026-11-13");
	});
	it("an unfinished review is ungraded: same step, due a gap after it", () => {
		const s = reviewState("2026-11-01T10:00:00", ["2026-11-02T10:00:00"], [{}], "2026-11-02")!;
		assert.equal(s.step, 0);
		assert.equal(s.due, false);
		assert.equal(s.dueOn, "2026-11-03");
	});
	it("an early review changes nothing", () => {
		const s = reviewState("2026-11-01T10:00:00", ["2026-11-01T12:00:00"], [{ verdict: "got", early: true }], "2026-11-02")!;
		assert.equal(s.step, 0);
		assert.equal(s.dueOn, "2026-11-02");
	});
	it("six steps rest; a lost at six comes back", () => {
		const six = Array.from({ length: 6 }, () => "2026-01-01T10:00:00");
		assert.equal(reviewState("2025-12-01T10:00:00", six, [], "2026-11-09")!.dueOn, null);
		const s = reviewState("2025-12-01T10:00:00", [...six, "2026-11-08T10:00:00"], [null, null, null, null, null, null, { verdict: "lost" }], "2026-11-09")!;
		assert.equal(s.step, 5);
		assert.equal(s.due, true);
	});
});

const raw = [
	{ id: "0.1", chapter: 0, chapterTitle: "Front matter", title: "Preface", isIntro: false, framework: "PyTorch", file: "/b/pre.md", url: "u", words: 400 },
	{ id: "2.1", chapter: 2, chapterTitle: "Preliminaries", title: "Data Manipulation", isIntro: false, framework: "PyTorch", file: "/b/21.md", url: "u", words: 2000 },
	{ id: "2.2", chapter: 2, chapterTitle: "Preliminaries", title: "Data Preprocessing", isIntro: false, framework: "PyTorch", file: "/b/22.md", url: "u", words: 1000 },
];
const sections = parseCourseSections(raw);

describe("course: spaced-review bookkeeping", () => {
	it("records a review only on a ticked section, once per session, and clears the schedule on untick", () => {
		const now = new Date("2026-11-09T09:00:00");
		let p = applyCourseUpdate({ version: 1, sections: {} }, { sectionId: "2.1", reviewChatId: "r0" }, now);
		assert.equal(p.sections["2.1"]!.reviews, undefined, "not done yet: nothing to review");
		p = applyCourseUpdate(p, { sectionId: "2.1", done: true }, new Date("2026-11-07T09:00:00"));
		p = applyCourseUpdate(p, { sectionId: "2.1", reviewChatId: "r1" }, now);
		p = applyCourseUpdate(p, { sectionId: "2.1", reviewChatId: "r1" }, now);
		assert.deepEqual(p.sections["2.1"]!.reviewChatIds, ["r1"]);
		assert.equal(p.sections["2.1"]!.reviews!.length, 1);
		assert.deepEqual(parseCourseProgress(JSON.parse(JSON.stringify(p))), p, "round-trips through the file");
		p = applyCourseUpdate(p, { sectionId: "2.1", done: false }, now);
		assert.deepEqual(p.sections["2.1"], {});
	});

	it("lists due reviews most overdue first, and adds up the reading left", () => {
		let p = applyCourseUpdate({ version: 1, sections: {} }, { sectionId: "0.1", done: true }, new Date("2026-11-07T09:00:00"));
		p = applyCourseUpdate(p, { sectionId: "2.1", done: true }, new Date("2026-11-03T09:00:00"));
		const view = buildCourseView(d2lCourse(sections), p, [], "2026-11-09");
		assert.deepEqual(view.dueReviews.map((s) => s.id), ["2.1", "0.1"]);
		assert.equal(view.minutesLeft, 5);
		assert.equal(view.next?.id, "2.2");
		assert.equal(view.chapters[1]!.sections[1]!.review, null, "unticked sections have no review");
	});

	it("names and words a review session", () => {
		assert.equal(reviewTitle(sections[1]!), "Review of D2L 2.1: Data Manipulation");
		assert.match(reviewPrompt(sections[1]!), /^Give me a short review of Section 2\.1: Data Manipulation from the book Dive into Deep Learning \(d2l\.ai\)\. Material: \/b\/21\.md/);
		assert.match(reviewPrompt(sections[0]!), /review of the Preface section/);
	});
});

describe("today: the page model", () => {
	const session = (id: string, updatedAt: string, extra: Partial<TodaySession> = {}): TodaySession => ({
		id,
		title: id,
		updatedAt,
		kind: "teach",
		messageCount: 4,
		pendingQuestion: false,
		pendingProblem: false,
		...extra,
	});

	it("continues the latest session with a conversation, ties sessions to their book section, then lists the rest", () => {
		const progress = applyCourseUpdate({ version: 1, sections: {} }, { sectionId: "2.1", chatId: "latest" }, new Date());
		const course = buildCourseView(d2lCourse(sections), progress, [
			{ id: "latest", title: "Renamed lesson", updatedAt: "2026-11-08T10:00:00.000Z", kind: "teach" },
		], "2026-11-09");
		const view = buildTodayView({
			now: new Date(2026, 10, 9, 20, 30),
			sessions: [
				session("old", "2026-11-01T10:00:00.000Z"),
				session("empty", "2026-11-09T10:00:00.000Z", { messageCount: 0 }),
				session("latest", "2026-11-08T10:00:00.000Z", { pendingQuestion: true }),
				session("drill", "2026-11-05T10:00:00.000Z", { kind: "practice" }),
			],
			activity: new Map([["2026-11-08", 3], ["2026-11-09", 1]]),
			courses: [course],
			study: { workoutMinutes: 30, reviews: true, focusCourseId: null },
		});
		assert.equal(view.today, "2026-11-09");
		assert.equal(view.continueSession?.id, "latest");
		assert.equal(view.continueSession?.section?.id, "2.1", "the lesson's place in the book");
		assert.equal(view.continueSession?.courseTitle, "Dive into Deep Learning");
		assert.deepEqual(view.recent.map((s) => s.id), ["drill", "old"]);
		assert.equal(view.recent[0]!.section, null);
		assert.deepEqual(view.counts, { lessons: 3, practice: 1, studyDays: 2 });
		assert.equal(view.streak.current, 2);
		assert.equal(view.week.length, 7);
		assert.deepEqual(view.week.filter((d) => d.studied).map((d) => d.day), ["2026-11-08", "2026-11-09"]);
		assert.equal(sessionNeeds(view.continueSession!), "Your tutor is waiting for your answer.");
		assert.equal(sessionNeeds({ pendingQuestion: false, pendingProblem: true }), "A practice problem is waiting for you.");
		assert.match(view.dateLabel, /Monday/);
	});
});

describe("appearance: theme classes", () => {
	it("maps saved modes to the html class (anything unknown stays dark)", () => {
		assert.equal(themeClassFor("light"), "light");
		assert.equal(themeClassFor("system"), "renfy-system");
		assert.equal(themeClassFor("dark"), "dark");
		assert.equal(themeClassFor(undefined), "dark");
		assert.equal(themeClassFor("neon"), "dark");
	});
});
