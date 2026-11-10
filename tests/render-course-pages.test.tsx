/**
 * The tracks pages in the mind gym look (Renfy redesign): the shelf at
 * /tracks (a stage, then one tile per track with its object) and a track's
 * page (a stage with the track's object and the next section's action, the
 * chapter strip, reviews due, then chapters as plain sections). Pure bodies
 * rendered with SSR, same classic-JSX shim as render-courses.test.tsx.
 */
import React from "react";
(globalThis as Record<string, unknown>).React = React;

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { BookStrip } from "../components/book-strip.tsx";
import { CourseBody } from "../components/course-view.tsx";
import { CoursesBody } from "../components/courses-view.tsx";
import { trackColor } from "../components/gym/palette.ts";
import { buildCourseView, parseCourseDefinition, type CourseProgress, type CourseView } from "../src/core/index.ts";
import type { CourseSummary } from "../src/server/courses.ts";

const noop = () => {};

function summary(overrides: Partial<CourseSummary>): CourseSummary {
	return {
		id: "c-la01",
		code: "LA",
		title: "Linear Algebra for Machine Learning",
		origin: "designed",
		done: 1,
		total: 4,
		nextId: "1.2",
		nextTitle: "Matrices",
		minutesLeft: 90,
		dueReviews: 0,
		lastActive: null,
		archived: false,
		unit: "section",
		...overrides,
	};
}

const library = [{ id: "d2l", title: "Dive into Deep Learning", summary: "The open deep learning book.", sections: 189, hours: 60, unit: "section" as const }];

function renderList(courses: CourseSummary[], lib = library) {
	return renderToStaticMarkup(<CoursesBody courses={courses} library={lib} busyId={null} error={null} onAdd={noop} onRestore={noop} />);
}

/** The markup of one element found by its test id, up to the next one with the same prefix. */
function slice(html: string, from: string, to?: string): string {
	const start = html.indexOf(from);
	assert.ok(start >= 0, `${from} is in the page`);
	const end = to ? html.indexOf(to, start + from.length) : -1;
	return end === -1 ? html.slice(start) : html.slice(start, end);
}

/** The whole opening tag of the element carrying a test id. */
function openTag(html: string, testId: string): string {
	const at = html.indexOf(`data-testid="${testId}"`);
	assert.ok(at >= 0, `${testId} is in the page`);
	return html.slice(html.lastIndexOf("<", at), html.indexOf(">", at) + 1);
}

describe("the shelf at /tracks", () => {
	const sheet = summary({ id: "imp-sheet1", code: "SS", title: "Striver Sheet", origin: "imported", unit: "problem", done: 2, total: 11, nextTitle: "Longest Consecutive Sequence", dueReviews: 2 });
	const html = renderList([summary({ dueReviews: 1 }), sheet]);

	it("opens with a stage: the title, the summary sentence and Add a track as the main action", () => {
		const stage = slice(html, 'class="rf-stage', "</section>");
		assert.match(stage, /<h1[^>]*>Your tracks<\/h1>/);
		assert.match(stage, /2 tracks, about 3 hours of study left\./);
		assert.match(stage, /<a[^>]*data-size="xl"[^>]*href="\/tracks\/new"[^>]*>(<svg[\s\S]*?<\/svg>)?Add a track/);
		assert.match(stage, /href="\/tracks\/import"[^>]*>Import a list/);
	});

	it("stands the learner's own track objects on the stage, the first one floating", () => {
		const stage = slice(html, 'class="rf-stage', "</section>");
		assert.match(stage, new RegExp(`src="/gym/book-closed-${trackColor("c-la01")}\\.webp"[^>]*class="[^"]*rf-float`));
		assert.match(stage, /src="\/gym\/cube\.webp"/);
		assert.equal((stage.match(/rf-float/g) ?? []).length, 1);
	});

	it("gives each tile its track's picture, progress and next section", () => {
		const book = slice(html, 'data-testid="course-row-c-la01"', 'data-testid="course-row-imp-sheet1"');
		assert.match(book, new RegExp(`src="/gym/book-closed-${trackColor("c-la01")}\\.webp"`));
		assert.match(book, /href="\/tracks\/c-la01"/);
		assert.match(book, /1 of 4/);
		assert.match(book, /Next: Matrices/);
		assert.match(book, /1 review due/);
		assert.doesNotMatch(book, /cube\.webp/);
	});

	it("uses the cube for a problem track", () => {
		const tile = slice(html, 'data-testid="course-row-imp-sheet1"', "</li>");
		assert.match(tile, /src="\/gym\/cube\.webp"/);
		assert.doesNotMatch(tile, /book-closed/);
		assert.match(tile, /2 of 11/);
		assert.match(tile, /2 reviews due/);
		assert.match(tile, /Next: Longest Consecutive Sequence/);
	});

	it("says Finished on a finished track and leaves out reviews when none are due", () => {
		const done = renderList([summary({ done: 4, total: 4, nextId: null, nextTitle: null, minutesLeft: 0 })]);
		const tile = slice(done, 'data-testid="course-row-c-la01"', "</li>");
		assert.match(tile, /Finished/);
		assert.doesNotMatch(tile, /reviews? due/);
	});

	it("shows ready-made tracks as tiles with a picture and an Add button", () => {
		const tile = slice(html, 'data-testid="library-d2l"', "</li>");
		assert.match(tile, /src="\/gym\/book-closed-cobalt\.webp"/);
		assert.match(tile, /The open deep learning book\./);
		assert.match(tile, /<button[^>]*>Add<\/button>/);
	});

	it("with no tracks, invites adding one beside a closed book and the cube", () => {
		const empty = renderList([]);
		const stage = slice(empty, 'class="rf-stage', "</section>");
		assert.match(stage, /No tracks yet\./);
		assert.match(stage, /src="\/gym\/book-closed-[a-z]+\.webp"/);
		assert.match(stage, /src="\/gym\/cube\.webp"/);
		assert.doesNotMatch(empty, /aria-label="Your tracks"/);
		assert.match(empty, /Ready-made tracks/);
	});

	it("keeps an archived tile out of the shelf, with Bring back on it", () => {
		const withOld = renderList([summary({}), summary({ id: "c-old1", title: "Old Statistics", archived: true })]);
		const shelf = slice(withOld, 'aria-label="Your tracks"', "</ul>");
		assert.doesNotMatch(shelf, /Old Statistics/);
		const old = slice(withOld, 'data-testid="course-row-c-old1"', "</li>");
		assert.match(old, /src="\/gym\/book-closed-/);
		assert.match(old, /<button[^>]*>Bring back<\/button>/);
	});
});

const lessons = parseCourseDefinition({
	id: "c-la01",
	code: "LA",
	title: "Linear Algebra for Machine Learning",
	origin: "designed",
	summary: "From vectors to the singular value decomposition.",
	materials: [{ id: "m1", title: "Mathematics for Machine Learning", author: "Deisenroth, Faisal and Ong", url: "https://mml-book.github.io/", kind: "book", free: true, why: "Free, and written for machine learning." }],
	sections: [
		{ id: "1.1", chapter: 1, chapterTitle: "Vectors", title: "Vectors and spaces", isIntro: false, url: "https://mml-book.github.io/", words: 0, minutes: 40, materialId: "m1" },
		{ id: "1.2", chapter: 1, chapterTitle: "Vectors", title: "Dot products", isIntro: false, words: 0, minutes: 30, materialId: "m1" },
		{ id: "2.1", chapter: 2, chapterTitle: "Matrices", title: "Matrix multiplication", isIntro: false, words: 0, minutes: 45, materialId: "m1" },
	],
});

const problems = parseCourseDefinition({
	id: "imp-ab12cd",
	code: "SS",
	title: "Striver Sheet",
	origin: "imported",
	materials: [],
	sections: [
		{ id: "1.1", chapter: 1, chapterTitle: "Arrays", title: "Two Sum", isIntro: false, url: "https://leetcode.com/problems/two-sum/", words: 0, minutes: 15, kind: "problem", difficulty: "easy" },
		{ id: "1.2", chapter: 1, chapterTitle: "Arrays", title: "Merge Intervals", isIntro: false, url: "https://leetcode.com/problems/merge-intervals/", words: 0, minutes: 25, kind: "problem", difficulty: "medium" },
		{ id: "1.3", chapter: 1, chapterTitle: "Arrays", title: "Trapping Rain Water", isIntro: false, words: 0, minutes: 40, kind: "problem", difficulty: "hard" },
	],
});

const firstDone: CourseProgress = {
	version: 1,
	sections: { "1.1": { done: true, doneAt: "2026-11-01T10:00:00.000Z", takeaway: "A vector is an arrow." } },
};

function renderCourse(view: CourseView, extra: Partial<Parameters<typeof CourseBody>[0]> = {}) {
	return renderToStaticMarkup(
		<CourseBody view={view} today="2026-11-09" busyId={null} error={null} onToggle={noop} onStart={noop} onOpen={noop} onReview={noop} onEdit={noop} onDelete={noop} {...extra} />,
	);
}

describe("a track's stage", () => {
	const view = buildCourseView(lessons, firstDone, [], "2026-11-09");
	const html = renderCourse(view);
	const stage = slice(html, 'class="rf-stage', "</section>");

	it("names the track and says its progress in words", () => {
		assert.match(stage, /<h1[^>]*>Linear Algebra for Machine Learning<\/h1>/);
		assert.match(stage, /data-testid="course-progress"[^>]*>1 of 3 sections done</);
		assert.match(stage, /About 1 hour of study to go\./);
	});

	it("shows the next section with its main action, large", () => {
		const next = slice(stage, 'data-testid="course-next"');
		assert.match(next, /Next in your track/);
		assert.match(next, /1\.2 Dot products/);
		assert.match(next, /Part of unit 1, Vectors\. About 30 minutes\./);
		assert.match(next, /<button[^>]*data-size="xl"[^>]*data-testid="course-start"[^>]*>Start lesson/);
		assert.match(next, /<button[^>]*data-variant="ghost"[^>]*>Mark as done<\/button>/);
	});

	it("floats the track's own object: a closed book in its colour", () => {
		assert.match(stage, new RegExp(`src="/gym/book-closed-${trackColor("c-la01")}\\.webp"[^>]*class="[^"]*rf-float`));
		assert.doesNotMatch(stage, /cube\.webp/);
		assert.equal((html.match(/rf-float/g) ?? []).length, 1);
	});

	it("uses the cube on a problem track, with Solve with the tutor as the main action", () => {
		const practice = renderCourse(buildCourseView(problems, { version: 1, sections: { "1.1": { done: true } } }, [], "2026-11-09"));
		const s = slice(practice, 'class="rf-stage', "</section>");
		assert.match(s, /src="\/gym\/cube\.webp"[^>]*class="[^"]*rf-float/);
		assert.doesNotMatch(s, /book-closed/);
		assert.match(s, /<button[^>]*data-size="xl"[^>]*data-testid="course-start"[^>]*>Solve with the tutor/);
		assert.match(s, /Mark as solved/);
	});

	it("offers Continue lesson, large, once the next section has a session", () => {
		const chats = [{ id: "s1", title: "LA 1.2: Dot products", updatedAt: "2026-11-09T09:00:00.000Z" }];
		const started = renderCourse(buildCourseView(lessons, { version: 1, sections: { "1.1": { done: true }, "1.2": { chatIds: ["s1"] } } }, chats, "2026-11-09"));
		const s = slice(started, 'class="rf-stage', "</section>");
		assert.match(s, /<button[^>]*data-size="xl"[^>]*data-testid="course-continue"[^>]*>Continue lesson/);
		assert.match(s, /Start a new lesson/);
		assert.doesNotMatch(s, /data-testid="course-start"/);
	});

	it("says a finished track is finished instead of naming a next section", () => {
		const all: CourseProgress = { version: 1, sections: { "1.1": { done: true }, "1.2": { done: true }, "2.1": { done: true } } };
		const finished = renderCourse(buildCourseView(lessons, all, [], "2026-11-09"));
		const s = slice(finished, 'class="rf-stage', "</section>");
		assert.match(s, /You’ve finished the track\./);
		assert.match(s, /Every section done/);
		assert.doesNotMatch(s, /data-testid="course-start"/);
		assert.doesNotMatch(s, /Next in your track/);
	});

	it("asks for the takeaway on the stage when the section was finished from there", () => {
		const asked = renderCourse(view, { takeawayId: "1.1", takeawayInStage: true, onTakeaway: noop, onTakeawayEdit: noop });
		const s = slice(asked, 'class="rf-stage', "</section>");
		assert.match(s, /Marked as done/);
		assert.match(s, /1\.1 Vectors and spaces/);
		assert.match(s, /Your takeaway \(optional\)/);
		assert.match(s, /data-testid="takeaway-input"/);
		assert.doesNotMatch(s, /data-testid="course-start"/);
		assert.equal((asked.match(/data-testid="takeaway-input"/g) ?? []).length, 1, "the field is in one place only");
	});

	it("keeps the takeaway field under the row when it was ticked there", () => {
		const asked = renderCourse(view, { takeawayId: "1.1", onTakeaway: noop, onTakeawayEdit: noop });
		const s = slice(asked, 'class="rf-stage', "</section>");
		assert.doesNotMatch(s, /data-testid="takeaway-input"/);
		assert.match(slice(asked, 'data-testid="course-section-1.1"', "</li>"), /data-testid="takeaway-input"/);
	});
});

describe("under a track's stage", () => {
	const view = buildCourseView(lessons, firstDone, [], "2026-11-09");
	const html = renderCourse(view);

	it("draws the chapter strip: one mark per section, in the track's colour", () => {
		const strip = slice(html, 'data-testid="book-strip"', "</section>");
		assert.match(openTag(html, "book-strip"), /aria-label="1 of 3 sections done"/);
		assert.equal((strip.match(/data-state="/g) ?? []).length, 3);
		assert.match(strip, new RegExp(`data-state="done"[^>]*style="background:var\\(--gym-${trackColor("c-la01")}\\)"`));
		assert.equal((strip.match(/data-state="next"/g) ?? []).length, 1);
		assert.equal((strip.match(/data-chapter="/g) ?? []).length, 2);
	});

	it("puts the flashcards beside Due for review when reviews are due", () => {
		const due = slice(html, 'aria-label="Due for review"', "</section>");
		assert.match(due, /src="\/gym\/cards\.webp"/);
		assert.match(due, /data-testid="review-1\.1"/);
		assert.match(due, /Review Section 1\.1: Vectors and spaces/);
		assert.match(due, /Start review/);
	});

	it("leaves the review section and its flashcards out when nothing is due", () => {
		const fresh = renderCourse(buildCourseView(lessons, { version: 1, sections: {} }, [], "2026-11-09"));
		assert.doesNotMatch(fresh, /Due for review/);
		assert.doesNotMatch(fresh, /cards\.webp/);
	});

	it("gives each chapter a header with its number, title and count", () => {
		const first = slice(html, 'data-testid="course-chapter-1"', 'data-testid="course-chapter-2"');
		assert.match(first, /<summary[\s\S]*Vectors[\s\S]*1 of 2[\s\S]*<\/summary>/);
		assert.match(openTag(html, "course-chapter-1"), /^<details[^>]* open=""/, "the chapter with the next section is open");
		const second = slice(html, 'data-testid="course-chapter-2"', "</details>");
		assert.match(second, /0 of 1/);
		assert.doesNotMatch(openTag(html, "course-chapter-2"), / open=""/);
	});

	it("marks the next section's row and shows a finished one's takeaway in italics", () => {
		assert.match(openTag(html, "course-section-1.2"), /class="[^"]*\bbg-accent\b/);
		assert.doesNotMatch(openTag(html, "course-section-1.1"), /bg-accent/);
		assert.match(openTag(html, "takeaway-1.1"), /class="[^"]*\bitalic\b/);
		assert.match(html, /data-testid="takeaway-1\.1"[^>]*>“A vector is an arrow\.”/);
	});

	it("fills a finished section's tick in the track's colour", () => {
		const row = slice(html, 'data-testid="course-section-1.1"', "</li>");
		assert.match(row, /role="checkbox"[^>]*aria-checked="true"/);
		assert.match(row, new RegExp(`background:var\\(--gym-${trackColor("c-la01")}\\)`));
		const open = slice(html, 'data-testid="course-section-1.2"', "</li>");
		assert.match(open, /aria-checked="false"/);
		assert.doesNotMatch(open, /--gym-/);
	});

	it("keeps a designed track's summary, materials and options as plain sections", () => {
		assert.match(slice(html, 'aria-label="About this track"', "</section>"), /From vectors to the singular value decomposition\./);
		const materials = slice(html, 'aria-label="Materials"', "</section>");
		assert.match(materials, /data-testid="material-m1"/);
		assert.match(materials, /href="https:\/\/mml-book\.github\.io\/"/);
		const options = slice(html, 'aria-label="Track options"', "</section>");
		assert.match(options, /Change the plan/);
		assert.match(options, /Archive/);
		assert.match(options, /Delete track/);
	});
});

describe("the chapter strip", () => {
	it("says problems solved on a problem track and marks nothing next when it is finished", () => {
		const view = buildCourseView(problems, { version: 1, sections: { "1.1": { done: true }, "1.2": { done: true }, "1.3": { done: true } } }, [], "2026-11-09");
		const html = renderToStaticMarkup(<BookStrip chapters={view.chapters} nextId={null} color="coral" label="3 of 3 problems solved" />);
		assert.match(html, /aria-label="3 of 3 problems solved"/);
		assert.equal((html.match(/data-state="done"/g) ?? []).length, 3);
		assert.doesNotMatch(html, /data-state="next"/);
		assert.match(html, /background:var\(--gym-coral\)/);
	});
});
