/**
 * Flashcards, the server's half. Cards are the learner's own rows; their schedule is Recall's (see
 * @renfy/core/flashcards). Making cards from text is one helper-model call, admitted by the budget and metered like
 * the other AI work, and it only proposes: nothing is saved until the learner accepts the cards.
 */
import { and, eq, sql } from "drizzle-orm";
import {
	cardKey,
	cardsFromText,
	flashcardViews,
	generationPrompt,
	MAX_CARDS,
	parseGenerated,
	type BulkCardsBody,
	
	type FlashcardBody,
	type FlashcardList,
	type FlashcardView,
	type GenerateCardsBody,
} from "@renfy/core/flashcards";
import { dueCount, type RecallCard } from "@renfy/core/recall";
import { flashcardRecallCards } from "@renfy/core/flashcards";
import { flashcards, recallCards, type Db } from "@renfy/db";
import { nowOf, type AppDeps } from "../lib/deps.ts";
import { rateLimit } from "../lib/rate-limit.ts";

import { admit } from "./budget.ts";
import { loadLearner } from "./learner.ts";
import { recordUsage } from "./metering.ts";
import { chooseClient, TutorError } from "./tutor/runner.ts";
import { judgeTurns } from "./tutor/review.ts";
import { loadChat, loadMessages } from "./tutor/store.ts";
import { toTranscript } from "./tutor/transcript.ts";

/** Longest the helper model may take before the learner is told to try again. */
const GENERATE_TIMEOUT_MS = 45_000;
const GENERATIONS_PER_HOUR = 10;

export type CardResult<T> = { ok: true; value: T } | { ok: false; status: 400 | 404; error: string };

export async function listFlashcards(db: Db, userId: string, now: Date): Promise<FlashcardList> {
	const state = await loadLearner(db, userId, now);
	const cards = flashcardViews(state.flashcards, state.recall, state.today);
	const live: RecallCard[] = flashcardRecallCards(state.flashcards, state.recall, state.today);
	return { cards, dueCount: dueCount(live) };
}

async function viewOf(db: Db, userId: string, id: string, now: Date): Promise<FlashcardView | null> {
	return (await listFlashcards(db, userId, now)).cards.find((c) => c.id === id) ?? null;
}

async function dayOf(db: Db, userId: string, now: Date): Promise<string> {
	return (await loadLearner(db, userId, now)).today;
}

export async function addFlashcards(db: Db, userId: string, items: Array<{ front: string; back: string }>, source: string, now: Date): Promise<CardResult<string[]>> {
	const [{ n } = { n: 0 }] = await db.select({ n: sql<number>`count(*)::int` }).from(flashcards).where(eq(flashcards.userId, userId));
	if (n + items.length > MAX_CARDS) return { ok: false, status: 400, error: `You have ${n} cards, which is close to the most you can keep (${MAX_CARDS}). Delete some you no longer need, then add these.` };
	const day = await dayOf(db, userId, now);
	const ids = items.map(() => crypto.randomUUID());
	await db.insert(flashcards).values(items.map((c, i) => ({ id: ids[i]!, userId, front: c.front, back: c.back, source, day, createdAt: now, updatedAt: now })));
	return { ok: true, value: ids };
}

export async function addFlashcard(db: Db, userId: string, body: FlashcardBody, now: Date): Promise<CardResult<FlashcardView>> {
	const made = await addFlashcards(db, userId, [{ front: body.front, back: body.back }], body.source ?? "Written by hand", now);
	if (!made.ok) return made;
	return { ok: true, value: (await viewOf(db, userId, made.value[0]!, now))! };
}

export async function editFlashcard(db: Db, userId: string, id: string, patch: Partial<FlashcardBody>, now: Date): Promise<FlashcardView | null> {
	const set = { ...(patch.front !== undefined ? { front: patch.front } : {}), ...(patch.back !== undefined ? { back: patch.back } : {}), ...(patch.source !== undefined ? { source: patch.source } : {}), updatedAt: now };
	const rows = await db.update(flashcards).set(set).where(and(eq(flashcards.id, id), eq(flashcards.userId, userId))).returning({ id: flashcards.id });
	return rows.length ? viewOf(db, userId, id, now) : null;
}

export async function deleteFlashcard(db: Db, userId: string, id: string): Promise<boolean> {
	const rows = await db.delete(flashcards).where(and(eq(flashcards.id, id), eq(flashcards.userId, userId))).returning({ id: flashcards.id });
	if (!rows.length) return false;
	await db.delete(recallCards).where(and(eq(recallCards.userId, userId), eq(recallCards.cardKey, cardKey(id))));
	return true;
}

export async function addBulk(db: Db, userId: string, body: BulkCardsBody, now: Date): Promise<CardResult<{ added: number }>> {
	const made = await addFlashcards(db, userId, body.cards, body.source || "Made from a lesson", now);
	return made.ok ? { ok: true, value: { added: made.value.length } } : made;
}

/** Propose cards from text or from one of the learner's own sessions. Saves nothing. */
export async function generateCards(deps: AppDeps, userId: string, body: GenerateCardsBody): Promise<Array<{ front: string; back: string }>> {
	const { db, env } = deps;
	const now = nowOf(deps);
	let text = body.text ?? "";
	if (body.chatId) {
		const chat = await loadChat(db, userId, body.chatId);
		if (!chat) throw new TutorError(404, "No such session");
		const turns = judgeTurns(toTranscript(await loadMessages(db, chat.id)).items);
		text = turns.map((t) => `${t.from === "tutor" ? "Tutor" : "Learner"}: ${t.text}`).join("\n\n").slice(-12000);
		if (text.trim().length < 40) throw new TutorError(400, "This session is too short to make cards from. Have a little more of the lesson first.");
	}

	if (!(await rateLimit(db, `cards:${userId}`, GENERATIONS_PER_HOUR, 3600, now))) {
		throw new TutorError(429, "You have made a lot of cards in the last hour. Wait a little, then try again.");
	}
	const admission = await admit(db, env, userId, "cards", {}, now);
	if (!admission.ok) throw new TutorError(402, admission.notice.title, { code: admission.code, notice: admission.notice });

	const choice = await chooseClient(deps, userId);
	if (choice.simulated) throw new TutorError(503, "Making cards needs the AI tutor, which is not available right now. You can still write cards by hand.");

	const prompt = generationPrompt(text);
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), GENERATE_TIMEOUT_MS);
	let reply;
	try {
		// The learner's helper model: their own one on "Your own AI", Renfy's otherwise.
		reply = await choice.helper.complete({
			model: choice.helperName,
			maxTokens: 3000,
			system: prompt.system,
			messages: [{ role: "user", content: [{ type: "text", text: prompt.user }] }],
			signal: controller.signal,
		});
	} catch (err) {
		console.error("[cards] could not make cards:", err instanceof Error ? err.message : err);
		throw new TutorError(503, "The tutor could not make cards just now. Try again in a moment.");
	} finally {
		clearTimeout(timer);
	}
	await recordUsage(db, { userId, work: "cards", model: reply.model || choice.helperName, usage: reply.usage ?? {}, ownKey: choice.ownKey, now, env }).catch(() => undefined);

	const proposed = parseGenerated(reply.text);
	const have = await db.select({ front: flashcards.front }).from(flashcards).where(eq(flashcards.userId, userId));
	return cardsFromText(proposed, have.map((r) => r.front));
}


