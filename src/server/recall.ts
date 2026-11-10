/**
 * The recall drill's operations (Renfy): the cards that are due, recording one
 * answer, and counting a finished drill as two minutes of study. Composes
 * src/core/recall.ts with the takeaways (src/server/notebook.ts) and the file
 * (src/store/recall.ts). The data root comes last so tests can use a temp
 * folder.
 */
import { PATHS } from "../../config.ts";
import { buildNotebook } from "../core/notebook.ts";
import {
	answerCard, buildRecallCards, dueCards, dueCount, nextDueDay, pruneRecall, RECALL_DRILL_MINUTES,
	type RecallAnswer, type RecallCard, type RecallViewData,
} from "../core/recall.ts";
import type { CourseChatRef } from "../core/course.ts";
import { localDay } from "../core/study.ts";
import { readRecall, writeRecall } from "../store/recall.ts";
import { courseViews } from "./courses.ts";
import { createLogEntry, listLogEntries } from "./learning-log.ts";

export type RecallView = RecallViewData;

function allCards(now: Date, root: string, summaries?: readonly CourseChatRef[]): RecallCard[] {
	const items = buildNotebook({ courses: courseViews({ includeArchived: true }, summaries), log: listLogEntries({}, root) }).items;
	return buildRecallCards(items, readRecall(root), localDay(now));
}

/** `summaries` is the chat list when the caller already has it (Today does), so it is read once. */
export function recallView(now: Date = new Date(), root: string = PATHS.data, summaries?: readonly CourseChatRef[]): RecallView {
	const cards = allCards(now, root, summaries);
	return { cards: dueCards(cards), due: dueCount(cards), total: cards.length, nextDue: nextDueDay(cards), today: localDay(now) };
}

export type RecallOutcome = { ok: true; view: RecallView } | { ok: false; status: 400 | 404; error: string };

/** Record one answer to one card. */
export function answerRecall(body: unknown, now: Date = new Date(), root: string = PATHS.data): RecallOutcome {
	const b = typeof body === "object" && body !== null && !Array.isArray(body) ? (body as Record<string, unknown>) : {};
	if (typeof b.key !== "string" || b.key === "") return { ok: false, status: 400, error: "Say which takeaway." };
	if (b.answer !== "had" && b.answer !== "not-yet") return { ok: false, status: 400, error: "Answer with had or not-yet." };
	const cards = allCards(now, root);
	if (!cards.some((c) => c.key === b.key)) return { ok: false, status: 404, error: "That takeaway is not there any more." };
	const state = pruneRecall(readRecall(root), new Set(cards.map((c) => c.key)));
	writeRecall(answerCard(state, cards, b.key, b.answer as RecallAnswer, localDay(now), now), root);
	return { ok: true, view: recallView(now, root) };
}

/**
 * A finished drill counts as study today: a learning-log entry of two minutes,
 * which is what the streak, the week and the Progress timeline read.
 */
export function finishRecall(count: unknown, now: Date = new Date(), root: string = PATHS.data): RecallOutcome {
	if (typeof count !== "number" || !Number.isInteger(count) || count < 1 || count > 100) return { ok: false, status: 400, error: "Say how many takeaways you went through." };
	const made = createLogEntry(
		{ kind: "practice", what: `Recalled ${count} ${count === 1 ? "takeaway" : "takeaways"}`, minutes: RECALL_DRILL_MINUTES },
		now,
		root,
	);
	if (!made.ok) return { ok: false, status: 400, error: made.error };
	return { ok: true, view: recallView(now, root) };
}
