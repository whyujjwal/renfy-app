/**
 * The Progress page and the Log learning form (Renfy learning centre, redrawn
 * for the mind gym): the stage, the week in kettlebells, the tracks, the
 * calendar, the timeline with its Everything / Takeaways control, and the
 * empty state.
 */
import React from "react";
(globalThis as Record<string, unknown>).React = React;

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { EMPTY_LOG_DRAFT, LogFormBody } from "../components/log-dialog.tsx";
import { ProgressBody } from "../components/progress-view.tsx";
import { applyCourseUpdate, buildCourseView, EMPTY_COURSE_PROGRESS, parseCourseDefinition } from "../src/core/course.ts";
import type { LogEntry } from "../src/core/learning-log.ts";
import { buildProgressView } from "../src/core/progress.ts";

const NOW = new Date(2026, 10, 9, 12, 0);
const course = parseCourseDefinition({
	id: "c-la000001",
	code: "LA",
	title: "Linear Algebra",
	origin: "designed",
	materials: [],
	sections: [1, 2, 3].map((n) => ({ id: `1.${n}`, chapter: 1, chapterTitle: "Start", title: `Topic ${n}`, isIntro: false, words: 0, minutes: 30 })),
});
const entry: LogEntry = { id: "l1", at: new Date(2026, 10, 9, 9, 0).toISOString(), day: "2026-11-09", kind: "watch", what: "A lecture on eigenvalues", minutes: 45, takeaway: "Eigenvectors keep their direction." };

function render(opts: { log?: LogEntry[]; only?: boolean; allDone?: boolean } = {}) {
	let progress = applyCourseUpdate(EMPTY_COURSE_PROGRESS, { sectionId: "1.1", done: true, takeaway: "Vectors add tip to tail." }, new Date(2026, 10, 8, 10, 0));
	if (opts.allDone) for (const id of ["1.2", "1.3"]) progress = applyCourseUpdate(progress, { sectionId: id, done: true }, new Date(2026, 10, 8, 11, 0));
	const view = buildProgressView({ now: NOW, weeklyHours: 5, sessions: [], courses: [buildCourseView(course, progress, [], "2026-11-09")], log: opts.log ?? [entry] });
	return renderToStaticMarkup(<ProgressBody view={view} onlyTakeaways={opts.only ?? false} onToggleTakeaways={() => {}} onLog={() => {}} />);
}

const count = (html: string, pattern: RegExp) => (html.match(pattern) ?? []).length;

describe("progress page", () => {
	it("shows the header, the week sentence, the calendar, the streak, the tracks and the timeline", () => {
		const html = render();
		assert.match(html, />Progress</);
		assert.match(html, /Log learning/);
		assert.match(html, /2 days and about 45 minutes this week\. Your goal is 5 hours\./);
		assert.match(html, /data-testid="progress-calendar"/);
		assert.equal((html.match(/data-level=/g) ?? []).length, 26 * 7 - 6);
		assert.match(html, /aria-label="Mon 9 Nov: 1 log entry, about 45 minutes"/);
		assert.match(html, /title="Sun 8 Nov: 1 section finished"/);
		assert.match(html, /2 days in a row\. Your longest is 2\./);
		assert.match(html, /Linear Algebra/);
		assert.match(html, /1 of 3/);
		assert.match(html, />Today</);
		assert.match(html, />Yesterday</);
		assert.match(html, /A lecture on eigenvalues/);
		assert.match(html, />Edit</);
		assert.match(html, />Delete</);
		assert.match(html, /Vectors add tip to tail\./);
		assert.doesNotMatch(html, /data-testid="progress-empty"/);
	});

	it("opens on a stage: the title, the streak in words, Log learning and the stopwatch", () => {
		const html = render();
		assert.match(html, /<h1[^>]*>Progress<\/h1>/);
		assert.match(html, /<p data-testid="progress-streak"[^>]*>2 days in a row\. Your longest is 2\.<\/p>/);
		assert.match(html, /<button[^>]*data-size="xl"[^>]*data-testid="progress-log"/);
		assert.match(html, /data-equipment="stopwatch"/);
		assert.equal(count(html, /rf-stage/g), 1);
		assert.equal(count(html, /rf-float/g), 1);
	});

	it("shows the week as seven kettlebells, a ghost for each day with no study, today's letter bold", () => {
		const html = render();
		assert.equal(count(html, /data-equipment="kettlebell"/g), 7);
		// Counted on the pictures themselves: React also writes preload links for images.
		assert.equal(count(html, /<img[^>]*src="\/gym\/kettlebell-ghost\.webp"/g), 5);
		assert.equal(count(html, /<img[^>]*src="\/gym\/kettlebell-cobalt\.webp"/g), 2); // Sunday the 8th and Monday the 9th
		// Oldest first, ending today (a Monday).
		assert.deepEqual([...html.matchAll(/<span class="text-xs [^"]*">([MTWFS])<\/span>/g)].map((m) => m[1]), ["T", "W", "T", "F", "S", "S", "M"]);
		assert.equal(count(html, /<span class="text-xs font-bold text-foreground">M<\/span>/g), 1);
		assert.match(html, /data-testid="progress-week-line"/);
		assert.match(html, /data-testid="progress-week-bar"/);
	});

	it("gives each track a row: its picture, the count, a bar in its colour, the pace, and a link to it", () => {
		const html = render();
		assert.match(html, /<li data-testid="progress-track"><a[^>]*href="\/tracks\/c-la000001"/);
		assert.match(html, /width="54" height="54"[^>]*data-equipment="bookClosed"/);
		assert.match(html, /background:var\(--gym-[a-z]+\)/);
		assert.match(html, /1 section in the last 4 weeks\. About 8 weeks to go at this pace\./);
	});

	it("says Finished on a track with nothing left", () => {
		const html = render({ allDone: true });
		assert.match(html, /3 of 3/);
		assert.match(html, />Finished<\/span>/);
		assert.doesNotMatch(html, /to go at this pace/);
	});

	it("outlines today on the calendar and explains the shades", () => {
		const html = render();
		assert.match(html, /aria-label="Mon 9 Nov: 1 log entry, about 45 minutes" data-level="3"[^>]*class="[^"]*ring-2 ring-primary/);
		assert.equal(count(html, /ring-2 ring-primary/g), 1);
		assert.match(html, /data-level="1"[^>]*class="[^"]*rounded-\[3px\]/);
		assert.match(html, /data-testid="progress-legend"[^>]*>Less<span/);
		assert.match(html, /<\/span>More<\/p>/);
		assert.equal(count(html.slice(html.indexOf('data-testid="progress-legend"')), /<span class="size-3 /g), 5);
		for (const month of ["Jun", "Jul", "Aug", "Sep", "Oct", "Nov"]) assert.ok(html.includes(`>${month}</span>`), month);
	});

	it("draws each timeline item with an icon, a quiet line and the takeaway in italics", () => {
		const html = render();
		assert.equal(count(html, /data-testid="timeline-item"/g), 2);
		assert.equal(count(html, /<li data-testid="timeline-item"[^>]*><span class="flex size-8 [^"]*"[^>]*><svg/g), 2);
		assert.match(html, />Watched, about 45 minutes<\/p>/);
		assert.match(html, />Finished, Linear Algebra<\/p>/);
		assert.match(html, /<p class="[^"]*italic[^"]*">Vectors add tip to tail\.<\/p>/);
		assert.match(html, /<p class="[^"]*italic[^"]*">Eigenvectors keep their direction\.<\/p>/);
		assert.match(html, /<a[^>]*href="\/tracks\/c-la000001"[^>]*>Section 1\.1: Topic 1<\/a>/);
	});

	it("has the Everything and Takeaways control, which filters to takeaways", () => {
		const log = [entry, { ...entry, id: "l2", what: "No note here", takeaway: undefined }];
		const all = render({ log });
		assert.match(all, /aria-pressed="true" data-testid="timeline-everything"[^>]*>Everything<\/button>/);
		assert.match(all, /aria-pressed="false" data-testid="takeaways-only"[^>]*>Takeaways<\/button>/);
		assert.doesNotMatch(all, /role="switch"/);
		assert.match(all, /No note here/);
		const only = render({ log, only: true });
		assert.match(only, /aria-pressed="false" data-testid="timeline-everything"/);
		assert.match(only, /aria-pressed="true" data-testid="takeaways-only"/);
		assert.doesNotMatch(only, /No note here/);
		assert.match(only, /Eigenvectors keep their direction\./);
	});

	it("links to the notebook beside that control", () => {
		assert.match(render(), /<a[^>]*href="\/notebook"[^>]*>Open the notebook<\/a>/);
	});

	it("says so when only takeaways are asked for and there are none", () => {
		const html = render({ log: [{ ...entry, takeaway: undefined }], only: true });
		assert.match(html, /Vectors add tip to tail\./);
		const view = buildProgressView({ now: NOW, weeklyHours: 5, sessions: [], courses: [], log: [{ ...entry, takeaway: undefined }] });
		const none = renderToStaticMarkup(<ProgressBody view={view} onlyTakeaways={true} onToggleTakeaways={() => {}} onLog={() => {}} />);
		assert.match(none, /No takeaways yet\. Write one line when you finish something, and it shows up here\./);
	});

	it("says so plainly when nothing has happened", () => {
		const view = buildProgressView({ now: NOW, weeklyHours: 5, sessions: [], courses: [], log: [] });
		const html = renderToStaticMarkup(<ProgressBody view={view} onlyTakeaways={false} onToggleTakeaways={() => {}} onLog={() => {}} />);
		assert.match(html, /data-testid="progress-empty"/);
		assert.match(html, /Nothing yet this week\. Your goal is 5 hours\./);
		assert.match(html, /No study days yet/);
		assert.match(html, /Nothing in the last 30 days\./);
		assert.match(html, /No tracks yet/);
	});

	it("keeps to the owner's taste: no all-caps labels, accent bars, middle dots or boxes round sections", () => {
		const html = render();
		assert.doesNotMatch(html, /uppercase|border-l-|·|→|•/);
		assert.doesNotMatch(html, /<section[^>]*class="[^"]*bg-card/);
	});
});

describe("log learning form", () => {
	const tracks = [{ id: "c-la000001", title: "Linear Algebra" }];
	const form = (over = {}) =>
		renderToStaticMarkup(<LogFormBody draft={EMPTY_LOG_DRAFT} tracks={tracks} error={null} busy={false} editing={false} onChange={() => {}} onSubmit={() => {}} onCancel={() => {}} {...over} />);

	it("has the fields, chips and buttons", () => {
		const html = form();
		assert.match(html, /What did you do\?/);
		for (const k of ["Read", "Watched", "Practised", "Built", "Other"]) assert.ok(html.includes(`>${k}<`), k);
		for (const m of [10, 20, 30, 45, 60, 90]) assert.ok(html.includes(`data-testid="log-minutes-${m}"`), String(m));
		assert.match(html, /Linear Algebra/);
		assert.match(html, /Your takeaway \(optional\)/);
		assert.match(html, /Save to your log/);
		assert.match(html, />Cancel</);
	});

	it("reads Save changes when editing and shows an error", () => {
		const html = form({ editing: true, error: "Say what you did." });
		assert.match(html, /Save changes/);
		assert.match(html, /role="alert"[^>]*>Say what you did\./);
	});
});

describe("progress page: accessibility polish", () => {
	it("names the log entry each Edit and Delete button acts on", () => {
		const html = render();
		assert.match(html, /aria-label="Edit A lecture on eigenvalues"/);
		assert.match(html, /aria-label="Delete A lecture on eigenvalues"/);
	});

	it("names it in words when the entry belongs to a track and its title is a link", () => {
		const html = render({ log: [{ ...entry, trackId: "c-la000001" }] });
		assert.match(html, /<a[^>]*href="\/tracks\/c-la000001"[^>]*>A lecture on eigenvalues<\/a>/);
		assert.match(html, /aria-label="Edit A lecture on eigenvalues"/);
		assert.match(html, /aria-label="Delete A lecture on eigenvalues"/);
		assert.doesNotMatch(html, /\[object Object\]/);
	});

	it("shows a deleted track as such instead of pretending there is none", () => {
		const html = renderToStaticMarkup(
			<LogFormBody draft={{ ...EMPTY_LOG_DRAFT, what: "Old entry", trackId: "c-gone00001" }} tracks={[{ id: "c-la000001", title: "Linear Algebra" }]} error={null} busy={false} editing={true} onChange={() => {}} onSubmit={() => {}} onCancel={() => {}} />,
		);
		assert.match(html, /<option value="c-gone00001"[^>]*>Deleted track<\/option>/);
	});
});
