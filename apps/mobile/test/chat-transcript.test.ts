import assert from "node:assert/strict";
import { test } from "node:test";
import type { TranscriptItem } from "@renfy/core/contract";
import { applyEvent, canAskNext, checkTally, fromView, pendingItem, visibleItems, withAnswer, withLearnerText } from "../components/chat/transcript.ts";
import { isGraded, mathToText, prepareMarkdown, finishLabel, setLabel, labelsFor } from "../components/chat/words.ts";

const at = "2026-11-12T10:00:00Z";
const question: TranscriptItem = {
	type: "question",
	id: "q1",
	tool: "probe",
	question: "Which is a vector?",
	options: [
		{ label: "A list of numbers", value: "a" },
		{ label: "A single number", value: "b" },
	],
	at,
};

test("streamed text builds one tutor item from deltas", () => {
	let s = fromView({ items: [], pending: null, running: false });
	s = withLearnerText(s, "l1", "Hello", at);
	assert.equal(s.running, true);
	s = applyEvent(s, { type: "status", status: "thinking" });
	s = applyEvent(s, { type: "text", itemId: "t1", delta: "Let us " });
	s = applyEvent(s, { type: "text", itemId: "t1", delta: "begin." });
	assert.equal(s.items.length, 2);
	const tutor = s.items[1]!;
	assert.equal(tutor.type === "tutor" && tutor.markdown, "Let us begin.");
	assert.equal(s.status, "writing");
});

test("an item event replaces one with the same id, otherwise appends", () => {
	let s = fromView({ items: [{ type: "tutor", id: "t1", markdown: "part", at }], pending: null, running: true });
	s = applyEvent(s, { type: "item", item: { type: "tutor", id: "t1", markdown: "whole", at } });
	assert.equal(s.items.length, 1);
	assert.equal(s.items[0]!.type === "tutor" && s.items[0]!.markdown, "whole");
	s = applyEvent(s, { type: "item", item: question });
	assert.equal(s.items.length, 2);
});

test("done sets the open question; the question leaves the transcript and sits in the dock", () => {
	let s = fromView({ items: [], pending: null, running: true });
	s = applyEvent(s, { type: "item", item: question });
	s = applyEvent(s, { type: "done", agent: "prober", pending: "q1" });
	assert.equal(s.running, false);
	assert.equal(pendingItem(s)?.id, "q1");
	assert.equal(visibleItems(s).length, 0);
});

test("answering shows the answer at once and starts the wait", () => {
	let s = fromView({ items: [question], pending: "q1", running: false });
	s = withAnswer(s, "q1", "a", { confidence: 2 });
	const q = s.items[0]!;
	assert.equal(q.type === "question" && q.answered?.answer, "a");
	assert.equal(s.pending, null);
	assert.equal(s.running, true);
	assert.equal(visibleItems(s).length, 1);
});

test("an error stops the wait and keeps the budget notice", () => {
	const notice = { title: "You've used this month's tutoring", body: "b", ask: "a" };
	let s = fromView({ items: [], pending: null, running: true });
	s = applyEvent(s, { type: "error", message: "Stopped", code: "budget_used", notice });
	assert.equal(s.running, false);
	assert.equal(s.error?.notice?.title, notice.title);
});

test("next problem is offered only after a conclusion with nothing open", () => {
	const concl: TranscriptItem = { type: "conclusion", id: "c1", outcome: "solved", verdict: "Well done", at };
	assert.equal(canAskNext({ items: [concl], pending: null, running: false }), true);
	assert.equal(canAskNext({ items: [concl], pending: null, running: true }), false);
	assert.equal(canAskNext({ items: [question], pending: "q1", running: false }), false);
	assert.equal(canAskNext({ items: [], pending: null, running: false }), false);
});

test("check tally counts graded answers only", () => {
	const graded = (id: string, correct: boolean): TranscriptItem => ({ ...question, id, answered: { answer: "a", correct } }) as TranscriptItem;
	const free: TranscriptItem = { ...question, id: "f", tool: "ask", answered: { answer: "x" } } as TranscriptItem;
	assert.deepEqual(checkTally([graded("a", true), graded("b", false), free, question]), { checks: 2, rightFirst: 1 });
});

test("math is shown as readable text, and fenced code is left alone", () => {
	assert.equal(prepareMarkdown("Take $x^2$ now."), "Take x² now.");
	assert.equal(prepareMarkdown("Length is $\\sqrt{3^2 + 4^2} = 5$."), "Length is √(3² + 4²) = 5.");
	assert.equal(prepareMarkdown("$\\frac{a}{b}$"), "(a)/(b)");
	assert.match(prepareMarkdown("$$a_i * b$$"), /\*\*a\\_i \\\* b\*\*/);
	assert.equal(prepareMarkdown("It costs $5 and $6."), "It costs $5 and $6.");
	assert.equal(mathToText("\\alpha \\cdot \\beta"), "α · β");
	const fenced = "```\nprice = $x$\n```";
	assert.equal(prepareMarkdown(fenced), fenced);
});

test("small word helpers", () => {
	assert.equal(isGraded("quiz"), true);
	assert.equal(isGraded("explain"), false);
	assert.equal(setLabel("2"), "Set 2 of 3");
	assert.equal(setLabel(undefined), null);
	assert.equal(finishLabel("lesson", false), "Finish section");
	assert.equal(finishLabel("review", false), "Finish review");
	assert.equal(finishLabel("free", false), null);
	assert.equal(labelsFor(question as Extract<TranscriptItem, { type: "question" }>, ["a", "z"]), "A list of numbers, z");
});
