import { describe, expect, it } from "vitest";
import { answerWords, applyStreamEvent, betweenProblems, pendingOf, setPosition, upsertItem, withLearnerInput, type QuestionItem } from "@/components/chat/state";
import type { TranscriptItem } from "@/components/chat/types";

const at = "2026-11-12T10:00:00.000Z";
const tutor = (id: string, markdown: string): TranscriptItem => ({ type: "tutor", id, markdown, at });
const question = (over: Partial<QuestionItem> = {}): QuestionItem => ({
	type: "question",
	id: "q1",
	tool: "quiz",
	stage: "check",
	question: "Which is right?",
	options: [
		{ label: "Option A", value: "a" },
		{ label: "Option B", value: "b" },
	],
	at,
	...over,
});

describe("applyStreamEvent", () => {
	it("starts a tutor item from the first text delta and grows it", () => {
		let items: TranscriptItem[] = [];
		items = applyStreamEvent(items, { type: "text", itemId: "t1", delta: "Hello" }, at);
		items = applyStreamEvent(items, { type: "text", itemId: "t1", delta: " there" }, at);
		expect(items).toEqual([tutor("t1", "Hello there")]);
	});

	it("keeps separate items apart", () => {
		let items: TranscriptItem[] = [];
		items = applyStreamEvent(items, { type: "text", itemId: "t1", delta: "One" }, at);
		items = applyStreamEvent(items, { type: "text", itemId: "t2", delta: "Two" }, at);
		expect(items.map((i) => i.id)).toEqual(["t1", "t2"]);
	});

	it("inserts an item event, and replaces the streamed text when the final item arrives", () => {
		let items: TranscriptItem[] = [tutor("t1", "Hel")];
		items = applyStreamEvent(items, { type: "item", item: tutor("t1", "Hello, whole") });
		expect(items).toEqual([tutor("t1", "Hello, whole")]);
		items = applyStreamEvent(items, { type: "item", item: question() });
		expect(items).toHaveLength(2);
	});

	it("leaves the list alone for status, done and error", () => {
		const items: TranscriptItem[] = [tutor("t1", "x")];
		expect(applyStreamEvent(items, { type: "status", status: "thinking" })).toBe(items);
		expect(applyStreamEvent(items, { type: "done", agent: "teacher", pending: null })).toBe(items);
		expect(applyStreamEvent(items, { type: "error", message: "no" })).toBe(items);
	});
});

describe("withLearnerInput", () => {
	it("adds the learner's text straight away", () => {
		const items = withLearnerInput([], { type: "text", text: "Why?" }, "local-1", at);
		expect(items).toEqual([{ type: "learner", id: "local-1", text: "Why?", at }]);
	});

	it("adds thinking as its own kind", () => {
		expect(withLearnerInput([], { type: "thinking", text: "I try 2" }, "local-2", at)[0]?.type).toBe("thinking");
	});

	it("marks a question answered without revealing anything", () => {
		const items = withLearnerInput([question()], { type: "answer", toolUseId: "q1", answer: "a", confidence: 2 }, "x", at);
		const q = items[0] as QuestionItem;
		expect(q.answered).toEqual({ answer: "a", confidence: 2 });
		expect(q.answered?.correct).toBeUndefined();
		expect(q.answered?.correctAnswer).toBeUndefined();
	});

	it("changes nothing for start and next", () => {
		const items: TranscriptItem[] = [tutor("t", "x")];
		expect(withLearnerInput(items, { type: "start" }, "x", at)).toEqual(items);
		expect(withLearnerInput(items, { type: "next" }, "x", at)).toEqual(items);
	});
});

describe("answerWords", () => {
	it("uses the option labels", () => {
		const q = question({ answered: { answer: ["a", "b"] }, multiSelect: true });
		expect(answerWords(q)).toBe("Option A, Option B");
	});
	it("says so when the learner did not know", () => {
		expect(answerWords(question({ answered: { answer: "", dontKnow: true } }))).toBe("I don't know");
	});
	it("passes free text through", () => {
		expect(answerWords(question({ options: undefined, answered: { answer: "my words" } }))).toBe("my words");
	});
});

describe("small helpers", () => {
	it("finds the pending item", () => {
		const items = [tutor("t1", "x"), question()];
		expect(pendingOf(items, "q1")?.id).toBe("q1");
		expect(pendingOf(items, null)).toBeNull();
		expect(pendingOf(items, "gone")).toBeNull();
	});
	it("upsert keeps order", () => {
		const items = upsertItem([tutor("a", "1"), tutor("b", "2")], tutor("a", "new"));
		expect(items.map((i) => i.id)).toEqual(["a", "b"]);
	});
	it("knows practice is between problems", () => {
		const c: TranscriptItem = { type: "conclusion", id: "c", outcome: "solved", verdict: "Good", at };
		const p: TranscriptItem = { type: "problem", id: "p", statement: "x", mode: "recall", at, open: false };
		expect(betweenProblems([p, c])).toBe(true);
		expect(betweenProblems([p, c, tutor("a", "well done")])).toBe(true);
		expect(betweenProblems([p, c, { ...p, id: "p2", open: true }])).toBe(false);
		expect(betweenProblems([p])).toBe(false);
		expect(betweenProblems([])).toBe(false);
	});
});

describe("setPosition", () => {
	const sec = (id: string) => ({ section: { id } }) as never;
	const today = {
		workout: {
			warmup: { items: [{ courseId: "t1", section: { id: "S1" } }] },
			main: { courseId: "t1", section: { id: "S2" } },
			cooldown: { courseId: "t1", section: { id: "S2" } },
		},
	} as never;
	void sec;
	const section = (key: string) => ({ trackId: "t1", trackTitle: "T", key, title: "x", kind: "lesson" as const, done: false });
	it("finds the set a chat came from", () => {
		expect(setPosition({ purpose: "review", section: section("S1") }, today)).toBe(1);
		expect(setPosition({ purpose: "lesson", section: section("S2") }, today)).toBe(2);
		expect(setPosition({ purpose: "workout", section: section("S2") }, today)).toBe(3);
	});
	it("says nothing when the chat is not one of today's sets", () => {
		expect(setPosition({ purpose: "lesson", section: section("S9") }, today)).toBeNull();
		expect(setPosition({ purpose: "free", section: null }, today)).toBeNull();
		expect(setPosition({ purpose: "lesson", section: section("S2") }, undefined)).toBeNull();
	});
});
