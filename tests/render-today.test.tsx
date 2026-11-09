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

function render(courses: Parameters<typeof buildTodayView>[0]["courses"]) {
	const view = buildTodayView({ now: NOW, sessions: [], activity: new Map(), courses, study: { workoutMinutes: 30, reviews: true, focusCourseId: null } });
	return renderToStaticMarkup(<TodayBody view={view} busyId={null} error={null} onStart={() => {}} onReview={() => {}} onPractice={() => {}} onMarkDone={() => {}} />);
}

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
		assert.match(html, /Your courses/);
		assert.match(html, /Linear Algebra/);
	});

	it("asks for a first course when there are none", () => {
		const html = render([]);
		assert.match(html, /Add a course to get your first workout/);
		assert.match(html, /href="\/courses\/new"/);
	});
});
