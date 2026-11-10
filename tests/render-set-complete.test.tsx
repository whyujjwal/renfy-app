/**
 * The "Set complete" panel (Renfy coach), server-rendered: the title, the
 * sentences, the takeaway, the week row and the buttons for each case.
 * Interactive behaviour (Escape, focus) is in tests/set-complete-dialog.test.tsx.
 */
import React from "react";
(globalThis as Record<string, unknown>).React = React;

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { pieceFor, SetCompleteView, type SetCompleteProps } from "../components/set-complete.tsx";
import { dayWords, WeekRow } from "../components/week-row.tsx";
import { lastSevenDays } from "../src/core/study.ts";

const TODAY = "2026-11-10"; // a Tuesday
const week = lastSevenDays(new Set(["2026-11-05", "2026-11-08", "2026-11-09", TODAY]), TODAY);
const props: SetCompleteProps = {
	facts: { role: "lesson", problem: false, label: "Section 4.1: Softmax Regression", today: TODAY, workoutDone: false, minutes: 18, checks: 5, rightFirst: 4 },
	week,
	streak: "3 days in a row. Your longest is 3.",
	next: "practise",
};
const render = (over: Partial<SetCompleteProps> = {}) => renderToStaticMarkup(<SetCompleteView {...props} {...over} />);
const text = (html: string) => html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");

describe("set complete panel", () => {
	it("shows the piece, the title, the sentences, the week and the buttons", () => {
		const html = render();
		assert.match(html, /data-testid="set-piece"/);
		assert.match(html, /data-equipment="book"/);
		assert.match(html, /data-testid="set-tick"/);
		assert.match(html, /<h2 id="set-complete-title"[^>]*>Set complete<\/h2>/);
		assert.match(html, /data-testid="set-complete-lead"[^>]*>You finished Section 4\.1: Softmax Regression\. It comes back for a short review tomorrow, before it fades\.</);
		assert.match(html, /About 18 minutes and 5 checks, 4 right first time\./);
		assert.match(html, /data-testid="week-row"/);
		assert.match(html, /data-testid="set-complete-streak"[^>]*>3 days in a row\. Your longest is 3\./);
		assert.match(html, /data-testid="set-complete-main"[^>]*>Next set: Practise<\/button>/);
		assert.match(html, /data-testid="set-complete-stay"[^>]*>Keep going here<\/button>/);
	});

	it("picks the piece by the kind of set", () => {
		assert.equal(pieceFor("review", false), "cards");
		assert.equal(pieceFor("lesson", false), "book");
		assert.equal(pieceFor("lesson", true), "cube");
		assert.equal(pieceFor("practice", false), "dumbbell");
		assert.match(render({ facts: { ...props.facts, role: "review" } }), /data-equipment="cards"/);
		assert.match(render({ facts: { ...props.facts, role: "practice" } }), /data-equipment="dumbbell"/);
	});

	it("leaves out the numbers when there is no data", () => {
		const html = render({ facts: { ...props.facts, minutes: null, checks: 0, rightFirst: 0 } });
		assert.doesNotMatch(text(html), /minute|check|right first time/);
		assert.equal((html.match(/data-testid="set-complete-more"/g) ?? []).length, 0);
	});

	it("adds the first-ever line", () => {
		const html = render({ facts: { ...props.facts, firstEver: true } });
		assert.match(html, /That was your first one\. Come back tomorrow and it starts to stick\./);
	});

	it("shows the takeaway the way the Notebook does, with where it came from", () => {
		const html = render({
			takeaway: { text: "Softmax turns scores into shares.", source: "Section 4.1: Softmax Regression", trackTitle: "Dive into Deep Learning", gear: { kind: "bookClosed", color: "cobalt" }, day: "Tue 10 Nov" },
		});
		assert.match(html, /data-testid="set-complete-takeaway"/);
		assert.match(text(html), /Softmax turns scores into shares\./);
		assert.match(text(html), /Section 4\.1: Softmax Regression, Dive into Deep Learning/);
		assert.match(text(html), /Tue 10 Nov/);
		assert.doesNotMatch(render(), /set-complete-takeaway/);
	});

	it("reads Workout complete with Done for today when nothing is left", () => {
		const html = render({ facts: { ...props.facts, workoutDone: true }, next: null });
		assert.match(html, /<h2[^>]*>Workout complete<\/h2>/);
		assert.match(html, /data-testid="set-complete-main"[^>]*>Done for today<\/button>/);
		assert.match(html, /data-testid="set-complete-stay"[^>]*>Keep going here<\/button>/);
	});

	it("offers Back to today when there is no next set but the workout is not done", () => {
		assert.match(render({ next: null }), /data-testid="set-complete-main"[^>]*>Back to today<\/button>/);
	});

	it("says the review's next date in words, and the practice sentence", () => {
		const review = render({ facts: { ...props.facts, role: "review", label: "Section 3: Linear Algebra", nextReviewOn: "2026-11-13" }, next: "learn" });
		assert.match(text(review), /Section 3: Linear Algebra is fresh again\. It comes back in 3 days\./);
		assert.match(review, />Next set: Learn<\/button>/);
		assert.match(text(render({ facts: { ...props.facts, role: "practice" } })), /Practice done on Section 4\.1: Softmax Regression\./);
	});

	it("shows a starting state and an error", () => {
		assert.match(render({ busy: true }), /data-testid="set-complete-main"[^>]*disabled=""[^>]*>Starting…<\/button>|disabled=""[^>]*data-testid="set-complete-main"[^>]*>Starting…<\/button>/);
		assert.match(render({ error: "Couldn’t start the session. Try again." }), /role="alert"[^>]*>Couldn’t start the session\./);
	});

	it("shows the budget notice, not raw text, when the next set is refused (hosted Renfy)", () => {
		const notice = { title: "You've used this month's tutoring", body: "Your tutoring comes back on 12 December.", ask: "If you need more before then, ask Ujjwal." };
		const html = render({ error: JSON.stringify({ code: "budget_used", error: notice.title, notice }) });
		assert.match(html, /data-testid="budget-notice"/);
		assert.match(html, /Your tutoring comes back on 12 December\./);
		assert.doesNotMatch(html, /budget_used/);
		assert.doesNotMatch(html, /text-destructive/);
	});

	it("leaves the week and the streak out while they are unknown", () => {
		const html = render({ week: null, streak: null });
		assert.doesNotMatch(html, /week-row|set-complete-streak/);
	});

	it("uses no all-caps labels, exclamation marks or typed arrows", () => {
		const t = text(render({ firstEver: undefined } as never));
		assert.doesNotMatch(t, /[!→•]/);
		assert.doesNotMatch(render(), /uppercase|tracking-wide/);
	});
});

describe("the panel before its numbers arrive", () => {
	const early = (over: Partial<SetCompleteProps> = {}) => render({ ready: false, week: null, streak: null, facts: { ...props.facts, minutes: null, checks: 0, rightFirst: 0 }, ...over });
	it("shows the title, the section sentence, the takeaway and the buttons at once", () => {
		const html = early({ takeaway: { text: "One line.", source: "Section 4.1: Softmax Regression", trackTitle: "Dive into Deep Learning", gear: { kind: "bookClosed", color: "cobalt" }, day: "Tue 10 Nov" } });
		assert.match(html, /<h2[^>]*>Set complete<\/h2>/);
		assert.match(text(html), /You finished Section 4\.1: Softmax Regression\./);
		assert.match(html, /set-complete-takeaway/);
		assert.match(html, /data-testid="set-complete-main"[^>]*>Next set: Practise</);
	});
	it("holds the space for the numbers and the week, without showing them or an error", () => {
		const html = early();
		assert.match(html, /data-testid="set-complete-later" class="[^"]*min-h-\[20px\]/);
		assert.match(html, /data-testid="set-complete-week" class="[^"]*min-h-\[90px\]/);
		assert.doesNotMatch(html, /week-row|set-complete-streak|minute|role="alert"/);
	});
	it("lets the space go once they have arrived, or failed to", () => {
		const html = render({ ready: true, week: null, streak: null, facts: { ...props.facts, minutes: null, checks: 0, rightFirst: 0 } });
		assert.doesNotMatch(html, /set-complete-later|set-complete-week|role="alert"/);
	});
	it("fades the late parts in unless motion is reduced", () => {
		const html = render();
		assert.match(html, /transition-opacity[^"]*motion-reduce:opacity-100[^"]*motion-reduce:transition-none/);
	});
});

describe("week row", () => {
	it("makes ghost kettlebells of days not studied and marks today", () => {
		const html = renderToStaticMarkup(<WeekRow days={week} />);
		assert.equal((html.match(/<li /g) ?? []).length, 7);
		assert.equal((html.match(/<img src="\/gym\/kettlebell-ghost/g) ?? []).length, 3); // 4 studied, 3 not
		assert.equal((html.match(/data-today=""/g) ?? []).length, 1);
		assert.match(html, /<li data-day="2026-11-10" data-studied="" data-today=""/);
	});

	it("says each day for a screen reader, with studied or not, and today", () => {
		const html = renderToStaticMarkup(<WeekRow days={week} />);
		assert.match(html, /<span class="sr-only">Tuesday, studied, today<\/span>/);
		assert.match(html, /<span class="sr-only">Monday, studied<\/span>/);
		assert.match(html, /<span class="sr-only">Saturday, not studied<\/span>/);
		assert.equal(dayWords(week[0]!), "Wednesday, not studied");
	});

	it("draws today's coloured kettlebell over a ghost when it should fill in", () => {
		const html = renderToStaticMarkup(<WeekRow days={week} fillToday />);
		const li = /<li data-day="2026-11-10"[\s\S]*?<\/li>/.exec(html)![0];
		assert.match(li, /kettlebell-ghost/);
		assert.match(li, /kettlebell-cobalt/);
		// Without the flag, today is just the coloured one.
		assert.doesNotMatch(/<li data-day="2026-11-10"[\s\S]*?<\/li>/.exec(renderToStaticMarkup(<WeekRow days={week} />))![0], /kettlebell-ghost/);
	});
});
