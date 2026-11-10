/**
 * The courses pages (Renfy platform, Task 4): the courses list with the
 * ready-made library, a designed course's page with its materials and
 * course options, the D2L book track (never deletable), and the sidebar's
 * Courses row. Pure bodies rendered with SSR, same classic-JSX shim as
 * render-cards.test.tsx.
 */
import React from "react";
(globalThis as Record<string, unknown>).React = React;

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { CourseBody } from "../components/course-view.tsx";
import { CoursesBody } from "../components/courses-view.tsx";
import { MainNav } from "../components/sidebar.tsx";
import {
	buildCourseView,
	d2lCourse,
	EMPTY_COURSE_PROGRESS,
	type CourseProgress,
	parseCourseDefinition,
	parseCourseSections,
	type CourseView,
} from "../src/core/index.ts";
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

function renderList(courses: CourseSummary[]) {
	return renderToStaticMarkup(<CoursesBody courses={courses} library={library} busyId={null} error={null} onAdd={noop} onRestore={noop} />);
}

describe("courses page", () => {
	it("lists your courses, the ready-made ones and the way to add one", () => {
		const html = renderList([summary({}), summary({ id: "d2l", code: "D2L", title: "Dive into Deep Learning", origin: "book", nextTitle: "Data Manipulation" })]);
		assert.match(html, /data-testid="course-row-c-la01"/);
		assert.match(html, /Linear Algebra for Machine Learning/);
		assert.match(html, /Next: Matrices/);
		assert.match(html, /href="\/tracks\/c-la01"/);
		assert.match(html, /href="\/tracks\/new"/);
		assert.match(html, /Add a track/);
		assert.match(html, /Ready-made tracks/);
		assert.match(html, /189 sections, <span[^>]*>about 60 hours of material</);
	});

	it("keeps archived courses apart, ready to bring back", () => {
		const html = renderList([summary({}), summary({ id: "c-old1", title: "Old Statistics", archived: true })]);
		const archivedAt = html.indexOf('data-testid="archived-courses"');
		assert.ok(archivedAt > 0);
		assert.ok(html.indexOf("Old Statistics") > archivedAt, "the archived course sits under Archived");
		assert.match(html, /Bring back/);
	});

	it("links to the list importer beside Add a track", () => {
		const html = renderList([summary({})]);
		assert.match(html, /href="\/tracks\/import"[^>]*>[^<]*Import a list/);
		assert.match(html, /href="\/tracks\/new"/);
	});

	it("invites you to add a first course when there are none", () => {
		const html = renderList([]);
		assert.match(html, /No tracks yet/);
		assert.match(html, /href="\/tracks\/new"/);
	});
});

const designed = parseCourseDefinition({
	id: "c-la01",
	code: "LA",
	title: "Linear Algebra for Machine Learning",
	origin: "designed",
	summary: "From vectors to the singular value decomposition.",
	materials: [{ id: "m1", title: "Mathematics for Machine Learning", author: "Deisenroth, Faisal and Ong", url: "https://mml-book.github.io/", kind: "book", free: true, why: "Free, and written for machine learning." }],
	sections: [{ id: "1.1", chapter: 1, chapterTitle: "Vectors", title: "Vectors", isIntro: false, url: "https://mml-book.github.io/", words: 0, minutes: 40, materialId: "m1" }],
});

function renderCourse(view: CourseView, extra: Partial<Parameters<typeof CourseBody>[0]> = {}) {
	return renderToStaticMarkup(
		<CourseBody view={view} today="2026-11-09" busyId={null} error={null} onToggle={noop} onStart={noop} onOpen={noop} onReview={noop} onEdit={noop} onDelete={noop} {...extra} />,
	);
}

describe("course page", () => {
	it("shows a designed course's materials and lets you change the plan", () => {
		const html = renderCourse(buildCourseView(designed, EMPTY_COURSE_PROGRESS, [], "2026-11-09"));
		assert.match(html, /From vectors to the singular value decomposition\./);
		assert.match(html, /Materials/);
		assert.match(html, /Mathematics for Machine Learning/);
		assert.match(html, /Free, and written for machine learning\./);
		assert.match(html, /href="\/tracks\/new\?revise=c-la01"/);
		assert.match(html, /Change the plan/);
		assert.match(html, /Rename/);
		assert.match(html, /Delete track/);
		assert.match(html, /Next in your track/);
	});

	it("never offers to delete or rename the D2L book track", () => {
		const sections = parseCourseSections([
			{ id: "2.1", chapter: 2, chapterTitle: "Preliminaries", title: "Data Manipulation", isIntro: false, framework: "PyTorch", file: "/b/02.01.md", url: "https://d2l.ai/x.html", words: 2000 },
		]);
		const html = renderCourse(buildCourseView(d2lCourse(sections), EMPTY_COURSE_PROGRESS, [], "2026-11-09"));
		assert.doesNotMatch(html, /Delete track/);
		assert.doesNotMatch(html, /Rename/);
		assert.doesNotMatch(html, /Change the plan/);
		assert.match(html, /Archive/);
		assert.match(html, /Next in the book/);
	});
});

const practice = parseCourseDefinition({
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

const solvedFirst: CourseProgress = {
	version: 1,
	sections: { "1.1": { done: true, doneAt: "2026-11-08T10:00:00.000Z", takeaway: "Look the complement up in a hash map." } },
};

describe("practice track page", () => {
	const html = renderCourse(buildCourseView(practice, solvedFirst, [], "2026-11-09"));

	it("reads as problems to solve, with the next problem to the fore", () => {
		assert.match(html, /1 of 3 problems solved/);
		assert.match(html, /Next problem/);
		assert.doesNotMatch(html, /Next in your track/);
		assert.match(html, /Merge Intervals/);
		assert.match(html, /Solve with the tutor/);
		assert.match(html, /Mark as solved/);
		assert.match(html, /<a[^>]*href="https:\/\/leetcode\.com\/problems\/merge-intervals\/"[^>]*target="_blank"[^>]*>[^<]*Open problem/);
		assert.match(html, /aria-label="Units"/);
		assert.doesNotMatch(html, /chapter 1/);
	});

	it("gives each problem row a difficulty chip, an Open problem link and a solved tick", () => {
		assert.match(html, /data-testid="difficulty-1\.1"[^>]*>Easy</);
		assert.match(html, /data-testid="difficulty-1\.2"[^>]*>Medium</);
		assert.match(html, /data-testid="difficulty-1\.3"[^>]*>Hard</);
		assert.match(html, /aria-label="Problem 1\.1: Two Sum: solved"/);
		assert.match(html, /aria-label="Problem 1\.2: Merge Intervals: not solved yet"/);
		assert.match(html, /Open problem/);
		assert.match(html, />Solve</);
	});

	it("offers Continue instead of Solve with the tutor once a session exists", () => {
		const chats = [{ id: "s1", title: "SS 1.2: Merge Intervals", updatedAt: "2026-11-09T09:00:00.000Z" }];
		const started = renderCourse(buildCourseView(practice, { version: 1, sections: { "1.1": { done: true }, "1.2": { chatIds: ["s1"] } } }, chats, "2026-11-09"));
		assert.match(started, /data-testid="course-continue"[^>]*>Continue</);
	});

	it("shows a takeaway under its problem, with a way to edit it", () => {
		assert.match(html, /data-testid="takeaway-1\.1"[^>]*>[^<]*Look the complement up in a hash map\./);
		assert.match(html, /data-testid="edit-takeaway-1\.1"/);
		assert.doesNotMatch(html, /data-testid="takeaway-1\.2"/);
	});

	it("opens the takeaway field under the section that was just finished", () => {
		const open = renderCourse(buildCourseView(practice, solvedFirst, [], "2026-11-09"), { takeawayId: "1.2", onTakeaway: noop, onTakeawayEdit: noop });
		assert.match(open, /Your takeaway \(optional\)/);
		assert.match(open, /One line you want to remember\./);
		assert.match(open, />Save</);
		assert.match(open, />Skip</);
	});

	it("fills the field with the old takeaway when editing it", () => {
		const open = renderCourse(buildCourseView(practice, solvedFirst, [], "2026-11-09"), { takeawayId: "1.1", onTakeaway: noop, onTakeawayEdit: noop });
		assert.match(open, /value="Look the complement up in a hash map\."/);
	});

	it("shows takeaways on lesson tracks too, and keeps lesson wording", () => {
		const lessons = renderCourse(
			buildCourseView(designed, { version: 1, sections: { "1.1": { done: true, takeaway: "A vector is an arrow." } } }, [], "2026-11-09"),
		);
		assert.match(lessons, /A vector is an arrow\./);
		assert.doesNotMatch(lessons, /problems? solved/);
	});
});

describe("sidebar", () => {
	it("has a Tracks row that lights up on any course page", () => {
		const html = renderToStaticMarkup(<MainNav pathname="/tracks/c-la01" />);
		assert.match(html, /data-testid="open-tracks"[^>]*aria-current="page"|aria-current="page"[^>]*data-testid="open-tracks"/);
		assert.match(html, /href="\/tracks"/);
		assert.doesNotMatch(html, /D2L course/);
	});

	it("has a Progress row after Tracks that lights up on /progress", () => {
		const html = renderToStaticMarkup(<MainNav pathname="/progress" />);
		assert.match(html, /data-testid="open-progress"[^>]*aria-current="page"|aria-current="page"[^>]*data-testid="open-progress"/);
		assert.match(html, /href="\/progress"/);
		assert.ok(html.indexOf('open-tracks') < html.indexOf('open-progress'));
		assert.doesNotMatch(renderToStaticMarkup(<MainNav pathname="/" />), /open-progress"[^>]*aria-current/);
	});
});

describe("old course addresses", () => {
	it("redirect to the tracks pages", async () => {
		const { default: config } = await import("../next.config.ts");
		const rules = (await config.redirects?.()) ?? [];
		const toTracks = rules.find((r) => r.source === "/courses/:path*");
		assert.equal(toTracks?.destination, "/tracks/:path*");
		assert.equal(rules.find((r) => r.source === "/courses")?.destination, "/tracks");
		assert.equal(rules.find((r) => r.source === "/course")?.destination, "/tracks/d2l");
		assert.ok(rules.every((r) => r.permanent === false));
	});
});
