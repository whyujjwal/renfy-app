import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import type { FlashcardList, FlashcardView, RecallView } from "@renfy/core/contract";
import { aiUsage, flashcards, recallCards } from "@renfy/db";
import { recordUsage } from "../src/services/metering.ts";
import { makeTestApp } from "./helpers.ts";
import { addTrack, say, scriptedClient, startChat, text, turn } from "./tutor-helpers.ts";

const post = (t: Awaited<ReturnType<typeof makeTestApp>>, me: { headers: Record<string, string> }, path: string, json: unknown, method = "POST") =>
	t.request(`/api/v1${path}`, { method, headers: me.headers, json });
const list = async (t: Awaited<ReturnType<typeof makeTestApp>>, me: { headers: Record<string, string> }) =>
	t.json<FlashcardList>(await t.request("/api/v1/flashcards", { headers: me.headers }));

async function setup(over: Parameters<typeof makeTestApp>[0] = {}) {
	const t = await makeTestApp(over);
	const me = await t.signUp();
	return { t, me };
}

describe("writing cards", () => {
	it("adds, lists, edits and deletes a card", async () => {
		const { t, me } = await setup();
		const res = await post(t, me, "/flashcards", { front: " What is a list? ", back: "An ordered collection.", source: "Python basics" });
		expect(res.status).toBe(200);
		const card = await t.json<FlashcardView>(res);
		expect(card).toMatchObject({ front: "What is a list?", back: "An ordered collection.", source: "Python basics", due: "2026-03-11", step: 0 });
		expect((await list(t, me)).cards.map((c) => c.id)).toEqual([card.id]);
		const edited = await t.json<FlashcardView>(await post(t, me, `/flashcards/${card.id}`, { back: "An ordered, changeable collection." }, "PATCH"));
		expect(edited.back).toBe("An ordered, changeable collection.");
		expect(edited.front).toBe("What is a list?");
		expect((await post(t, me, `/flashcards/${card.id}`, {}, "PATCH")).status).toBe(400);
		expect((await t.request(`/api/v1/flashcards/${card.id}`, { method: "DELETE", headers: me.headers })).status).toBe(200);
		expect((await list(t, me)).cards).toEqual([]);
		expect((await t.request(`/api/v1/flashcards/${card.id}`, { method: "DELETE", headers: me.headers })).status).toBe(404);
	});

	it("refuses empty and oversize cards", async () => {
		const { t, me } = await setup();
		expect((await post(t, me, "/flashcards", { front: " ", back: "x" })).status).toBe(400);
		expect((await post(t, me, "/flashcards", { front: "x", back: "y".repeat(1600) })).status).toBe(400);
	});

	it("keeps one learner's cards from another", async () => {
		const { t, me } = await setup();
		const other = await t.signUp();
		const card = await t.json<FlashcardView>(await post(t, me, "/flashcards", { front: "Q?", back: "A" }));
		expect((await list(t, other)).cards).toEqual([]);
		expect((await post(t, other, `/flashcards/${card.id}`, { back: "stolen" }, "PATCH")).status).toBe(404);
		expect((await t.request(`/api/v1/flashcards/${card.id}`, { method: "DELETE", headers: other.headers })).status).toBe(404);
		expect((await list(t, me)).cards[0]!.back).toBe("A");
		expect((await t.request("/api/v1/flashcards")).status).toBe(401);
	});

	it("adds several cards at once from a generation", async () => {
		const { t, me } = await setup();
		const res = await post(t, me, "/flashcards/bulk", { cards: [{ front: "Q1?", back: "A1" }, { front: "Q2?", back: "A2" }], source: "A lesson" });
		expect(await t.json(res)).toEqual({ added: 2 });
		expect((await list(t, me)).cards.map((c) => c.source)).toEqual(["A lesson", "A lesson"]);
		expect((await post(t, me, "/flashcards/bulk", { cards: [] })).status).toBe(400);
	});
});

describe("cards on the Recall schedule", () => {
	it("come back in Recall the day after, with the back, and move on the same steps as takeaways", async () => {
		const { t, me } = await setup();
		const card = await t.json<FlashcardView>(await post(t, me, "/flashcards", { front: "Q?", back: "A" }));
		let recall = await t.json<RecallView>(await t.request("/api/v1/recall", { headers: me.headers }));
		expect(recall.dueCount).toBe(0);
		expect(recall.nextDue).toBe("2026-03-11");
		t.setNow(new Date("2026-03-11T12:00:00Z"));
		recall = await t.json<RecallView>(await t.request("/api/v1/recall", { headers: me.headers }));
		expect(recall.cards).toMatchObject([{ key: `card:${card.id}`, kind: "card", text: "Q?", answer: "A" }]);
		const today = await t.json<{ recallDue: number }>(await t.request("/api/v1/today", { headers: me.headers }));
		expect(today.recallDue).toBe(1);

		expect((await post(t, me, "/recall/answers", { key: `card:${card.id}`, answer: "had" })).status).toBe(200);
		const [row] = await t.db.select().from(recallCards).where(eq(recallCards.userId, me.userId));
		expect(row).toMatchObject({ cardKey: `card:${card.id}`, step: 1, due: "2026-03-14" });
		expect((await list(t, me)).cards[0]).toMatchObject({ due: "2026-03-14", step: 1 });
		expect((await t.json<RecallView>(await t.request("/api/v1/recall", { headers: me.headers }))).dueCount).toBe(0);
	});

	it("cannot answer another learner's card, and a deleted card leaves nothing behind", async () => {
		const { t, me } = await setup();
		const other = await t.signUp();
		const card = await t.json<FlashcardView>(await post(t, me, "/flashcards", { front: "Q?", back: "A" }));
		t.setNow(new Date("2026-03-11T12:00:00Z"));
		expect((await post(t, other, "/recall/answers", { key: `card:${card.id}`, answer: "had" })).status).toBe(404);
		await post(t, me, "/recall/answers", { key: `card:${card.id}`, answer: "had" });
		await t.request(`/api/v1/flashcards/${card.id}`, { method: "DELETE", headers: me.headers });
		expect(await t.db.select().from(recallCards).where(eq(recallCards.userId, me.userId))).toEqual([]);
		expect(await t.db.select().from(flashcards)).toEqual([]);
	});
});

describe("making cards from text", () => {
	const reply = (cards: unknown) => ({ content: [text(JSON.stringify({ cards }))], usage: { input_tokens: 500, output_tokens: 200 }, model: "claude-haiku-4-5" });
	const LESSON = "A list in Python is an ordered collection that you can change. A tuple is ordered but cannot be changed.";

	it("proposes cards from pasted text with the helper model, meters it, and saves nothing until the learner accepts", async () => {
		const fake = scriptedClient([], () => reply([{ question: "Which Python collection is ordered and changeable?", answer: "A list." }]));
		const { t, me } = await setup({ anthropic: fake.client });
		const res = await post(t, me, "/flashcards/generate", { text: LESSON });
		expect(res.status).toBe(200);
		expect(await t.json(res)).toEqual({ cards: [{ front: "Which Python collection is ordered and changeable?", back: "A list." }] });
		expect(fake.judged).toHaveLength(1);
		expect(fake.judged[0]).toMatchObject({ model: t.env.HELPER_MODEL });
		expect(JSON.stringify(fake.judged[0]!.messages)).toContain("ordered collection");
		expect((await t.db.select().from(aiUsage)).map((r) => r.work)).toEqual(["cards"]);
		expect((await list(t, me)).cards).toEqual([]);
	});

	it("leaves out cards the learner already has", async () => {
		const fake = scriptedClient([], () => reply([{ question: "What is a list?", answer: "x" }, { question: "What is a tuple?", answer: "y" }]));
		const { t, me } = await setup({ anthropic: fake.client });
		await post(t, me, "/flashcards", { front: "what is a list?", back: "mine" });
		expect(((await t.json<{ cards: unknown[] }>(await post(t, me, "/flashcards/generate", { text: LESSON }))).cards)).toEqual([{ front: "What is a tuple?", back: "y" }]);
	});

	it("reads one of the learner's own sessions, and 404s on someone else's", async () => {
		const fake = scriptedClient([say(text("A list is an ordered, changeable collection in Python."))], () => reply([{ question: "What is a list?", answer: "x" }]));
		const { t, me } = await setup({ anthropic: fake.client });
		const trackId = await addTrack(t, me.userId);
		const { chatId } = await startChat(t, me, { purpose: "lesson", trackId, sectionKey: "1.1" });
		await turn(t, me, chatId, { type: "start" });
		const ok = await post(t, me, "/flashcards/generate", { chatId });
		expect(ok.status).toBe(200);
		expect(JSON.stringify(fake.judged[0]!.messages)).toContain("ordered, changeable");
		const other = await t.signUp();
		expect((await post(t, other, "/flashcards/generate", { chatId })).status).toBe(404);
	});

	it("says what to do when there is no AI, when the text is too short, when the reply is unusable and when the budget is used", async () => {
		const none = await setup();
		const res = await post(none.t, none.me, "/flashcards/generate", { text: LESSON });
		expect(res.status).toBe(503);
		expect(((await res.json()) as { error: string }).error).toMatch(/write cards by hand/i);

		const bad = await setup({ anthropic: scriptedClient([], () => ({ content: [text("I cannot do that.")] })).client });
		expect((await post(bad.t, bad.me, "/flashcards/generate", { text: "too short" })).status).toBe(400);
		const empty = await post(bad.t, bad.me, "/flashcards/generate", { text: LESSON });
		expect(empty.status).toBe(200);
		expect(await empty.json()).toEqual({ cards: [] });
	});

	it("refuses with the calm notice, before any model call, once the budget is used", async () => {
		const fake = scriptedClient([], () => reply([{ question: "Q?", answer: "A" }]));
		const { t, me } = await setup({ anthropic: fake.client });
		await recordUsage(t.db, { userId: me.userId, work: "turn", model: "claude-sonnet-5-5", usage: { output_tokens: 600_000 }, ownKey: false, now: t.deps.now!() });
		t.setNow(new Date("2026-03-10T12:45:00Z"));
		const res = await post(t, me, "/flashcards/generate", { text: LESSON });
		expect(res.status).toBe(402);
		expect(((await res.json()) as { code: string }).code).toBe("budget_used");
		expect(fake.judged).toHaveLength(0);
	});

	it("limits how often cards are made", async () => {
		const fake = scriptedClient([], () => reply([]));
		const { t, me } = await setup({ anthropic: fake.client });
		let last = 200;
		for (let i = 0; i < 11; i++) last = (await post(t, me, "/flashcards/generate", { text: LESSON })).status;
		expect(last).toBe(429);
		expect(fake.judged).toHaveLength(10);
	}, 60_000);
});
