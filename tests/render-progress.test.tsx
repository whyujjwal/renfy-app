/**
 * The Progress page and the Log learning form (Renfy learning centre):
 * sections, sentences, the empty state, the Takeaways-only switch.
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

function render(opts: { log?: LogEntry[]; only?: boolean } = {}) {
	const progress = applyCourseUpdate(EMPTY_COURSE_PROGRESS, { sectionId: "1.1", done: true, takeaway: "Vectors add tip to tail." }, new Date(2026, 10, 8, 10, 0));
	const view = buildProgressView({ now: NOW, weeklyHours: 5, sessions: [], courses: [buildCourseView(course, progress, [], "2026-11-09")], log: opts.log ?? [entry] });
	return renderToStaticMarkup(<ProgressBody view={view} onlyTakeaways={opts.only ?? false} onToggleTakeaways={() => {}} onLog={() => {}} />);
}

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

	it("has the Takeaways only switch and filters to takeaways", () => {
		const log = [entry, { ...entry, id: "l2", what: "No note here", takeaway: undefined }];
		const all = render({ log });
		assert.match(all, /role="switch"[^>]*aria-checked="false"/);
		assert.match(all, /No note here/);
		const only = render({ log, only: true });
		assert.match(only, /aria-checked="true"/);
		assert.doesNotMatch(only, /No note here/);
		assert.match(only, /Eigenvectors keep their direction\./);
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

	it("keeps to the owner's taste: no all-caps labels, accent bars or middle dots", () => {
		const html = render();
		assert.doesNotMatch(html, /uppercase|border-l-|·/);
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

	it("shows a deleted track as such instead of pretending there is none", () => {
		const html = renderToStaticMarkup(
			<LogFormBody draft={{ ...EMPTY_LOG_DRAFT, what: "Old entry", trackId: "c-gone00001" }} tracks={[{ id: "c-la000001", title: "Linear Algebra" }]} error={null} busy={false} editing={true} onChange={() => {}} onSubmit={() => {}} onCancel={() => {}} />,
		);
		assert.match(html, /<option value="c-gone00001"[^>]*>Deleted track<\/option>/);
	});
});
