/**
 * The lesson's transcript rules, kept pure so they can be tested without a
 * browser: how a streamed event changes the list, what an answer looks like
 * before the server confirms it, and which set of the day a chat belongs to.
 */
import type { ChatView, TodayViewLike, TranscriptItem, TurnInput, TutorStreamEvent } from "./types";

export type QuestionItem = Extract<TranscriptItem, { type: "question" }>;
export type ProblemItem = Extract<TranscriptItem, { type: "problem" }>;
export type ConclusionItem = Extract<TranscriptItem, { type: "conclusion" }>;

/** Put an item in the list: replace the one with the same id, else add it at the end. */
export function upsertItem(items: TranscriptItem[], item: TranscriptItem): TranscriptItem[] {
	const at = items.findIndex((i) => i.id === item.id);
	if (at === -1) return [...items, item];
	const next = items.slice();
	next[at] = item;
	return next;
}

/** What one streamed event does to the transcript. Events that carry no item leave it alone. */
export function applyStreamEvent(items: TranscriptItem[], ev: TutorStreamEvent, now = new Date().toISOString()): TranscriptItem[] {
	if (ev.type === "text") {
		const at = items.findIndex((i) => i.id === ev.itemId);
		const existing = at === -1 ? undefined : items[at];
		if (existing && existing.type === "tutor") {
			const next = items.slice();
			next[at] = { ...existing, markdown: existing.markdown + ev.delta };
			return next;
		}
		return [...items, { type: "tutor", id: ev.itemId, markdown: ev.delta, at: now }];
	}
	if (ev.type === "item") return upsertItem(items, ev.item);
	return items;
}

/** How the learner's turn looks the moment it is sent, before the server has said anything. */
export function withLearnerInput(items: TranscriptItem[], input: TurnInput, id: string, now = new Date().toISOString()): TranscriptItem[] {
	if (input.type === "text") return [...items, { type: "learner", id, text: input.text, at: now }];
	if (input.type === "thinking") return [...items, { type: "thinking", id, text: input.text, at: now }];
	if (input.type === "code") return [...items, { type: "submission", id, language: "", code: input.code, ...(input.text ? { thinking: input.text } : {}), ...(input.run ? { run: input.run } : {}), at: now }];
	if (input.type === "answer") {
		return items.map((i) =>
			i.type === "question" && i.id === input.toolUseId
				? { ...i, answered: { answer: input.answer, ...(input.confidence ? { confidence: input.confidence } : {}), ...(input.dontKnow ? { dontKnow: true } : {}), ...(input.run ? { run: input.run } : {}) } }
				: i,
		);
	}
	return items;
}

/** The pending item, if the list still has it. */
export function pendingOf(items: TranscriptItem[], pending: string | null): TranscriptItem | null {
	if (!pending) return null;
	return items.find((i) => i.id === pending) ?? null;
}

/** Which kinds of question are graded, so they ask how sure the learner is. */
export const GRADED_TOOLS = new Set<QuestionItem["tool"]>(["probe", "quiz", "explain"]);
/** Which kinds have fixed options with one right answer, so "I don't know" makes sense. */
export const CHOICE_GRADED_TOOLS = new Set<QuestionItem["tool"]>(["probe", "quiz"]);

export const CONFIDENCE_WORDS = { 1: "Not sure", 2: "Fairly sure", 3: "Very sure" } as const;

/** The words for a value the learner picked, using the option labels when there are any. */
export function answerWords(q: QuestionItem): string {
	const a = q.answered;
	if (!a) return "";
	if (a.dontKnow) return "I don't know";
	const label = (v: string) => q.options?.find((o) => o.value === v)?.label ?? v;
	return Array.isArray(a.answer) ? a.answer.map(label).join(", ") : label(a.answer);
}

export const OUTCOME_WORDS: Record<ConclusionItem["outcome"], string> = {
	solved: "Solved",
	solvedWithHints: "Solved with hints",
	movedOn: "Moved on",
	surrendered: "Looked at the answer",
	dismissed: "Set aside",
};

export const VERDICT_WORDS = { got: "Got it", shaky: "Shaky", lost: "Lost" } as const;

/** Practice is between problems: the latest problem has been concluded and no new one is open. */
export function betweenProblems(items: TranscriptItem[]): boolean {
	let problem = -1;
	let conclusion = -1;
	items.forEach((it, i) => {
		if (it.type === "problem") problem = i;
		if (it.type === "conclusion") conclusion = i;
	});
	return conclusion !== -1 && conclusion > problem;
}

/** Today's three sets are warm-up, main set, practice. Which one is this chat, if it came from Today? */
export function setPosition(chat: Pick<ChatView, "purpose" | "section">, today: TodayViewLike | undefined): 1 | 2 | 3 | null {
	const s = chat.section;
	if (!s || !today) return null;
	const same = (x: { courseId?: string; section: { id: string } } | null | undefined) => !!x && x.section.id === s.key && (x.courseId === undefined || x.courseId === s.trackId);
	if (chat.purpose === "review") return today.workout.warmup.items.some(same) ? 1 : null;
	if (chat.purpose === "lesson") return same(today.workout.main) ? 2 : null;
	if (chat.purpose === "workout") return same(today.workout.cooldown) ? 3 : null;
	return null;
}

/** The first line of the page title for a chat: the section when there is one. */
export function lessonTitle(chat: Pick<ChatView, "title" | "section">): string {
	return chat.section?.title || chat.title;
}
