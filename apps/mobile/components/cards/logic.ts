import type { ChatSummary, FlashcardView } from "@renfy/core/contract";
import { BACK_MAX, FRONT_MAX } from "@renfy/core/flashcards";
import { relativeDay } from "@renfy/core/study";

export const CARDS_INTRO = "Short questions you want to remember. They come back in Recall on the same schedule as your takeaways.";
export const CARDS_EMPTY = "A card is a question and its answer. Write one, or make a few from a lesson you finished.";
export const DELETE_BODY = "It will not come back in Recall. This cannot be undone.";
export const noProposalsLine = "No new cards came out of that. Pick another session, or write a card yourself.";
export const LOAD_FAILED = "Your cards did not load.";

export interface CardRow {
	id: string;
	front: string;
	back: string;
	source: string;
	dueLine: string;
	due: boolean;
}

/** The rows of the Cards list: the card, where it came from, and when it comes back. */
export function cardRows(cards: readonly FlashcardView[], today: string): CardRow[] {
	return cards.map((c) => {
		const due = c.due <= today;
		return { id: c.id, front: c.front, back: c.back, source: c.source || "Cards", dueLine: due ? "Due now" : `Back ${relativeDay(c.due, today)}`, due };
	});
}

/** "Review 3 cards", or null when none are due. Cards are answered in Recall. */
export function reviewLabel(dueCount: number): string | null {
	if (dueCount <= 0) return null;
	return dueCount === 1 ? "Review 1 card" : `Review ${dueCount} cards`;
}

/** What is wrong with a card the learner wrote, in words, or null when it can be saved. */
export function cardDraftError(front: string, back: string): string | null {
	const f = front.trim();
	const b = back.trim();
	if (!f) return "Write the question.";
	if (!b) return "Write the answer.";
	if (f.length > FRONT_MAX) return `The question is too long. Keep it under ${FRONT_MAX} characters.`;
	if (b.length > BACK_MAX) return `The answer is too long. Keep it under ${BACK_MAX} characters.`;
	return null;
}

export const makeReady = (chatId: string) => chatId !== "";

export function sessionChoices(chats: readonly ChatSummary[]): Array<{ id: string; title: string }> {
	return chats.map((c) => ({ id: c.id, title: c.title }));
}

export function toggleSkipped(skipped: ReadonlySet<number>, index: number): Set<number> {
	const next = new Set(skipped);
	if (next.has(index)) next.delete(index);
	else next.add(index);
	return next;
}

export function kept<T>(proposals: readonly T[], skipped: ReadonlySet<number>): T[] {
	return proposals.filter((_, i) => !skipped.has(i));
}

export function addLabel(count: number, adding: boolean): string {
	if (adding) return "Adding";
	if (count === 0) return "Add cards";
	return count === 1 ? "Add 1 card" : `Add ${count} cards`;
}
