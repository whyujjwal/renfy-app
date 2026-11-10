/**
 * The course designer page (Renfy platform, Task 8): the form, the working
 * view, the plan to review, a failed design, and the change-the-plan start.
 * Pure body rendered with SSR, same classic-JSX shim as render-courses.test.tsx.
 */
import React from "react";
(globalThis as Record<string, unknown>).React = React;

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { CourseDesignerBody, EMPTY_FORM, designUrl, phaseForDesign, type DesignerBodyProps, type DesignView } from "../components/course-designer.tsx";
import { parseCourseDefinition } from "../src/core/index.ts";

const noop = () => {};

const plan = parseCourseDefinition({
	id: "c-la-1234",
	code: "LA",
	title: "Linear Algebra for Machine Learning",
	summary: "Vectors, matrices and the ideas behind them.",
	origin: "designed",
	hoursPerWeek: 4,
	materials: [
		{ id: "mml", title: "Mathematics for Machine Learning", author: "Deisenroth", url: "https://mml-book.github.io/", kind: "book", free: true, why: "Free and written for learners." },
		{ id: "mit", title: "MIT 18.06", url: "https://ocw.mit.edu/18-06", kind: "course", free: false, why: "The classic lectures." },
	],
	sections: [
		{ id: "1.1", chapter: 1, chapterTitle: "Vectors", title: "Vectors and spaces", isIntro: false, words: 0, minutes: 120, materialId: "mml", where: "Chapter 2", objectives: ["Add vectors by hand"] },
		{ id: "1.2", chapter: 1, chapterTitle: "Vectors", title: "Matrices", isIntro: false, words: 0, minutes: 120, materialId: "mit", where: "Lecture 3", objectives: ["Multiply a matrix and a vector"] },
		{ id: "2.1", chapter: 2, chapterTitle: "Systems", title: "Elimination", isIntro: false, words: 0, minutes: 120, materialId: "mit", where: "Lecture 2", objectives: ["Solve a 3 by 3 system"] },
	],
});

function props(over: Partial<DesignerBodyProps> = {}): DesignerBodyProps {
	return {
		phase: "form",
		form: EMPTY_FORM,
		onForm: noop,
		onDesign: noop,
		design: null,
		existing: null,
		feedback: "",
		onFeedback: noop,
		showFeedback: false,
		onShowFeedback: noop,
		onRevise: noop,
		onAccept: noop,
		onCancel: noop,
		onStartOver: noop,
		busy: false,
		error: null,
		...over,
	};
}

const render = (over: Partial<DesignerBodyProps> = {}) => renderToStaticMarkup(<CourseDesignerBody {...props(over)} />);

describe("the course designer page", () => {
	it("the form asks the questions in plain words and has one main button", () => {
		const html = render();
		for (const text of [
			"What do you want to learn?",
			"Why? What do you want to be able to do?",
			"What do you already know?",
			"Hours a week",
			"Links or books you already have (optional)",
			"Design my track",
		]) assert.ok(html.includes(text), text);
		for (const h of ["2", "4", "6", "10"]) assert.ok(html.includes(`data-testid="hours-${h}"`), `hours ${h}`);
		assert.ok(html.includes("disabled"), "the button waits for a goal");
		assert.ok(!html.includes("Start this track"));
		assert.ok(html.includes("/gym/pencil.webp"), "the pencil sits beside the book");
		assert.ok(html.includes("/gym/book-closed-violet.webp"), "the violet closed book");
	});

	it("offers the ready-made shelf above the form", () => {
		const html = render();
		assert.match(html, /<a[^>]*href="\/tracks"[^>]*>Or start from a ready-made track<\/a>/);
		assert.ok(html.indexOf("Or start from a ready-made track") < html.indexOf("What do you want to learn?"));
	});

	it("shows a refusal from the server above the form", () => {
		const html = render({ error: "Choose a tutor model in Settings → AI first." });
		assert.ok(html.includes('role="alert"'));
		assert.ok(html.includes("Choose a tutor model in Settings → AI first."));
	});

	it("while working, shows the latest activity and a Cancel button", () => {
		const html = render({
			phase: "working",
			design: { id: "d-1", status: "running", activity: [{ at: "t", text: "Searching: free linear algebra textbook" }, { at: "t", text: "Reading: mml-book.github.io" }] },
		});
		assert.ok(html.includes("Searching: free linear algebra textbook"));
		assert.ok(html.includes("Reading: mml-book.github.io"));
		assert.ok(html.includes("Cancel"));
	});

	it("a ready plan shows materials with why, units, minutes, the weeks, and the three buttons", () => {
		const html = render({ phase: "review", design: { id: "d-1", status: "ready", activity: [], plan }, form: { ...EMPTY_FORM, hours: 4 } });
		for (const text of [
			"Linear Algebra for Machine Learning",
			"Mathematics for Machine Learning",
			"Free and written for learners.",
			"MIT 18.06",
			"Vectors and spaces",
			"Elimination",
			"about 6 hours of study",
			"about 2 weeks at 4 hours a week",
			"Start this track",
			"Change something",
			"Start over",
		]) assert.ok(html.includes(text), text);
		assert.ok(html.includes('href="https://mml-book.github.io/"'));
		assert.ok(html.includes('rel="noreferrer'));
	});

	it("Change something opens a feedback box", () => {
		const html = render({ phase: "review", design: { id: "d-1", status: "ready", activity: [], plan }, showFeedback: true, feedback: "Less theory" });
		assert.ok(html.includes("What should change?"));
		assert.ok(html.includes("Less theory"));
		assert.ok(html.includes("Update the plan"));
	});

	it("a failed design shows the message and Try again", () => {
		const html = render({ phase: "failed", design: { id: "d-1", status: "error", activity: [], error: "Renfy couldn't build a plan for this. Try again, or change what you asked for." } });
		assert.ok(html.includes("Renfy couldn&#x27;t build a plan") || html.includes("Renfy couldn't build a plan"));
		assert.ok(html.includes("Try again"));
	});

	it("changing a saved course opens with its plan and a feedback box, and saves rather than starts", () => {
		const html = render({ phase: "review", existing: plan, showFeedback: true });
		assert.ok(html.includes("Linear Algebra for Machine Learning"));
		assert.ok(html.includes("What should change?"));
		assert.ok(!html.includes("Start this track"));
		const ready = render({ phase: "review", existing: plan, design: { id: "d-2", status: "ready", activity: [], plan } });
		assert.ok(ready.includes("Save these changes"));
	});

	it("keeps to the house style: no all-caps labels or middle-dot strings", () => {
		const html = render({ phase: "review", design: { id: "d-1", status: "ready", activity: [], plan } });
		assert.ok(!html.includes("uppercase"));
		assert.ok(!html.includes(" · "));
	});

	it("the working view says you can leave and come back", () => {
		const html = render({ phase: "working", design: { id: "d-1", status: "running", activity: [] } });
		assert.ok(html.includes("You can leave this page and come back"));
	});
});

describe("resuming a design from its record", () => {
	const view = (status: DesignView["status"]): DesignView => ({ id: "d-1", status, activity: [], ...(status === "ready" ? { plan } : {}), ...(status === "error" ? { error: "Your AI provider is busy." } : {}) });
	it("running resumes the working view, ready the plan, error the failure", () => {
		assert.equal(phaseForDesign(view("running"), null), "working");
		assert.equal(phaseForDesign(view("ready"), null), "review");
		assert.equal(phaseForDesign(view("error"), null), "failed");
		assert.equal(phaseForDesign(null, null), "form");
		assert.equal(phaseForDesign(null, plan), "review");
		assert.equal(phaseForDesign(view("cancelled"), null), "form");
		assert.equal(phaseForDesign(view("accepted"), plan), "review");
		const running = render({ phase: phaseForDesign(view("running"), null), design: view("running") });
		assert.ok(running.includes("Designing your track") && running.includes("Cancel"));
		const ready = render({ phase: phaseForDesign(view("ready"), null), design: view("ready") });
		assert.ok(ready.includes("Start this track"));
		const failed = render({ phase: phaseForDesign(view("error"), null), design: view("error") });
		assert.ok(failed.includes("Your AI provider is busy.") && failed.includes("Try again"));
	});
	it("a poll that cannot find the design shows a plain error with Start over", () => {
		const html = render({ phase: "failed", design: view("running"), error: "Renfy lost track of this design. Start over." });
		assert.ok(html.includes("Renfy lost track of this design. Start over."));
		assert.ok(html.includes("Start over"));
	});
	it("designUrl puts the design in the address and keeps revise", () => {
		assert.equal(designUrl("d-1", null), "/tracks/new?design=d-1");
		assert.equal(designUrl("d-1", "c-x"), "/tracks/new?revise=c-x&design=d-1");
		assert.equal(designUrl(null, "c-x"), "/tracks/new?revise=c-x");
		assert.equal(designUrl(null, null), "/tracks/new");
	});
});
