/**
 * The Today page (Renfy platform, Task 5): the workout's three steps, your
 * courses and the week, built by the pure page model and rendered with SSR
 * (classic-JSX shim as render-cards.test.tsx).
 */
import React from "react";
(globalThis as Record<string, unknown>).React = React;

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { TodayBody } from "../components/today-view.tsx";
import { applyCourseUpdate, buildCourseView, EMPTY_COURSE_PROGRESS, parseCourseDefinition } from "../src/core/course.ts";
import { buildTodayView } from "../src/core/today.ts";

const NOW = new Date("2026-11-09T12:00:00.000Z");
const course = parseCourseDefinition({
	id: "c-la01",
	code: "LA",
	title: "Linear Algebra",
	origin: "designed",
	materials: [{ id: "m1", title: "Book", url: "https://example.com/", kind: "book", free: true, why: "Good." }],
	sections: [1, 2, 3].map((n) => ({ id: `1.${n}`, chapter: 1, chapterTitle: "Vectors", title: `Topic ${n}`, isIntro: false, url: "https://example.com/", words: 0, minutes: 30, materialId: "m1" })),
});

function render(
	courses: Parameters<typeof buildTodayView>[0]["courses"],
	extra: { recallDue?: number; minutesByDay?: Map<string, number>; weeklyHours?: number; workoutMinutes?: number; takeawayFor?: string | null } = {},
) {
	const view = buildTodayView({
		now: NOW,
		sessions: [],
		activity: new Map(),
		courses,
		study: { workoutMinutes: extra.workoutMinutes ?? 30, reviews: true, focusCourseId: null, ...(extra.weeklyHours ? { weeklyHours: extra.weeklyHours } : {}) },
		...(extra.minutesByDay ? { minutesByDay: extra.minutesByDay } : {}),
		...(extra.recallDue ? { recallDue: extra.recallDue } : {}),
	});
	return renderToStaticMarkup(
		<TodayBody view={view} busyId={null} error={null} takeawayFor={extra.takeawayFor ?? null} onLog={() => {}} onSaveDone={() => {}} onStart={() => {}} onReview={() => {}} onPractice={() => {}} onMarkDone={() => {}} />,
	);
}

const problems = parseCourseDefinition({
	id: "c-dsa00001",
	code: "DSA",
	title: "DSA sheet",
	origin: "imported",
	materials: [],
	sections: [
		{ id: "1.1", chapter: 1, chapterTitle: "Arrays", title: "Two Sum", isIntro: false, url: "https://leetcode.com/problems/two-sum/", words: 0, minutes: 20, kind: "problem", difficulty: "easy" },
		{ id: "1.2", chapter: 1, chapterTitle: "Arrays", title: "Best Time to Buy", isIntro: false, url: "https://leetcode.com/problems/best-time/", words: 0, minutes: 20, kind: "problem", difficulty: "medium" },
		{ id: "1.3", chapter: 1, chapterTitle: "Arrays", title: "Product of Array", isIntro: false, words: 0, minutes: 20, kind: "problem", difficulty: "hard" },
	],
});

describe("today", () => {
	it("lays out the workout as warm-up, main set and cool-down", () => {
		const progress = applyCourseUpdate(EMPTY_COURSE_PROGRESS, { sectionId: "1.1", done: true }, new Date("2026-11-07T10:00:00.000Z"));
		const html = render([buildCourseView(course, progress, [], "2026-11-09")]);
		assert.match(html, /data-testid="workout-warmup"/);
		assert.match(html, /data-testid="workout-main"/);
		assert.match(html, /data-testid="workout-cooldown"/);
		assert.match(html, /Review 1\.1 Topic 1/);
		assert.match(html, /1\.2 Topic 2/);
		assert.match(html, /Start practice/);
		assert.match(html, /Your tracks/);
		assert.match(html, /Linear Algebra/);
	});

	it("asks for a first course when there are none", () => {
		const html = render([]);
		assert.match(html, /Add a track to get your first workout/);
		assert.match(html, /href="\/tracks\/new"/);
	});

	it("has a Log learning button in the header", () => {
		const html = render([buildCourseView(course, EMPTY_COURSE_PROGRESS, [], "2026-11-09")]);
		assert.match(html, /data-testid="today-log"[^>]*>[^<]*(<svg[^>]*>.*?<\/svg>)?Log learning/);
	});

	it("says the week against the goal in a sentence, with a bar", () => {
		const html = render([buildCourseView(course, EMPTY_COURSE_PROGRESS, [], "2026-11-09")], { minutesByDay: new Map([["2026-11-09", 80], ["2026-11-08", 40]]), weeklyHours: 3 });
		assert.match(html, /data-testid="today-goal-line"[^>]*>0 days and about 2 hours this week\. Your goal is 3 hours\./);
		assert.match(html, /data-testid="today-goal-bar"/);
	});

	it("turns step 2 into a Solve step on a problem track, with the extra problems", () => {
		const html = render([buildCourseView(problems, EMPTY_COURSE_PROGRESS, [], "2026-11-09")], { workoutMinutes: 60 });
		assert.match(html, /Set 2 of 3 · Solve/);
		assert.match(html, /<h2[^>]*>Two Sum<\/h2>/);
		assert.match(html, />Easy</);
		assert.match(html, /Solve with the tutor/);
		assert.match(html, /Open problem/);
		assert.match(html, /href="https:\/\/leetcode.com\/problems\/two-sum\/"[^>]*target="_blank"/);
		assert.match(html, /Mark as solved/);
		assert.match(html, /Then, if you have time:/);
		assert.match(html, /Best Time to Buy/);
		assert.match(html, />Medium</);
		assert.doesNotMatch(html, /Start lesson/);
	});

	it("shows the optional takeaway field when marking done", () => {
		const html = render([buildCourseView(problems, EMPTY_COURSE_PROGRESS, [], "2026-11-09")], { takeawayFor: "1.1" });
		assert.match(html, /Your takeaway \(optional\)/);
		assert.match(html, /One line you want to remember/);
		assert.match(html, />Save</);
		assert.match(html, />Skip</);
		assert.doesNotMatch(html, /Mark as solved/);
	});
});

describe("today: practice-track wording", () => {
	it("offers variations of a problem, not three problems on it", () => {
		const problems = parseCourseDefinition({
			id: "c-dsa00001", code: "DSA", title: "DSA sheet", origin: "imported", materials: [],
			sections: [
				{ id: "1.1", chapter: 1, chapterTitle: "Arrays", title: "Two Sum", isIntro: false, url: "https://leetcode.com/problems/two-sum/", words: 0, minutes: 20, kind: "problem", difficulty: "easy" },
				{ id: "1.2", chapter: 1, chapterTitle: "Arrays", title: "3Sum", isIntro: false, url: "https://leetcode.com/problems/3sum/", words: 0, minutes: 30, kind: "problem", difficulty: "medium" },
			],
		});
		const solved = applyCourseUpdate(EMPTY_COURSE_PROGRESS, { sectionId: "1.1", done: true }, new Date("2026-11-08T10:00:00.000Z"));
		const html = render([buildCourseView(problems, solved, [], "2026-11-09")]);
		assert.match(html, /Two or three variations of Problem 1\.1: Two Sum|Two or three variations of 1\.1 Two Sum/);
		assert.doesNotMatch(html, /Three problems on 1\.1 Two Sum/);
	});
});

describe("today: the rack", () => {
	const fresh = () => render([buildCourseView(course, EMPTY_COURSE_PROGRESS, [], "2026-11-09")]);

	it("shows the three sets as buttons with their equipment, before any 3D loads", () => {
		const html = fresh();
		assert.match(html, /data-testid="workout-rack"/);
		for (const key of ["warmup", "main", "cooldown"]) assert.match(html, new RegExp(`data-testid="rack-${key}"`));
		assert.match(html, /src="\/gym\/cards\.webp"/);
		assert.match(html, /src="\/gym\/book\.webp"/);
		assert.match(html, /src="\/gym\/dumbbell\.webp"/);
		// the rack is not "live" on the server: the pictures are what shows
		assert.doesNotMatch(html, /data-live/);
	});

	it("picks up the set to do now and hides the other two", () => {
		const html = fresh();
		assert.match(html, /data-testid="rack-main"[^>]*aria-pressed="true"/);
		assert.match(html, /data-testid="rack-warmup"[^>]*aria-pressed="false"/);
		assert.match(html, /data-testid="workout-main">/);
		assert.match(html, /data-testid="workout-warmup" hidden=""/);
		assert.match(html, /data-testid="workout-cooldown" hidden=""/);
		assert.match(html, /Set 2 of 3 · Learn/);
	});

	it("starts on the warm-up when a review is due", () => {
		const progress = applyCourseUpdate(EMPTY_COURSE_PROGRESS, { sectionId: "1.1", done: true }, new Date("2026-11-07T10:00:00.000Z"));
		const html = render([buildCourseView(course, progress, [], "2026-11-09")]);
		assert.match(html, /data-testid="rack-warmup"[^>]*aria-pressed="true"/);
		assert.match(html, /data-testid="workout-warmup">/);
		assert.match(html, /Bring back what you finished/);
	});

	it("puts the cube on the rack for a problem track", () => {
		const html = render([buildCourseView(problems, EMPTY_COURSE_PROGRESS, [], "2026-11-09")]);
		assert.match(html, /src="\/gym\/cube\.webp"/);
		assert.doesNotMatch(html, /src="\/gym\/book\.webp"/);
	});

	it("keeps the takeaway on the main set even when another set would be current", () => {
		const progress = applyCourseUpdate(EMPTY_COURSE_PROGRESS, { sectionId: "1.1", done: true }, new Date("2026-11-07T10:00:00.000Z"));
		const html = render([buildCourseView(course, progress, [], "2026-11-09")], { takeawayFor: "1.2" });
		assert.match(html, /data-testid="workout-main">/);
		assert.match(html, /data-testid="takeaway-field"/);
	});

	it("shows an invitation, not an empty rack, when there are no tracks", () => {
		const html = render([]);
		assert.doesNotMatch(html, /data-testid="workout-rack"/);
		assert.match(html, /href="\/tracks\/import"/);
		assert.match(html, /data-testid="today-log"/);
	});

	it("gives each track its object and a kettlebell to each of the seven days", () => {
		const html = fresh();
		assert.match(html, /data-testid="today-courses"[\s\S]*src="\/gym\/book-closed-[a-z]+\.webp"/);
		assert.equal((html.match(/src="\/gym\/kettlebell-/g) ?? []).length, 7);
	});

	it("offers Recall quietly when takeaways are due, and not otherwise", () => {
		const c = [buildCourseView(course, EMPTY_COURSE_PROGRESS, [], "2026-11-09")];
		const html = render(c, { recallDue: 5 });
		assert.match(html, /data-testid="today-recall"[^>]*href="\/recall"|href="\/recall"[^>]*data-testid="today-recall"/);
		assert.match(html, /5 takeaways to recall, about 1 minute/);
		assert.doesNotMatch(render(c), /today-recall/);
	});
});
