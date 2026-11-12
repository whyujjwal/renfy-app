/**
 * The live lesson transcript as a plain state machine: the saved chat goes in,
 * streamed tutor events and the learner's own sends change it. Pure.
 */
import type { BudgetNotice } from "@renfy/core/budget";
import type { ChatView, TranscriptItem, TutorStreamEvent } from "@renfy/core/contract";

export type TutorStatus = "thinking" | "searching" | "writing";

export interface LiveChat {
	items: TranscriptItem[];
	/** The item id the learner must answer next. */
	pending: string | null;
	/** The tutor is working (this phone is streaming, or the server says so). */
	running: boolean;
	status: TutorStatus | null;
	error: { message: string; notice?: BudgetNotice } | null;
}

export function fromView(view: Pick<ChatView, "items" | "pending" | "running">): LiveChat {
	return { items: view.items, pending: view.pending, running: view.running, status: null, error: null };
}

/** The learner's message appears at once and the tutor starts working. */
export function withLearnerText(state: LiveChat, id: string, text: string, at: string, kind: "learner" | "thinking" = "learner"): LiveChat {
	const item: TranscriptItem = kind === "thinking" ? { type: "thinking", id, text, at } : { type: "learner", id, text, at };
	return { ...state, items: [...state.items, item], pending: null, running: true, status: "thinking", error: null };
}

/** A question shows as answered at once; the saved version (with the verdict) replaces it later. */
export function withAnswer(
	state: LiveChat,
	toolUseId: string,
	answer: string | string[],
	extra: { confidence?: 1 | 2 | 3; dontKnow?: boolean } = {},
): LiveChat {
	return {
		...state,
		items: state.items.map((it) => (it.type === "question" && it.id === toolUseId ? { ...it, answered: { answer, ...extra } } : it)),
		pending: null,
		running: true,
		status: "thinking",
		error: null,
	};
}

export function applyEvent(state: LiveChat, ev: TutorStreamEvent): LiveChat {
	switch (ev.type) {
		case "status":
			return { ...state, running: true, status: ev.status };
		case "text": {
			const at = state.items.findIndex((it) => it.id === ev.itemId);
			if (at === -1) {
				const item: TranscriptItem = { type: "tutor", id: ev.itemId, markdown: ev.delta, at: new Date().toISOString() };
				return { ...state, running: true, status: "writing", items: [...state.items, item] };
			}
			const items = state.items.slice();
			const existing = items[at]!;
			if (existing.type === "tutor") items[at] = { ...existing, markdown: existing.markdown + ev.delta };
			return { ...state, running: true, status: "writing", items };
		}
		case "item": {
			const at = state.items.findIndex((it) => it.id === ev.item.id);
			if (at === -1) return { ...state, items: [...state.items, ev.item] };
			const items = state.items.slice();
			items[at] = ev.item;
			return { ...state, items };
		}
		case "notice":
			// The phone does not show the long-chat note yet.
			return state;
		case "done":
			return { ...state, running: false, status: null, pending: ev.pending };
		case "error":
			return { ...state, running: false, status: null, error: { message: ev.message, notice: ev.notice } };
	}
}

export function pendingItem(state: Pick<LiveChat, "items" | "pending">): TranscriptItem | null {
	return state.pending ? (state.items.find((it) => it.id === state.pending) ?? null) : null;
}

/** The transcript without the open question (that one lives in the dock above the keyboard). */
export function visibleItems(state: Pick<LiveChat, "items" | "pending">): TranscriptItem[] {
	return state.items.filter((it) => !(it.type === "question" && it.id === state.pending && !it.answered));
}

/** A practice chat after a conclusion, with nothing open: time for the next problem. */
export function canAskNext(state: Pick<LiveChat, "items" | "pending" | "running">): boolean {
	if (state.running || state.pending) return false;
	const last = state.items[state.items.length - 1];
	return last?.type === "conclusion";
}

/** Right-first-time count over graded questions, for the set-complete words. */
export function checkTally(items: readonly TranscriptItem[]): { checks: number; rightFirst: number } {
	let checks = 0;
	let rightFirst = 0;
	for (const it of items) {
		if (it.type !== "question" || !it.answered || it.answered.correct === undefined) continue;
		checks += 1;
		if (it.answered.correct) rightFirst += 1;
	}
	return { checks, rightFirst };
}
