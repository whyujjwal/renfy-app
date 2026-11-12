/**
 * RECALL (Renfy), pure: a two-minute memory drill built from the takeaways a
 * learner wrote when they finished a section. No AI, no key, no cost.
 *
 * Every section takeaway is a card, keyed `<trackId>:<sectionId>`. A card that
 * has never been answered is first due the day after the takeaway was written.
 * "Had it" moves a card up one spacing step (1, 3, 7, 14, 30, 60 days);
 * "Not yet" sends it back to the first step (due tomorrow) and the drill shows
 * it once more at its end. A drill holds at most ten cards, the most overdue
 * first. Only answered cards are stored; the rest are derived, so editing or
 * deleting a takeaway never leaves anything behind that matters.
 */
import type { NotebookItem } from "./notebook.ts";
import { addDays, localDay } from "./study.ts";

export const RECALL_STEPS = [1, 3, 7, 14, 30, 60] as const;
export const RECALL_DRILL_MAX = 10;
/** An honest guess for the time one drill takes, in minutes. */
export const RECALL_DRILL_MINUTES = 2;

export type RecallAnswer = "had" | "not-yet";

/** What is kept for a card that has been answered. */
export interface RecallStored {
	key: string;
	/** Index into RECALL_STEPS of the gap the card is waiting out. */
	step: number;
	/** The local day it comes back (YYYY-MM-DD). */
	due: string;
	/** When it was last answered (ISO). */
	lastAt: string;
}

export interface RecallState {
	cards: RecallStored[];
}

export interface RecallCard {
	key: string;
	trackId: string;
	trackTitle: string;
	/** "Section 2.5: Automatic Differentiation". */
	source: string;
	/** The takeaway, as it reads now. */
	text: string;
	step: number;
	due: string;
	/** Days past its due day (0 when due today, negative when not due yet). */
	overdue: number;
	/** "card" for a flashcard (text is its front, answer its back). Left out for a takeaway. */
	kind?: "card";
	answer?: string;
}

/** What the Recall page and GET /api/recall hold. */
export interface RecallViewData {
	/** The cards to drill now (at most ten), most overdue first. */
	cards: RecallCard[];
	/** Every card that is due, including those past the ten. */
	due: number;
	/** How many takeaways there are at all. */
	total: number;
	/** The day the next card comes back, when none is due now; else null. */
	nextDue: string | null;
	today: string;
}

export const EMPTY_RECALL: RecallState = { cards: [] };

function isRecord(v: unknown): v is Record<string, unknown> {
	return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Read a stored file's contents; anything broken reads as nothing, a bad card is skipped. */
export function parseRecallState(raw: unknown): RecallState {
	if (!isRecord(raw) || !Array.isArray(raw.cards)) return { cards: [] };
	const seen = new Set<string>();
	const cards: RecallStored[] = [];
	for (const c of raw.cards) {
		if (!isRecord(c)) continue;
		const { key, step, due, lastAt } = c;
		if (typeof key !== "string" || key === "" || seen.has(key)) continue;
		if (typeof step !== "number" || !Number.isInteger(step) || step < 0 || step >= RECALL_STEPS.length) continue;
		if (typeof due !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(due)) continue;
		if (typeof lastAt !== "string" || Number.isNaN(Date.parse(lastAt))) continue;
		seen.add(key);
		cards.push({ key, step, due, lastAt });
	}
	return { cards };
}

/** Days from `from` to `to` (both YYYY-MM-DD). */
export function dayGap(from: string, to: string): number {
	return daysBetween(from, to);
}
function daysBetween(from: string, to: string): number {
	const [fy, fm, fd] = from.split("-").map(Number) as [number, number, number];
	const [ty, tm, td] = to.split("-").map(Number) as [number, number, number];
	return Math.round((new Date(ty, tm - 1, td).getTime() - new Date(fy, fm - 1, fd).getTime()) / 86_400_000);
}

/**
 * Every section takeaway as a card, with what is stored laid over it. Log-entry
 * takeaways are not cards. A stored card whose takeaway is gone is dropped.
 */
export function buildRecallCards(items: readonly NotebookItem[], state: RecallState, today: string): RecallCard[] {
	const stored = new Map(state.cards.map((c) => [c.key, c]));
	const cards: RecallCard[] = [];
	for (const i of items) {
		if (i.kind !== "section" || !i.trackId || !i.trackTitle) continue;
		const s = stored.get(i.id);
		// New: the day after it was written (today, when nobody knows when).
		const due = s ? s.due : i.at ? addDays(localDay(i.at), RECALL_STEPS[0]) : today;
		cards.push({ key: i.id, trackId: i.trackId, trackTitle: i.trackTitle, source: i.source, text: i.text, step: s?.step ?? 0, due, overdue: daysBetween(due, today) });
	}
	return cards;
}

/** The cards to drill now: due today or before, the most overdue first, at most ten. */
export function dueCards(cards: readonly RecallCard[], limit = RECALL_DRILL_MAX): RecallCard[] {
	return cards
		.filter((c) => c.overdue >= 0)
		.sort((a, b) => b.overdue - a.overdue || a.key.localeCompare(b.key))
		.slice(0, limit);
}

/** How many cards are due, uncapped (Today says "5 takeaways to recall"). */
export function dueCount(cards: readonly RecallCard[]): number {
	return cards.filter((c) => c.overdue >= 0).length;
}

/** The earliest day a card that is not due yet comes back, or null when there is none. */
export function nextDueDay(cards: readonly RecallCard[]): string | null {
	const later = cards.filter((c) => c.overdue < 0).map((c) => c.due);
	return later.length ? later.sort()[0]! : null;
}

/** Record one answer. A key with no card in `cards` changes nothing. */
export function answerCard(state: RecallState, cards: readonly RecallCard[], key: string, answer: RecallAnswer, today: string, now: Date): RecallState {
	const card = cards.find((c) => c.key === key);
	if (!card) return state;
	const step = answer === "had" ? Math.min(card.step + 1, RECALL_STEPS.length - 1) : 0;
	const next: RecallStored = { key, step, due: addDays(today, RECALL_STEPS[step]!), lastAt: now.toISOString() };
	return { cards: [...state.cards.filter((c) => c.key !== key), next] };
}

/** Keep only cards whose takeaway still exists. */
export function pruneRecall(state: RecallState, liveKeys: ReadonlySet<string>): RecallState {
	return { cards: state.cards.filter((c) => liveKeys.has(c.key)) };
}

/** "5 takeaways to recall, about 2 minutes". */
export function recallLine(due: number): string {
	const n = Math.min(due, RECALL_DRILL_MAX);
	const minutes = Math.max(1, Math.round((n * RECALL_DRILL_MINUTES) / RECALL_DRILL_MAX));
	return `${due} ${due === 1 ? "takeaway" : "takeaways"} to recall, about ${minutes} ${minutes === 1 ? "minute" : "minutes"}`;
}

/* ---------------------------------- the drill ---------------------------------- */

export interface Drill {
	/** The queue: the cards, then any that were not yet, once each, at the end. */
	queue: RecallCard[];
	pos: number;
	/** First answers, by key. */
	results: Record<string, RecallAnswer>;
	/** Keys already shown a second time. */
	retried: string[];
}

export function startDrill(cards: readonly RecallCard[]): Drill {
	return { queue: dueCards(cards), pos: 0, results: {}, retried: [] };
}

export function drillDone(d: Drill): boolean {
	return d.pos >= d.queue.length;
}

export function drillCurrent(d: Drill): RecallCard | null {
	return d.queue[d.pos] ?? null;
}

/**
 * Answer the card in front. `record` says whether this answer should be saved:
 * the first answer to each card is; the second look at a "not yet" card is
 * only practice (it stays due tomorrow).
 */
export function answerDrill(d: Drill, answer: RecallAnswer): { drill: Drill; record: boolean } {
	const card = drillCurrent(d);
	if (!card) return { drill: d, record: false };
	const second = d.retried.includes(card.key);
	if (second) return { drill: { ...d, pos: d.pos + 1 }, record: false };
	const results = { ...d.results, [card.key]: answer };
	if (answer === "not-yet") {
		return { drill: { queue: [...d.queue, card], pos: d.pos + 1, results, retried: [...d.retried, card.key] }, record: true };
	}
	return { drill: { ...d, pos: d.pos + 1, results }, record: true };
}

export interface DrillSummary {
	total: number;
	held: number;
	notYet: RecallCard[];
}

export function drillSummary(d: Drill): DrillSummary {
	const firsts = d.queue.filter((c, i, all) => all.findIndex((x) => x.key === c.key) === i);
	const notYet = firsts.filter((c) => d.results[c.key] === "not-yet");
	const held = firsts.filter((c) => d.results[c.key] === "had").length;
	return { total: firsts.length, held, notYet };
}
