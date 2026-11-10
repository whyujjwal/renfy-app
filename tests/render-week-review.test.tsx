/**
 * The week in review page (Renfy): what a person can see and press.
 */
import React from "react";
(globalThis as Record<string, unknown>).React = React;

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { DataSection } from "../components/settings/data-section.tsx";
import { WeekReviewBody } from "../components/week-review-view.tsx";
import { applyCourseUpdate, buildCourseView, EMPTY_COURSE_PROGRESS, parseCourseDefinition } from "../src/core/course.ts";
import { buildWeekReview } from "../src/core/week-review.ts";

const NOW = new Date(2026, 10, 12, 12, 0);
const course = parseCourseDefinition({ id: "c-la000001", code: "LA", title: "Linear Algebra", origin: "designed", materials: [], sections: [1, 2].map((n) => ({ id: `1.${n}`, chapter: 1, chapterTitle: "S", title: `Topic ${n}`, isIntro: false, words: 0, minutes: 30 })) });

function page(opts: { done?: boolean; reflection?: string; draft?: string; of?: string } = {}) {
	const progress = opts.done ? applyCourseUpdate(EMPTY_COURSE_PROGRESS, { sectionId: "1.1", done: true, takeaway: "Tip to tail." }, new Date(2026, 10, 10, 10)) : EMPTY_COURSE_PROGRESS;
	const review = buildWeekReview({ now: NOW, of: opts.of, weeklyHours: 5, sessions: [], courses: [buildCourseView(course, progress, [], "2026-11-12")], log: [], reflection: opts.reflection });
	return renderToStaticMarkup(<WeekReviewBody review={review} draft={opts.draft ?? review.reflection} onDraft={() => {}} onSave={() => {}} onCopy={() => {}} />);
}

describe("week in review page", () => {
	it("shows the sentence, the range and links to other weeks", () => {
		const html = page({ done: true });
		assert.match(html, />Week in review</);
		assert.match(html, /9 to 15 Nov 2026, this week/);
		assert.match(html, /So far this week you have trained on 1 day\./);
		assert.match(html, /href="\/week\?of=2026-11-02"/);
		assert.doesNotMatch(html, /data-testid="week-next"/);
		assert.match(page({ of: "2026-11-02" }), /data-testid="week-next"[^>]*>|href="\/week\?of=2026-11-09"/);
	});
	it("lists seven days, what was finished by track, and the takeaway", () => {
		const html = page({ done: true });
		assert.equal((html.match(/data-studied=/g) ?? []).length, 7);
		assert.match(html, /Linear Algebra/);
		assert.match(html, />Finished</);
		assert.match(html, /Tip to tail\./);
	});
	it("says kindly when there is nothing, and still offers the reflection and the copy", () => {
		const html = page();
		assert.match(html, /Nothing yet this week\./);
		assert.match(html, /Nothing finished yet\./);
		assert.match(html, /What worked, and what will you change next week\?/);
		assert.match(html, /data-testid="week-copy-button"/);
	});
	it("shows a saved reflection, with Save off until it changes", () => {
		const html = page({ reflection: "Short sessions worked." });
		assert.match(html, /Short sessions worked\./);
		assert.match(html, /<button(?=[^>]*data-testid="week-save")(?=[^>]*disabled)/);
		assert.match(page({ reflection: "a", draft: "ab" }), /Not saved yet\./);
	});
});

describe("Your data section", () => {
	it("explains the file and offers two downloads", () => {
		const html = renderToStaticMarkup(<DataSection />);
		assert.match(html, /Download a backup/);
		assert.match(html, /href="\/api\/export"/);
		assert.match(html, /href="\/api\/export\/notebook"/);
		assert.match(html, /never in it/);
		assert.match(html, /by hand/);
	});
});
