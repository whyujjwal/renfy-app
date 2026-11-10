/**
 * The lesson bar (Renfy mind gym): the row under a session's top bar that
 * names the track and section, shows the day's sets, and finishes the
 * section. The pure view rendered with SSR (classic-JSX shim as
 * render-cards.test.tsx).
 */
import React from "react";
(globalThis as Record<string, unknown>).React = React;

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { justDone, LessonBarView } from "../components/lesson-bar.tsx";
import type { LessonLink } from "../src/core/index.ts";

const lesson: LessonLink = {
	track: { id: "d2l", title: "Dive into Deep Learning", unit: "section" },
	section: { id: "4.1", label: "Section 4.1: Softmax Regression", title: "Softmax Regression", done: false, kind: "lesson" },
	role: "lesson",
	workout: { index: 1, states: ["done", "now", "next"] },
	next: { label: "Practise Section 4.1: Softmax Regression", href: null, action: "practice", courseId: "d2l", sectionId: "4.1" },
};
const finished: LessonLink = { ...lesson, section: { ...lesson.section, done: true }, workout: { index: 1, states: ["done", "done", "now"] } };

const problem: LessonLink = {
	track: { id: "imp-dsa001", title: "DSA sheet", unit: "problem" },
	section: { id: "1.1", label: "Problem 1.1: Two Sum", title: "Two Sum", done: false, kind: "problem" },
	role: "lesson",
	workout: null,
	next: null,
};

const review: LessonLink = {
	track: { id: "d2l", title: "Dive into Deep Learning", unit: "section" },
	section: { id: "2.1", label: "Section 2.1: Data Manipulation", title: "Data Manipulation", done: true, kind: "lesson" },
	role: "review",
	workout: { index: 0, states: ["now", "next", "next"] },
	next: { label: "Section 4.1: Softmax Regression", href: "/chat/chat_open", action: null, courseId: "d2l", sectionId: "4.1" },
};

const practice: LessonLink = { ...finished, role: "practice", workout: { index: 2, states: ["done", "done", "now"] }, next: null };

const render = (props: Parameters<typeof LessonBarView>[0]) => renderToStaticMarkup(<LessonBarView {...props} />);
/** The classes of the element with this test id. */
const classOf = (html: string, testId: string) => new RegExp(`data-testid="${testId}"[^>]*class="([^"]*)"|class="([^"]*)"[^>]*data-testid="${testId}"`).exec(html)?.slice(1).find(Boolean) ?? "";

describe("lesson bar", () => {
	it("names the track and section of a lesson and offers to finish it", () => {
		const html = render({ link: lesson });
		assert.match(html, /data-testid="lesson-bar"/);
		assert.match(html, /data-equipment="book"/);
		assert.match(html, /<a[^>]*href="\/tracks\/d2l"[^>]*>Dive into Deep Learning<\/a>/);
		assert.match(html, /data-testid="lesson-section"[^>]*>Section 4\.1: Softmax Regression</);
		assert.match(html, /data-testid="lesson-finish"[^>]*>(<svg[^>]*>.*?<\/svg>)Finish section<\/button>/);
		// Not finished yet: no "Finished", no next step, no way back needed.
		assert.doesNotMatch(html, /data-testid="lesson-done"/);
		assert.doesNotMatch(html, /data-testid="lesson-next"/);
		assert.doesNotMatch(html, /Back to today/);
	});

	it("shows where the session sits in today's workout", () => {
		const html = render({ link: lesson });
		assert.match(html, /data-testid="lesson-sets"/);
		assert.match(html, /Set 2 of 3/);
		// One mark per set: the warm-up is done, this session is the second, practice is still to do.
		const marks = [...html.matchAll(/data-mark="(\w+)" class="([^"]*)"/g)];
		assert.deepEqual(marks.map((m) => m[1]), ["done", "this", "todo"]);
		assert.match(marks[0]![2]!, /bg-success/);
		assert.match(marks[1]![2]!, /bg-primary/);
		assert.match(marks[2]![2]!, /bg-secondary/);
		// Hidden while the bar is narrow (a phone, or a small window with the sidebar open).
		assert.match(classOf(html, "lesson-sets"), /(^| )hidden .*@2xl:flex( |$)/);
		assert.doesNotMatch(render({ link: problem }), /data-testid="lesson-sets"/);
	});

	it("does not show the takeaway step until it is asked for", () => {
		const html = render({ link: lesson });
		assert.doesNotMatch(html, /data-testid="lesson-takeaway"/);
		assert.doesNotMatch(html, /One line you want to remember/);
	});

	it("asks for the optional takeaway in place of the button", () => {
		const html = render({ link: lesson, asking: true });
		assert.match(html, /data-testid="lesson-takeaway"/);
		assert.match(html, /<input[^>]*placeholder="One line you want to remember \(optional\)"/);
		assert.match(html, /<input[^>]*maxLength="500"/);
		assert.match(html, /<button[^>]*type="submit"[^>]*>Save<\/button>/);
		assert.match(html, /<button[^>]*type="button"[^>]*>Skip<\/button>/);
		assert.doesNotMatch(html, /data-testid="lesson-finish"/);
		// The track and section stay beside it (they give way on a phone).
		assert.match(html, /Section 4\.1: Softmax Regression/);
	});

	it("says when the tick was not saved and keeps the field", () => {
		const html = render({ link: lesson, asking: true, error: "That tick wasn’t saved. Try again." });
		assert.match(html, /<p role="alert"[^>]*text-destructive[^>]*>That tick wasn’t saved\. Try again\.<\/p>/);
		assert.match(html, /data-testid="lesson-takeaway"/);
	});

	it("offers practice once the section is finished", () => {
		const html = render({ link: finished });
		assert.match(html, /data-testid="lesson-done"[^>]*text-success[^>]*>(<svg[^>]*>.*?<\/svg>)<span[^>]*>Finished<\/span><\/span>/);
		assert.match(html, /<button[^>]*data-testid="lesson-next"[^>]*>.*?Practise this.*?<svg/);
		assert.doesNotMatch(html, /data-testid="lesson-finish"/);
		assert.doesNotMatch(html, /Back to today/);
		// A takeaway step left open has nothing to ask once the section is done.
		assert.doesNotMatch(render({ link: finished, asking: true }), /data-testid="lesson-takeaway"/);
	});

	it("names the section to practise when it is another one", () => {
		const html = render({ link: { ...finished, next: { ...lesson.next!, label: "Practise Section 3.7: Weight Decay", sectionId: "3.7" } } });
		assert.match(html, /data-testid="lesson-next"[^>]*>.*?Practise Section 3\.7: Weight Decay/);
		assert.doesNotMatch(html, /Practise this/);
	});

	it("says it is starting while the practice session is made, and why when it fails", () => {
		const starting = render({ link: finished, starting: true });
		assert.match(starting, /<button[^>]*disabled=""[^>]*data-testid="lesson-next"[^>]*>Starting…<\/button>|<button[^>]*data-testid="lesson-next"[^>]*disabled=""[^>]*>Starting…<\/button>/);
		const failed = render({ link: finished, error: "Couldn’t start the session. Try again." });
		assert.match(failed, /role="alert"[^>]*>Couldn’t start the session\. Try again\./);
		assert.match(failed, /Practise this/);
	});

	it("points back to Today when a finished section has nothing next", () => {
		const html = render({ link: { ...finished, next: null } });
		assert.match(html, /data-testid="lesson-done"/);
		assert.match(html, /<a[^>]*href="\/"[^>]*>Back to today<\/a>/);
		assert.doesNotMatch(html, /data-testid="lesson-next"/);
	});

	it("gives a review session the flashcards, the way back and the lesson that is next", () => {
		const html = render({ link: review });
		assert.match(html, /data-role="review"/);
		assert.match(html, /data-equipment="cards"/);
		assert.match(html, /Set 1 of 3/);
		assert.match(html, /<a[^>]*href="\/"[^>]*>Back to today<\/a>/);
		assert.match(html, /<a[^>]*href="\/chat\/chat_open"[^>]*data-testid="lesson-next"|<a[^>]*data-testid="lesson-next"[^>]*href="\/chat\/chat_open"/);
		assert.match(html, /Next: Section 4\.1: Softmax Regression/);
		// A review is not ticked from here.
		assert.doesNotMatch(html, /data-testid="lesson-finish"/);
		assert.doesNotMatch(html, /data-testid="lesson-done"/);
	});

	it("gives a practice session the dumbbell and only the way back", () => {
		const html = render({ link: practice });
		assert.match(html, /data-equipment="dumbbell"/);
		assert.match(html, /Set 3 of 3/);
		assert.match(html, /Back to today/);
		assert.doesNotMatch(html, /data-testid="lesson-finish"/);
		assert.doesNotMatch(html, /data-testid="lesson-done"/);
		assert.doesNotMatch(html, /data-testid="lesson-next"/);
	});

	it("uses problem wording on a problem track", () => {
		const html = render({ link: problem });
		assert.match(html, /data-equipment="cube"/);
		assert.match(html, /href="\/tracks\/imp-dsa001"/);
		assert.match(html, /Problem 1\.1: Two Sum/);
		assert.match(html, /data-testid="lesson-finish"[^>]*>(<svg[^>]*>.*?<\/svg>)Mark as solved<\/button>/);
		assert.doesNotMatch(html, /Finish section/);
		const solved = render({ link: { ...problem, section: { ...problem.section, done: true } } });
		assert.match(solved, /data-testid="lesson-done"[^>]*>(<svg[^>]*>.*?<\/svg>)<span[^>]*>Solved<\/span><\/span>/);
		assert.doesNotMatch(solved, /Finished/);
	});

	it("renders nothing for a null link (a session of no section, or still loading)", () => {
		assert.equal(render({ link: null }), "");
		assert.equal(render({ link: null, asking: true, error: "That tick wasn’t saved. Try again." }), "");
	});

	it("gives a review and a practice session a button that only opens the finish panel", () => {
		// A review's button is its own (it asks the helper how it went): see lesson-bar-review.test.tsx.
		assert.match(render({ link: review }), /data-testid="lesson-finish-review"[^>]*>(<svg[^>]*>.*?<\/svg>)Finish review<\/button>/);
		assert.doesNotMatch(render({ link: review }), /lesson-finish-set/);
		const p = render({ link: practice });
		assert.match(p, /data-testid="lesson-finish-set"[^>]*>(<svg[^>]*>.*?<\/svg>)Finish practice<\/button>/);
		// A lesson has its own finish; nothing else about its bar changes.
		assert.doesNotMatch(render({ link: lesson }), /lesson-finish-set/);
		assert.doesNotMatch(render({ link: finished }), /lesson-finish-set/);
	});

	it("reads a link as it will be once the set is done, for the panel's first moment", () => {
		const d = justDone(lesson);
		assert.equal(d.section.done, true);
		assert.deepEqual(d.workout, { index: 1, states: ["done", "done", "next"] });
		assert.equal(d.next, lesson.next);
		// A review's section was already done; only its place in the workout changes.
		assert.deepEqual(justDone(review).workout, { index: 0, states: ["done", "next", "next"] });
		assert.equal(justDone(problem).workout, null);
		// The last set done leaves nothing next: Workout complete.
		const last = justDone({ ...practice, workout: { index: 2, states: ["done", "done", "now"] } });
		assert.deepEqual(last.workout?.states, ["done", "done", "done"]);
	});
});
