/**
 * The lesson link (Renfy mind gym): which track and section a session belongs
 * to, where it sits in today's workout, and what comes next.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
	applyCourseUpdate,
	applyReviewVerdict,
	buildCourseView,
	EMPTY_COURSE_PROGRESS,
	parseCourseDefinition,
	type CourseChatRef,
	type CourseDefinition,
	type CourseProgress,
} from "../src/core/course.ts";
import { lessonLink, type ReviewSessionRef } from "../src/core/lesson-link.ts";
import { buildTodayView } from "../src/core/today.ts";

const NOW = new Date("2026-11-09T12:00:00.000Z");
const TODAY = "2026-11-09";
const EARLIER_TODAY = "2026-11-09T11:00:00.000Z";
const YESTERDAY = "2026-11-08T10:00:00.000Z";
const TWO_DAYS_AGO = "2026-11-07T10:00:00.000Z";

const lessons = parseCourseDefinition({
	id: "c-la01",
	code: "LA",
	title: "Linear Algebra",
	origin: "designed",
	materials: [{ id: "m1", title: "Book", url: "https://example.com/", kind: "book", free: true, why: "Good." }],
	sections: [1, 2, 3].map((n) => ({ id: `1.${n}`, chapter: 1, chapterTitle: "Vectors", title: `Topic ${n}`, isIntro: false, url: "https://example.com/", words: 0, minutes: 30, materialId: "m1" })),
});

const problems = parseCourseDefinition({
	id: "c-dsa00001",
	code: "DSA",
	title: "DSA sheet",
	origin: "imported",
	materials: [],
	sections: [
		{ id: "1.1", chapter: 1, chapterTitle: "Arrays", title: "Two Sum", isIntro: false, words: 0, minutes: 20, kind: "problem", difficulty: "easy" },
		{ id: "1.2", chapter: 1, chapterTitle: "Arrays", title: "3Sum", isIntro: false, words: 0, minutes: 30, kind: "problem", difficulty: "medium" },
	],
});

const lessonChat = (updatedAt = YESTERDAY): CourseChatRef => ({ id: "chat_lesson", title: "LA 1.2: Topic 2", updatedAt, kind: "teach" });
const practiceChat = (updatedAt = YESTERDAY): CourseChatRef => ({ id: "chat_practice", title: "Practice: LA 1.2: Topic 2", updatedAt, kind: "practice" });
const reviewChat: CourseChatRef = { id: "chat_review", title: "Review of LA 1.1: Topic 1", updatedAt: YESTERDAY, kind: "practice" };
const problemChat: CourseChatRef = { id: "chat_problem", title: "DSA 1.1: Two Sum", updatedAt: YESTERDAY, kind: "teach" };
const strayChat: CourseChatRef = { id: "chat_stray", title: "How do transformers work?", updatedAt: YESTERDAY, kind: "teach" };

const tick = (progress: CourseProgress, sectionId: string, at: string) => applyCourseUpdate(progress, { sectionId, done: true }, new Date(at));
/** Section 1.1 was finished two days ago, so its first review is due. */
const oneDone = tick(EMPTY_COURSE_PROGRESS, "1.1", TWO_DAYS_AGO);

function link(
	chatId: string,
	tracks: readonly { course: CourseDefinition; progress?: CourseProgress }[],
	chats: readonly CourseChatRef[],
	extra: { reviewSessions?: readonly ReviewSessionRef[]; focusCourseId?: string | null; reviews?: boolean } = {},
) {
	const courses = tracks.map((t) => buildCourseView(t.course, t.progress ?? EMPTY_COURSE_PROGRESS, chats, TODAY));
	const today = buildTodayView({
		now: NOW,
		sessions: [],
		activity: new Map(),
		courses,
		study: { workoutMinutes: 30, reviews: extra.reviews ?? true, focusCourseId: extra.focusCourseId ?? null },
	});
	return lessonLink(chatId, { courses, today, ...(extra.reviewSessions ? { reviewSessions: extra.reviewSessions } : {}) });
}

describe("lesson link", () => {
	it("is null for a session that belongs to no section", () => {
		const tracks = [{ course: lessons, progress: oneDone }];
		assert.equal(link("chat_stray", tracks, [lessonChat(), strayChat]), null);
		assert.equal(link("chat_missing", tracks, [lessonChat()]), null);
		assert.equal(link("chat_lesson", [], [lessonChat()]), null);
	});

	it("names the track and the section of a lesson", () => {
		const found = link("chat_lesson", [{ course: lessons, progress: oneDone }], [lessonChat()]);
		assert.ok(found);
		assert.equal(found.role, "lesson");
		assert.deepEqual(found.track, { id: "c-la01", title: "Linear Algebra", unit: "section" });
		assert.deepEqual(found.section, { id: "1.2", label: "Section 1.2: Topic 2", title: "Topic 2", done: false, kind: "lesson" });
	});

	it("puts the day's lesson at set 2 and offers practice next", () => {
		const found = link("chat_lesson", [{ course: lessons, progress: oneDone }], [lessonChat()]);
		assert.deepEqual(found?.workout, { index: 1, states: ["now", "next", "next"] });
		assert.deepEqual(found?.next, { label: "Practise Section 1.2: Topic 2", href: null, action: "practice", courseId: "c-la01", sectionId: "1.2" });
	});

	it("offers nothing after the lesson once practice happened today", () => {
		const found = link("chat_lesson", [{ course: lessons, progress: oneDone }], [lessonChat(), practiceChat(EARLIER_TODAY)]);
		assert.deepEqual(found?.workout, { index: 1, states: ["now", "next", "done"] });
		assert.equal(found?.next, null);
	});

	it("keeps a lesson finished today in the day's main set, with practice on it next", () => {
		const progress = tick(oneDone, "1.2", EARLIER_TODAY);
		const found = link("chat_lesson", [{ course: lessons, progress }], [lessonChat()]);
		assert.equal(found?.section.done, true);
		assert.deepEqual(found?.workout, { index: 1, states: ["now", "done", "next"] });
		assert.deepEqual(found?.next, { label: "Practise Section 1.2: Topic 2", href: null, action: "practice", courseId: "c-la01", sectionId: "1.2" });
	});

	it("leaves the workout out for a lesson finished on an earlier day", () => {
		const progress = tick(oneDone, "1.2", YESTERDAY);
		const found = link("chat_lesson", [{ course: lessons, progress }], [lessonChat()]);
		assert.equal(found?.section.done, true);
		assert.equal(found?.workout, null);
		assert.equal(found?.next, null);
	});

	it("puts a practice session on the day's practice target at set 3", () => {
		const found = link("chat_practice", [{ course: lessons, progress: oneDone }], [lessonChat(), practiceChat(EARLIER_TODAY)]);
		assert.equal(found?.role, "practice");
		assert.equal(found?.section.id, "1.2");
		assert.deepEqual(found?.workout, { index: 2, states: ["now", "next", "done"] });
		assert.equal(found?.next, null);
	});

	it("leaves the workout out for practice on another section", () => {
		const chat: CourseChatRef = { id: "chat_old_practice", title: "Practice: LA 1.1: Topic 1", updatedAt: TWO_DAYS_AGO, kind: "practice" };
		const found = link("chat_old_practice", [{ course: lessons, progress: oneDone }], [lessonChat(), chat]);
		assert.equal(found?.role, "practice");
		assert.equal(found?.section.id, "1.1");
		assert.equal(found?.workout, null);
		assert.equal(found?.next, null);
	});

	it("matches a review session from the saved review record", () => {
		const tracks = [{ course: lessons, progress: oneDone }];
		const chats = [lessonChat(), reviewChat];
		// The track view does not list review sessions, so without the record there is no link.
		assert.equal(link("chat_review", tracks, chats), null);
		const found = link("chat_review", tracks, chats, { reviewSessions: [{ chatId: "chat_review", courseId: "c-la01", sectionId: "1.1" }] });
		assert.equal(found?.role, "review");
		assert.deepEqual(found?.section, { id: "1.1", label: "Section 1.1: Topic 1", title: "Topic 1", done: true, kind: "lesson" });
	});

	it("puts a warm-up review at set 1 and points to the open lesson next", () => {
		const found = link("chat_review", [{ course: lessons, progress: oneDone }], [lessonChat(), reviewChat], {
			reviewSessions: [{ chatId: "chat_review", courseId: "c-la01", sectionId: "1.1" }],
		});
		assert.deepEqual(found?.workout, { index: 0, states: ["now", "next", "next"] });
		assert.deepEqual(found?.next, { label: "Section 1.2: Topic 2", href: "/chat/chat_lesson", action: null, courseId: "c-la01", sectionId: "1.2" });
	});

	it("carries a review's saved result, matched to its own session", () => {
		const started = applyCourseUpdate(oneDone, { sectionId: "1.1", reviewChatId: "chat_review" }, new Date(EARLIER_TODAY));
		const judged = applyReviewVerdict(started, "1.1", "chat_review", "shaky", "Needed two hints.");
		const sessions = [{ chatId: "chat_review", courseId: "c-la01", sectionId: "1.1", startedAt: EARLIER_TODAY }];
		const found = link("chat_review", [{ course: lessons, progress: judged }], [reviewChat], { reviewSessions: sessions });
		assert.deepEqual(found?.reviewResult, { verdict: "shaky", note: "Needed two hints." });
		const plain = link("chat_review", [{ course: lessons, progress: started }], [reviewChat], { reviewSessions: sessions });
		assert.equal(plain?.reviewResult, undefined);
	});

	it("sends the learner to Today when the main set has no session yet", () => {
		const found = link("chat_review", [{ course: lessons, progress: oneDone }], [reviewChat], {
			reviewSessions: [{ chatId: "chat_review", courseId: "c-la01", sectionId: "1.1" }],
		});
		assert.deepEqual(found?.next, { label: "Section 1.2: Topic 2", href: "/", action: null, courseId: "c-la01", sectionId: "1.2" });
	});

	it("still counts a review started today as the warm-up, once it is no longer due", () => {
		const progress = applyCourseUpdate(oneDone, { sectionId: "1.1", reviewChatId: "chat_review" }, new Date(EARLIER_TODAY));
		const found = link("chat_review", [{ course: lessons, progress }], [lessonChat(), reviewChat], {
			reviewSessions: [{ chatId: "chat_review", courseId: "c-la01", sectionId: "1.1", startedAt: EARLIER_TODAY }],
		});
		assert.deepEqual(found?.workout, { index: 0, states: ["done", "now", "next"] });
		assert.equal(found?.next?.href, "/chat/chat_lesson");
	});

	it("leaves the workout out for a review from an earlier day", () => {
		// Judged "got it" yesterday, so the section is not due again today.
		const progress = applyReviewVerdict(applyCourseUpdate(oneDone, { sectionId: "1.1", reviewChatId: "chat_review" }, new Date(YESTERDAY)), "1.1", "chat_review", "got", undefined);
		const found = link("chat_review", [{ course: lessons, progress }], [lessonChat(), reviewChat], {
			reviewSessions: [{ chatId: "chat_review", courseId: "c-la01", sectionId: "1.1", startedAt: YESTERDAY }],
		});
		assert.equal(found?.role, "review");
		assert.equal(found?.workout, null);
		assert.equal(found?.next, null);
	});

	it("leaves the workout out for a review when reviews are switched off", () => {
		const progress = applyCourseUpdate(oneDone, { sectionId: "1.1", reviewChatId: "chat_review" }, new Date(EARLIER_TODAY));
		const found = link("chat_review", [{ course: lessons, progress }], [lessonChat(), reviewChat], {
			reviewSessions: [{ chatId: "chat_review", courseId: "c-la01", sectionId: "1.1", startedAt: EARLIER_TODAY }],
			reviews: false,
		});
		assert.equal(found?.role, "review");
		assert.equal(found?.workout, null);
		assert.equal(found?.next, null);
	});

	it("does not point from a review to a main set that is already done today", () => {
		const found = link("chat_review", [{ course: lessons, progress: oneDone }], [lessonChat(EARLIER_TODAY), reviewChat], {
			reviewSessions: [{ chatId: "chat_review", courseId: "c-la01", sectionId: "1.1" }],
		});
		assert.deepEqual(found?.workout, { index: 0, states: ["now", "done", "next"] });
		assert.equal(found?.next, null);
	});

	it("leaves the workout out for a session on a track that is not today's main set", () => {
		const tracks = [{ course: lessons, progress: oneDone }, { course: problems }];
		const found = link("chat_problem", tracks, [lessonChat(), problemChat], { focusCourseId: "c-la01" });
		assert.equal(found?.role, "lesson");
		assert.equal(found?.track.id, "c-dsa00001");
		assert.equal(found?.workout, null);
		assert.equal(found?.next, null);
	});

	it("uses problem wording on a problem track", () => {
		const found = link("chat_problem", [{ course: problems }], [problemChat]);
		assert.deepEqual(found?.track, { id: "c-dsa00001", title: "DSA sheet", unit: "problem" });
		assert.deepEqual(found?.section, { id: "1.1", label: "Problem 1.1: Two Sum", title: "Two Sum", done: false, kind: "problem" });
		assert.deepEqual(found?.workout, { index: 1, states: ["rest", "now", "next"] });
		assert.deepEqual(found?.next, { label: "Practise Problem 1.1: Two Sum", href: null, action: "practice", courseId: "c-dsa00001", sectionId: "1.1" });
	});
});
