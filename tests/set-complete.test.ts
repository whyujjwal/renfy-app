/**
 * "Set complete" (Renfy coach): the words of the finish panel, and the facts
 * the lesson API adds for it. Pure functions.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { checkStats, lessonFacts, type FactMessage } from "../src/core/lesson-facts.ts";
import { setCompleteButtons, setCompleteWords, statsSentence, whenPhrase, type SetFacts } from "../src/core/set-complete.ts";
import { applyCourseUpdate, buildCourseView, EMPTY_COURSE_PROGRESS, parseCourseDefinition } from "../src/core/course.ts";
import { localDay } from "../src/core/study.ts";
import { newAnswerResult } from "../src/core/native-messages.ts";
import { buildAnswer, dismissedAnswer, type QuestionData } from "../src/core/question-core.ts";

const TODAY = "2026-11-10"; // a Tuesday
const base: SetFacts = { role: "lesson", problem: false, label: "Section 4.1: Softmax Regression", today: TODAY, workoutDone: false };

describe("when a thing comes back, in words", () => {
	it("says today, tomorrow, in a few days, or the weekday and date", () => {
		assert.equal(whenPhrase("2026-11-10", TODAY), "today");
		assert.equal(whenPhrase("2026-11-09", TODAY), "today");
		assert.equal(whenPhrase("2026-11-11", TODAY), "tomorrow");
		assert.equal(whenPhrase("2026-11-13", TODAY), "in 3 days");
		assert.equal(whenPhrase("2026-11-23", TODAY), "in 13 days");
		assert.equal(whenPhrase("2026-11-24", TODAY), "on Tuesday 24 November");
		assert.equal(whenPhrase("2026-12-04", TODAY), "on Friday 4 December");
	});
});

describe("the numbers sentence", () => {
	it("joins minutes and checks, and gives the right-first-time count with the checks", () => {
		assert.equal(statsSentence({ minutes: 18, checks: 5, rightFirst: 4 }), "About 18 minutes and 5 checks, 4 right first time.");
	});
	it("uses the singular and never says zero", () => {
		assert.equal(statsSentence({ minutes: 1, checks: 1, rightFirst: 1 }), "About 1 minute and 1 check, 1 right first time.");
		assert.equal(statsSentence({ minutes: 18, checks: 0, rightFirst: 0 }), "About 18 minutes.");
		assert.equal(statsSentence({ minutes: 0, checks: 3, rightFirst: 2 }), "3 checks, 2 right first time.");
		assert.equal(statsSentence({ minutes: null, checks: 5, rightFirst: 0 }), "5 checks, 0 right first time.");
		assert.equal(statsSentence({ minutes: 0.4, checks: 0 }), null);
		assert.equal(statsSentence({}), null);
	});
	it("turns long times into hours, as the Progress page does", () => {
		assert.equal(statsSentence({ minutes: 75, checks: 0 }), "About 1 hour 15 minutes.");
	});
	it("never claims more right than checks", () => {
		assert.equal(statsSentence({ minutes: null, checks: 2, rightFirst: 9 }), "2 checks, 2 right first time.");
	});
});

describe("the sentences for each kind of set", () => {
	it("a lesson: finished, and it comes back tomorrow unless the date is known", () => {
		const w = setCompleteWords(base);
		assert.equal(w.title, "Set complete");
		assert.deepEqual(w.sentences, ["You finished Section 4.1: Softmax Regression. It comes back for a short review tomorrow, before it fades."]);
		assert.match(setCompleteWords({ ...base, nextReviewOn: "2026-11-13" }).sentences[0]!, /comes back for a short review in 3 days, before it fades\.$/);
	});
	it("a problem: solved, and it comes back to solve again", () => {
		const w = setCompleteWords({ ...base, problem: true, label: "Problem 1.1: Two Sum" });
		assert.deepEqual(w.sentences, ["You solved Problem 1.1: Two Sum. It comes back to solve again tomorrow."]);
	});
	it("a review: fresh again, with the next date in words when it is known", () => {
		const r: SetFacts = { ...base, role: "review", label: "Section 3: Linear Algebra" };
		assert.deepEqual(setCompleteWords(r).sentences, ["Section 3: Linear Algebra is fresh again."]);
		assert.deepEqual(setCompleteWords({ ...r, nextReviewOn: "2026-11-13" }).sentences, ["Section 3: Linear Algebra is fresh again. It comes back in 3 days."]);
		assert.match(setCompleteWords({ ...r, nextReviewOn: "2026-11-27" }).sentences[0]!, /It comes back on Friday 27 November\.$/);
	});
	it("practice: done on the section", () => {
		assert.deepEqual(setCompleteWords({ ...base, role: "practice" }).sentences, ["Practice done on Section 4.1: Softmax Regression."]);
	});
	it("adds the numbers after the main sentence, and leaves them out with no data", () => {
		const w = setCompleteWords({ ...base, minutes: 18, checks: 5, rightFirst: 4 });
		assert.equal(w.sentences.length, 2);
		assert.equal(w.sentences[1], "About 18 minutes and 5 checks, 4 right first time.");
		assert.equal(setCompleteWords({ ...base, minutes: null, checks: 0 }).sentences.length, 1);
	});
	it("the very first finished section adds the first-ever line, last, and only for a lesson", () => {
		const w = setCompleteWords({ ...base, firstEver: true, minutes: 10 });
		assert.equal(w.sentences.at(-1), "That was your first one. Come back tomorrow and it starts to stick.");
		assert.equal(w.sentences.length, 3);
		assert.equal(setCompleteWords({ ...base, role: "review", firstEver: true }).sentences.length, 1);
		assert.equal(setCompleteWords({ ...base, firstEver: false }).sentences.length, 1);
	});
	it("reads Workout complete when no set is left", () => {
		assert.equal(setCompleteWords({ ...base, workoutDone: true }).title, "Workout complete");
		assert.equal(setCompleteWords({ ...base, workoutDone: false }).title, "Set complete");
	});
	it("uses no exclamation marks and no typed arrows", () => {
		for (const role of ["lesson", "review", "practice"] as const) {
			const text = setCompleteWords({ ...base, role, firstEver: true, minutes: 12, checks: 2, rightFirst: 1, nextReviewOn: "2026-11-14" }).sentences.join(" ");
			assert.doesNotMatch(text, /[!→•]|->/);
		}
	});
});

describe("the buttons", () => {
	it("offers the next set, then Back to today, then Done for today", () => {
		assert.deepEqual(setCompleteButtons({ next: "practise", workoutDone: false }), { main: "Next set: Practise", mainGoes: "next", stay: "Keep going here" });
		assert.equal(setCompleteButtons({ next: "learn", workoutDone: false }).main, "Next set: Learn");
		assert.deepEqual(setCompleteButtons({ next: null, workoutDone: false }), { main: "Back to today", mainGoes: "today", stay: "Keep going here" });
		assert.deepEqual(setCompleteButtons({ next: null, workoutDone: true }), { main: "Done for today", mainGoes: "today", stay: "Keep going here" });
	});
});

describe("the facts behind the panel", () => {
	const answer = (over: Record<string, unknown>, at = 0): FactMessage => ({
		role: "toolResult",
		toolName: "quiz",
		isError: false,
		timestamp: at,
		details: { kind: "quiz", questionType: "check", dismissed: false, correct: true, ...over },
	});

	it("counts check questions and the ones right first time", () => {
		const m: FactMessage[] = [
			answer({}),
			answer({ correct: false }),
			answer({ questionType: undefined }), // an old record: check-shaped
			answer({ questionType: "predict" }), // a prediction is not a check
			answer({ dismissed: true }),
			{ ...answer({}), toolName: "probe" },
			{ ...answer({}), isError: true },
			{ role: "user", timestamp: 1 },
			{ role: "toolResult", toolName: "ask", details: { kind: "ask" } },
		];
		assert.deepEqual(checkStats(m), { checks: 3, rightFirst: 2 });
		assert.deepEqual(checkStats([]), { checks: 0, rightFirst: 0 });
	});

	// A track with two sections, to count finished ones and read the next review date.
	const def = parseCourseDefinition({
		id: "c-la01",
		code: "LA",
		title: "Linear Algebra",
		origin: "designed",
		materials: [{ id: "m1", title: "Book", url: "https://example.com/", kind: "book", free: true, why: "Good." }],
		sections: [
			{ id: "1.1", chapter: 1, chapterTitle: "Basics", title: "Vectors", material: "m1", minutes: 20 },
			{ id: "1.2", chapter: 1, chapterTitle: "Basics", title: "Matrices", material: "m1", minutes: 20 },
		],
	});
	const NOW = new Date("2026-11-10T12:00:00.000Z");
	const view = (done: string[]) => {
		let progress = EMPTY_COURSE_PROGRESS;
		for (const id of done) progress = applyCourseUpdate(progress, { sectionId: id, done: true }, NOW);
		return buildCourseView(def, progress, [], localDay(NOW));
	};
	const msg = (t: number): FactMessage => ({ role: "user", timestamp: t });

	it("knows the first finished section ever, and the next review date", () => {
		const t = NOW.getTime();
		const one = lessonFacts({ today: localDay(NOW), messages: [msg(t), msg(t + 5 * 60_000)], courses: [view(["1.1"])], courseId: "c-la01", sectionId: "1.1" });
		assert.equal(one.firstEver, true);
		assert.equal(one.minutes, 7);
		assert.equal(one.nextReviewOn, localDay(new Date(NOW.getTime() + 86_400_000)));
		const two = lessonFacts({ today: localDay(NOW), messages: [], courses: [view(["1.1", "1.2"])], courseId: "c-la01", sectionId: "1.2" });
		assert.equal(two.firstEver, false);
		assert.equal(two.minutes, null);
	});
	it("is not the first one while the section is not finished", () => {
		const f = lessonFacts({ today: localDay(NOW), messages: [], courses: [view(["1.1"])], courseId: "c-la01", sectionId: "1.2" });
		assert.equal(f.firstEver, false);
		assert.equal(f.nextReviewOn, null);
	});
	it("carries the checks along", () => {
		const f = lessonFacts({ today: TODAY, messages: [answer({}), answer({ correct: false })], courses: [], courseId: "x", sectionId: "y" });
		assert.equal(f.checks, 2);
		assert.equal(f.rightFirst, 1);
	});
});

describe("counting check questions in a real stored session", () => {
	// The fixtures are made by the code that writes them: the learner's answer is graded by buildAnswer and stored
	// by newAnswerResult (src/core/native-messages.ts), as a toolResult message whose `details` is the full
	// QuestionAnswerData. That is exactly what a chat file holds for each answered question.
	const question = (over: Partial<QuestionData> = {}): QuestionData => ({
		id: "q1",
		kind: "quiz",
		questionType: "check",
		question: "Which one is largest?",
		mode: "single-select",
		options: [
			{ label: "A", value: "a" },
			{ label: "B", value: "b" },
		],
		correctIndices: [1],
		createdAt: "2026-11-10T10:00:00.000Z",
		...over,
	});
	const stored = (tool: string, qd: QuestionData, req: Parameters<typeof buildAnswer>[1], toolCallId = "call_1"): FactMessage =>
		newAnswerResult(toolCallId, tool, buildAnswer(qd, req, tool)) as unknown as FactMessage;

	it("counts a right and a wrong answer to a check question", () => {
		const m = [stored("quiz", question(), { values: ["b"] }), stored("quiz", question(), { values: ["a"] }, "call_2")];
		assert.deepEqual(checkStats(m), { checks: 2, rightFirst: 1 });
	});
	it("counts \"I don't know\" as a check that was not right", () => {
		assert.deepEqual(checkStats([stored("quiz", question(), { dontKnow: true })]), { checks: 1, rightFirst: 0 });
	});
	it("leaves out predictions, probe questions, explain and ask records, and skipped questions", () => {
		const m = [
			stored("quiz", question({ questionType: "predict" }), { values: ["b"] }),
			stored("probe", question({ questionType: undefined }), { values: ["b"] }, "call_p"),
			stored("explain", question({ kind: "explain" }), { text: "because" }, "call_e"),
			stored("ask_user_question", question({ kind: "ask" }), { values: ["a"] }, "call_a"),
			newAnswerResult("call_d", "quiz", dismissedAnswer("quiz", "Skipped one?")) as unknown as FactMessage,
		];
		assert.deepEqual(checkStats(m), { checks: 0, rightFirst: 0 });
	});
	it("takes an old record with no question type as a check", () => {
		assert.deepEqual(checkStats([stored("quiz", question({ questionType: undefined }), { values: ["a"] })]), { checks: 1, rightFirst: 1 });
	});
	it("counts each answered question once: a question is answered once, a retry is a new question", () => {
		const m = [stored("quiz", question(), { values: ["a"] }, "call_1"), stored("quiz", question({ id: "q1-again" }), { values: ["b"] }, "call_2")];
		assert.deepEqual(checkStats(m), { checks: 2, rightFirst: 1 });
	});
});
