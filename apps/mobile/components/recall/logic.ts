import { answerDrill, drillCurrent, drillDone, drillSummary, startDrill, type Drill } from "@renfy/core/recall";
import type { RecallAnswer, RecallCard } from "@renfy/core/recall";

export interface Step {
	drill: Drill;
	/** The answer to send to the server, or null for a second look (practice only). */
	save: { key: string; answer: RecallAnswer } | null;
}

export function begin(cards: readonly RecallCard[]): Drill {
	return startDrill(cards);
}

export function answer(drill: Drill, a: RecallAnswer): Step {
	const card = drillCurrent(drill);
	const next = answerDrill(drill, a);
	return { drill: next.drill, save: next.record && card ? { key: card.key, answer: a } : null };
}

/** 0 to 1: how far through the queue. */
export function fraction(d: Drill): number {
	return d.queue.length === 0 ? 0 : Math.min(1, d.pos / d.queue.length);
}

export function positionLine(d: Drill): string {
	return `${Math.min(d.pos + 1, d.queue.length)} of ${d.queue.length}`;
}

export function finished(d: Drill): boolean {
	return drillDone(d);
}

export function summaryLine(d: Drill): string {
	const s = drillSummary(d);
	if (s.total === 0) return "";
	if (s.held === s.total) return s.total === 1 ? "You had it." : `You had all ${s.total}.`;
	return `You had ${s.held} of ${s.total}. The rest come back tomorrow.`;
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** "2026-11-13" as "13 November". */
export function dayWords(day: string): string {
	const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
	if (!m) return day;
	return `${Number(m[3])} ${MONTHS[Number(m[2]) - 1] ?? ""}`.trim();
}

export function comesBackLine(nextDue: string | null): string {
	return nextDue ? `The next takeaway comes back on ${dayWords(nextDue)}.` : "Write a takeaway when you finish a section and it will show up here.";
}
