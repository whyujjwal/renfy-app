import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { aiUsage, chatMessages, chats, sectionReviews } from "@renfy/db";
import { recordUsage } from "../src/services/metering.ts";
import { saveSectionUpdate } from "../src/services/learner.ts";
import { finishReview } from "../src/services/tutor/review.ts";
import { makeTestApp } from "./helpers.ts";
import { addTrack, getChat, mcQuestion, say, scriptedClient, startChat, text, turn, use } from "./tutor-helpers.ts";

async function lesson(overrides: Parameters<typeof makeTestApp>[0] = {}) {
	const t = await makeTestApp(overrides);
	const me = await t.signUp();
	const trackId = await addTrack(t, me.userId);
	const { chatId } = await startChat(t, me, { purpose: "lesson", trackId, sectionKey: "1.1" });
	return { t, me, trackId, chatId };
}

describe("starting a chat", () => {
	it("builds the opening from the section and shows the learner a quiet page", async () => {
		const { t, me, trackId, chatId } = await lesson();
		const rows = await t.db.select().from(chatMessages).where(eq(chatMessages.chatId, chatId));
		expect(rows).toHaveLength(1);
		const opening = JSON.stringify(rows[0]!.content);
		expect(opening).toContain("https://example.com/one");
		expect(opening).toContain("web_fetch");
		const view = await getChat(t, me, chatId);
		expect(view).toMatchObject({ agent: "prober", running: false, items: [], pending: null, review: null });
		expect(view.title).toBe("TT 1.1: First");
		expect(view.section).toMatchObject({ trackId, key: "1.1", title: "First", kind: "lesson", done: false, trackTitle: "Test track" });
	});

	it("uses the practitioner for workouts and reviews, and refuses a review before the section is done", async () => {
		const { t, me, trackId } = await lesson();
		const workout = await startChat(t, me, { purpose: "workout", trackId, sectionKey: "1.1" });
		expect((await getChat(t, me, workout.chatId)).agent).toBe("practitioner");
		const early = await startChat(t, me, { purpose: "review", trackId, sectionKey: "1.1" });
		expect(early.res.status).toBe(400);
		await saveSectionUpdate(t.db, me.userId, trackId, "1.1", { done: true }, new Date("2026-03-10T12:00:00Z"));
		const review = await startChat(t, me, { purpose: "review", trackId, sectionKey: "1.1", sure: 2 });
		expect(review.res.status).toBe(200);
		const [row] = await t.db.select().from(sectionReviews).where(eq(sectionReviews.chatId, review.chatId));
		expect(row).toMatchObject({ sure: 2, verdict: null });
	});

	it("starts a free chat from a topic, and asks for one", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const none = await startChat(t, me, { purpose: "free" });
		expect(none.res.status).toBe(400);
		const free = await startChat(t, me, { purpose: "free", topic: "Why is the sky blue" });
		expect((await getChat(t, me, free.chatId)).title).toBe("Why is the sky blue");
	});

	it("lists recent chats, newest first", async () => {
		const { t, me, trackId } = await lesson();
		await startChat(t, me, { purpose: "workout", trackId, sectionKey: "1.2" });
		const list = await t.json<Array<{ title: string }>>(await t.request("/api/v1/chats?limit=1", { headers: me.headers }));
		expect(list).toHaveLength(1);
	});
});

describe("a turn", () => {
	it("hides the answer and explanation until the question is answered, then grades on the server", async () => {
		const fake = scriptedClient([
			say(text("A first question."), use("probe", mcQuestion(), "toolu_q1")),
			say(text("Good. Now the second.")),
		]);
		const { t, me, chatId } = await lesson({ anthropic: fake.client });
		const first = await turn(t, me, chatId, { type: "start" });
		expect(first.events.at(-1)).toMatchObject({ type: "done", agent: "prober", pending: "toolu_q1" });
		expect(first.events.some((e) => e.type === "text" && e.delta.includes("A first"))).toBe(true);
		const item = first.events.find((e) => e.type === "item");
		expect(JSON.stringify(item)).not.toContain("SECRET-EXPLANATION");

		const open = await getChat(t, me, chatId);
		expect(open.pending).toBe("toolu_q1");
		expect(JSON.stringify(open)).not.toContain("SECRET-EXPLANATION");
		expect(JSON.stringify(open)).not.toContain("correctAnswer");

		const second = await turn(t, me, chatId, { type: "answer", toolUseId: "toolu_q1", answer: "b", confidence: 3 });
		expect(second.events.at(-1)).toMatchObject({ type: "done", pending: null });
		// The model was told the result the server worked out.
		const sent = JSON.stringify(fake.calls[1]!.messages);
		expect(sent).toContain("correct");
		const done = await getChat(t, me, chatId);
		const q = done.items.find((i) => i.type === "question");
		expect(q).toMatchObject({ answered: { answer: ["b"], correct: true, confidence: 3, correctAnswer: "Second claim" } });
		expect(JSON.stringify(q)).toContain("SECRET-EXPLANATION");
	});

	it("marks a wrong pick wrong and a don't know as neither", async () => {
		const fake = scriptedClient([say(use("probe", mcQuestion(), "q1")), say(text("ok")), say(use("probe", mcQuestion(), "q2")), say(text("ok"))]);
		const { t, me, chatId } = await lesson({ anthropic: fake.client });
		await turn(t, me, chatId, { type: "start" });
		await turn(t, me, chatId, { type: "answer", toolUseId: "q1", answer: "a" });
		await turn(t, me, chatId, { type: "text", text: "go on" });
		const wrongNow = await getChat(t, me, chatId);
		expect(wrongNow.items.find((i) => i.type === "question" && i.id === "q1")).toMatchObject({ answered: { correct: false } });
		await turn(t, me, chatId, { type: "answer", toolUseId: "q2", answer: "", dontKnow: true });
		const after = await getChat(t, me, chatId);
		expect(after.items.find((i) => i.type === "question" && i.id === "q2")).toMatchObject({ answered: { dontKnow: true, correct: false } });
	});

	it("rejects an answer that is not waiting, or not one of the options", async () => {
		const fake = scriptedClient([say(use("probe", mcQuestion(), "q1"))]);
		const { t, me, chatId } = await lesson({ anthropic: fake.client });
		await turn(t, me, chatId, { type: "start" });
		const wrongId = await turn(t, me, chatId, { type: "answer", toolUseId: "nope", answer: "a" });
		expect(wrongId.res.status).toBe(400);
		const wrongValue = await turn(t, me, chatId, { type: "answer", toolUseId: "q1", answer: "zzz" });
		expect(wrongValue.res.status).toBe(400);
		expect(await t.json(wrongValue.res)).toEqual({ error: "That is not one of the options" });
		expect((await getChat(t, me, chatId)).running).toBe(false);
	});

	it("passes the lesson to the teacher on probe_done and runs the teacher's first turn in the same request", async () => {
		const fake = scriptedClient([
			say(use("probe", mcQuestion(), "q1")),
			say(text("That is enough."), use("probe_done", { assessment: { strands: [{ strand: "Basics", assessment: "Solid." }] } }, "done1")),
			say(text("Here is the plan."), use("plan_init", { mermaid: "graph TD\n  a[Start] --> b[Middle]\n  b --> c[Goal]" }, "plan1")),
			say(text("Does this plan look right?")),
		]);
		const { t, me, chatId } = await lesson({ anthropic: fake.client });
		await turn(t, me, chatId, { type: "start" });
		const { events } = await turn(t, me, chatId, { type: "answer", toolUseId: "q1", answer: "b" });
		expect(events.at(-1)).toMatchObject({ type: "done", agent: "teacher" });
		expect(fake.calls).toHaveLength(4);
		const names = (c: Record<string, unknown>) => (c.tools as Array<{ name: string }>).map((x) => x.name);
		expect(names(fake.calls[0]!)).toContain("probe_done");
		expect(names(fake.calls[2]!)).toContain("plan_init");
		expect(names(fake.calls[2]!)).not.toContain("probe_done");
		expect(JSON.stringify(fake.calls[2]!.system)).not.toEqual(JSON.stringify(fake.calls[0]!.system));
		const view = await getChat(t, me, chatId);
		expect(view.agent).toBe("teacher");
		const plan = view.items.find((i) => i.type === "plan");
		expect(plan).toMatchObject({ nodes: [{ id: "a" }, { id: "b" }, { id: "c" }] });
		expect(view.items.at(-1)).toMatchObject({ type: "tutor", markdown: "Does this plan look right?" });
		const [row] = await t.db.select().from(chats).where(eq(chats.id, chatId));
		expect(row!.agent).toBe("teacher");
	});

	it("sends the model's request in the shape the plan asks for", async () => {
		const fake = scriptedClient([say(text("Hello."))]);
		const { t, me, chatId } = await lesson({ anthropic: fake.client });
		await turn(t, me, chatId, { type: "start" });
		const p = fake.calls[0]!;
		expect(p).toMatchObject({
			model: "claude-sonnet-5-5",
			max_tokens: 16000,
			output_config: { effort: "medium" },
			betas: ["server-side-fallback-2026-07-01", "compact-2026-01-12"],
			fallbacks: "default",
			context_management: { edits: [{ type: "compact_20260112" }] },
			tool_choice: { type: "auto", disable_parallel_tool_use: true },
		});
		expect((p.system as Array<{ cache_control: unknown }>)[0]!.cache_control).toEqual({ type: "ephemeral" });
		const tools = p.tools as Array<{ name: string; type?: string; strict?: boolean; eager_input_streaming?: boolean }>;
		expect(tools.filter((x) => x.strict).every((x) => x.eager_input_streaming)).toBe(true);
		expect(tools.map((x) => x.type).filter(Boolean)).toEqual(["web_search_20260209", "web_fetch_20260209"]);
	});

	it("tells the model when a quiz names a node that is not in the plan, and lets it try again", async () => {
		const fake = scriptedClient([
			say(use("plan_init", { mermaid: "graph TD\n  a[One] --> b[Two]" }, "p1")),
			say(use("quiz", { ...mcQuestion(), stage: "check", nodeId: "zzz" }, "bad")),
			say(use("quiz", { ...mcQuestion(), stage: "check", nodeId: "b" }, "good")),
		]);
		const { t, me, chatId } = await lesson({ anthropic: fake.client });
		await t.db.update(chats).set({ agent: "teacher" }).where(eq(chats.id, chatId));
		const { events } = await turn(t, me, chatId, { type: "start" });
		expect(events.at(-1)).toMatchObject({ type: "done", pending: "good" });
		expect(JSON.stringify(fake.calls[2]!.messages)).toContain("nodeId must be one of");
		const view = await getChat(t, me, chatId);
		expect(view.items.filter((i) => i.type === "question").map((i) => i.id)).toEqual(["good"]);
		expect(view.items.find((i) => i.type === "plan")).toMatchObject({ current: "b" });
	});

	it("keeps the results of other tool calls until the learner answers", async () => {
		const fake = scriptedClient([
			say(text("Plan and question."), use("plan_init", { mermaid: "graph TD\n  a[One] --> b[Two]" }, "p1"), use("quiz", { ...mcQuestion(), stage: "predict", nodeId: "a" }, "q1")),
			say(text("Thanks.")),
		]);
		const { t, me, chatId } = await lesson({ anthropic: fake.client });
		await t.db.update(chats).set({ agent: "teacher" }).where(eq(chats.id, chatId));
		await turn(t, me, chatId, { type: "start" });
		const { events } = await turn(t, me, chatId, { type: "answer", toolUseId: "q1", answer: "b" });
		expect(events.at(-1)).toMatchObject({ type: "done" });
		const second = JSON.stringify(fake.calls[1]!.messages);
		expect(second).toContain("Plan saved");
		expect(second).toContain('"tool_use_id":"p1"');
	});

	it("counts a typed reply as the answer to an open question", async () => {
		const fake = scriptedClient([say(use("ask_user_question", { question: "What is your goal?" }, "ask1")), say(text("Got it."))]);
		const { t, me, chatId } = await lesson({ anthropic: fake.client });
		await turn(t, me, chatId, { type: "start" });
		await turn(t, me, chatId, { type: "text", text: "I want to build a game" });
		const view = await getChat(t, me, chatId);
		expect(view.items.find((i) => i.type === "question")).toMatchObject({ tool: "ask", answered: { answer: "I want to build a game" } });
		expect(view.pending).toBeNull();
	});

	it("refuses a second turn while one is running, and lets a dead one go after ten minutes", async () => {
		const fake = scriptedClient([say(text("Hello again."))]);
		const { t, me, chatId } = await lesson({ anthropic: fake.client });
		await t.db.update(chats).set({ running: true, runningSince: t.deps.now!() }).where(eq(chats.id, chatId));
		const busy = await turn(t, me, chatId, { type: "start" });
		expect(busy.res.status).toBe(409);
		expect(await t.json(busy.res)).toEqual({ error: "The tutor is still answering" });
		expect(fake.used).toBe(0);
		expect((await getChat(t, me, chatId)).running).toBe(true);
		t.setNow(new Date("2026-03-10T12:11:00Z"));
		const ok = await turn(t, me, chatId, { type: "start" });
		expect(ok.res.status).toBe(200);
		expect((await getChat(t, me, chatId)).running).toBe(false);
	});

	it("records usage for every call, with the dollars", async () => {
		const fake = scriptedClient([
			{ ...say(use("plan_init", { mermaid: "graph TD\n  a[One] --> b[Two]" })), usage: { input_tokens: 1000, output_tokens: 500 } },
			{ ...say(text("Done.")), usage: { input_tokens: 2000, output_tokens: 100, cache_read_input_tokens: 10_000 } },
		]);
		const { t, me, chatId } = await lesson({ anthropic: fake.client });
		await t.db.update(chats).set({ agent: "teacher" }).where(eq(chats.id, chatId));
		await turn(t, me, chatId, { type: "start" });
		const rows = await t.db.select().from(aiUsage).where(eq(aiUsage.userId, me.userId));
		expect(rows).toHaveLength(2);
		expect(rows.every((r) => r.work === "turn" && r.chatId === chatId && !r.ownKey)).toBe(true);
		const total = rows.reduce((n, r) => n + r.usd, 0);
		expect(total).toBeCloseTo((1000 * 2 + 500 * 10 + 2000 * 2 + 100 * 10 + 10_000 * 0.2) / 1e6, 6);
	});

	it("finishes and saves the turn even when the client hangs up mid-stream", async () => {
		const long = "A long explanation that keeps coming. ".repeat(12);
		const fake = scriptedClient([{ ...say(text(long)), pause: 4 }]);
		const { t, me, chatId } = await lesson({ anthropic: fake.client });
		const res = await t.request(`/api/v1/chats/${chatId}/turns`, { method: "POST", headers: me.headers, json: { type: "start" } });
		const reader = res.body!.getReader();
		await reader.read();
		await reader.cancel();
		let view = await getChat(t, me, chatId);
		for (let i = 0; i < 100 && view.running; i++) {
			await new Promise((r) => setTimeout(r, 20));
			view = await getChat(t, me, chatId);
		}
		expect(view.running).toBe(false);
		expect(view.items.at(-1)).toMatchObject({ type: "tutor", markdown: long.trim() });
	});

	it("takes the learner's words back when the model fails, so they can send them again", async () => {
		const fake = scriptedClient([say(use("ask_user_question", { question: "Goal?" }, "ask1")), { content: [], stop_reason: "end_turn", throws: Object.assign(new Error("slow down"), { status: 429 }) }, say(text("Back again."))]);
		const { t, me, chatId } = await lesson({ anthropic: fake.client });
		await turn(t, me, chatId, { type: "start" });
		const failed = await turn(t, me, chatId, { type: "text", text: "Learn Python" });
		expect(failed.events.at(-1)).toMatchObject({ type: "error", code: "busy" });
		const view = await getChat(t, me, chatId);
		expect(view.running).toBe(false);
		expect(view.pending).toBe("ask1");
		const retry = await turn(t, me, chatId, { type: "text", text: "Learn Python" });
		expect(retry.events.at(-1)).toMatchObject({ type: "done" });
	});

	it("drops a tool call cut off by max_tokens and says so", async () => {
		const fake = scriptedClient([{ content: [text("Part of an answer"), use("probe", { question: "half" })], stop_reason: "max_tokens" }]);
		const { t, me, chatId } = await lesson({ anthropic: fake.client });
		const { events } = await turn(t, me, chatId, { type: "start" });
		expect(events.some((e) => e.type === "error" && e.code === "max_tokens")).toBe(true);
		const view = await getChat(t, me, chatId);
		expect(view.pending).toBeNull();
		expect(view.items.some((i) => i.type === "question")).toBe(false);
	});

	it("says calmly that the tutor can't help when the model refuses", async () => {
		const fake = scriptedClient([{ content: [], stop_reason: "refusal" }]);
		const { t, me, chatId } = await lesson({ anthropic: fake.client });
		const { events } = await turn(t, me, chatId, { type: "start" });
		expect(events.at(-1)).toMatchObject({ type: "error", code: "refusal" });
		expect((await getChat(t, me, chatId)).running).toBe(false);
	});

	it("validates the body", async () => {
		const { t, me, chatId } = await lesson();
		const bad = await t.request(`/api/v1/chats/${chatId}/turns`, { method: "POST", headers: me.headers, json: { type: "text", text: "" } });
		expect(bad.status).toBe(400);
		const badStart = await t.request("/api/v1/chats", { method: "POST", headers: me.headers, json: { purpose: "nope" } });
		expect(badStart.status).toBe(400);
		const early = await turn(t, me, chatId, { type: "text", text: "hi" });
		expect(early.res.status).toBe(200);
	});
});

describe("the budget", () => {
	it("refuses with the calm notice before any model call once the budget is gone", async () => {
		const fake = scriptedClient([say(text("never"))]);
		const { t, me, chatId } = await lesson({ anthropic: fake.client });
		await recordUsage(t.db, { userId: me.userId, work: "turn", model: "claude-sonnet-5-5", usage: { output_tokens: 600_000 }, ownKey: false, now: t.deps.now!() });
		t.setNow(new Date("2026-03-10T12:45:00Z"));
		const res = await turn(t, me, chatId, { type: "start" });
		expect(res.res.status).toBe(402);
		const body = await t.json<{ error: string; code: string; notice: { title: string; body: string; ask: string } }>(res.res);
		expect(body.code).toBe("budget_used");
		expect(body.notice.title).toBeTruthy();
		expect(fake.used).toBe(0);
		expect((await getChat(t, me, chatId)).running).toBe(false);
	});

	it("lets a lesson in progress finish but refuses to start a new one", async () => {
		const fake = scriptedClient([say(text("Still here."))]);
		const { t, me, trackId, chatId } = await lesson({ anthropic: fake.client });
		await recordUsage(t.db, { userId: me.userId, work: "turn", model: "claude-sonnet-5-5", usage: { output_tokens: 350_000 }, ownKey: false, now: t.deps.now!() });
		const fresh = await startChat(t, me, { purpose: "lesson", trackId, sectionKey: "1.2" });
		expect(fresh.res.status).toBe(402);
		expect(((await t.json<{ notice: unknown }>(fresh.res)).notice)).toBeTruthy();
		const going = await turn(t, me, chatId, { type: "start" });
		expect(going.res.status).toBe(200);
		expect(going.events.at(-1)).toMatchObject({ type: "done" });
	});
});

describe("the simulated tutor", () => {
	it("runs a whole lesson with no AI key: probe, plan, teach, quiz, and costs nothing", async () => {
		const { t, me, chatId } = await lesson();
		const first = await turn(t, me, chatId, { type: "start" });
		const q = first.events.find((e) => e.type === "item" && e.item.type === "question");
		expect(q).toBeTruthy();
		const qid = (q as { item: { id: string } }).item.id;
		const next = await turn(t, me, chatId, { type: "answer", toolUseId: qid, answer: "b" });
		expect(next.events.at(-1)).toMatchObject({ type: "done", agent: "teacher" });
		const mid = await getChat(t, me, chatId);
		expect(mid.agent).toBe("teacher");
		const plan = mid.items.find((i) => i.type === "plan");
		expect(plan).toMatchObject({ nodes: [{ id: "start" }, { id: "core" }, { id: "use" }] });
		const sample = mid.items.filter((i) => i.type === "tutor").map((i) => (i as { markdown: string }).markdown).join(" ");
		expect(sample).toContain("This is a sample lesson because no AI key is set up");
		expect(mid.pending).toBeTruthy();
		const last = await turn(t, me, chatId, { type: "answer", toolUseId: mid.pending!, answer: "a" });
		expect(last.events.at(-1)).toMatchObject({ type: "done", pending: null });
		expect(await t.db.select().from(aiUsage)).toHaveLength(0);
	});

	it("runs a workout: one problem, the thinking, then the verdict and the model solution", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const trackId = await addTrack(t, me.userId);
		const { chatId } = await startChat(t, me, { purpose: "workout", trackId, sectionKey: "1.1" });
		const posed = await turn(t, me, chatId, { type: "start" });
		expect(posed.events.at(-1)).toMatchObject({ type: "done", agent: "practitioner" });
		let view = await getChat(t, me, chatId);
		expect(view.items.find((i) => i.type === "problem")).toMatchObject({ open: true });
		expect(JSON.stringify(view)).not.toContain("A good answer names the main idea");
		expect(view.pending).toBe(view.items.find((i) => i.type === "problem")!.id);
		const worked = await turn(t, me, chatId, { type: "thinking", text: "It is about the main idea and what it is for." });
		expect(worked.events.at(-1)).toMatchObject({ type: "done", pending: null });
		view = await getChat(t, me, chatId);
		expect(view.items.map((i) => i.type)).toEqual(["tutor", "problem", "thinking", "conclusion", "tutor"]);
		expect(view.items.find((i) => i.type === "problem")).toMatchObject({ open: false });
		expect(view.items.find((i) => i.type === "conclusion")).toMatchObject({ outcome: "solved", modelSolution: expect.stringContaining("main idea") });
		const more = await turn(t, me, chatId, { type: "next" });
		expect(more.events.at(-1)).toMatchObject({ type: "done" });
	});

	it("dismisses an open problem when the learner asks for the next one", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const trackId = await addTrack(t, me.userId);
		const { chatId } = await startChat(t, me, { purpose: "workout", trackId, sectionKey: "1.1" });
		await turn(t, me, chatId, { type: "start" });
		await turn(t, me, chatId, { type: "next" });
		const view = await getChat(t, me, chatId);
		expect(view.items.find((i) => i.type === "conclusion")).toMatchObject({ outcome: "dismissed" });
		expect(view.items.find((i) => i.type === "problem")).toMatchObject({ open: false });
	});

	it("finishes a review with a verdict and the next due day", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const trackId = await addTrack(t, me.userId);
		await saveSectionUpdate(t.db, me.userId, trackId, "1.1", { done: true }, t.deps.now!());
		const { chatId } = await startChat(t, me, { purpose: "review", trackId, sectionKey: "1.1", sure: 3 });
		await turn(t, me, chatId, { type: "start" });
		await turn(t, me, chatId, { type: "thinking", text: "The main idea, and what it is for." });
		const res = await t.request(`/api/v1/chats/${chatId}/finish-review`, { method: "POST", headers: me.headers });
		expect(res.status).toBe(200);
		const body = await t.json<{ verdict: string; why: string; nextDue: string }>(res);
		expect(body.verdict).toBe("got");
		expect(body.nextDue).toMatch(/^\d{4}-\d{2}-\d{2}$/);
		const view = await getChat(t, me, chatId);
		expect(view.review).toEqual({ verdict: "got", why: body.why });
	});
});

describe("finishing a review with the helper model", () => {
	async function reviewed(judge: Parameters<typeof scriptedClient>[1]) {
		const fake = scriptedClient([say(use("problem", { statement: "Solve it.", mode: "recall", modelSolution: "42" }, "pr1")), say(text("Check that again."))], judge);
		const t = await makeTestApp({ anthropic: fake.client });
		const me = await t.signUp();
		const trackId = await addTrack(t, me.userId);
		await saveSectionUpdate(t.db, me.userId, trackId, "1.1", { done: true }, t.deps.now!());
		const { chatId } = await startChat(t, me, { purpose: "review", trackId, sectionKey: "1.1" });
		await turn(t, me, chatId, { type: "start" });
		await turn(t, me, chatId, { type: "thinking", text: "I think it is 42." });
		return { fake, t, me, chatId };
	}

	it("saves the verdict once, uses the helper model, and meters it", async () => {
		const { fake, t, me, chatId } = await reviewed(() => ({ content: [text("VERDICT: shaky\nWHY: You got there with a hint.")] }));
		const first = await t.json<{ verdict: string }>(await t.request(`/api/v1/chats/${chatId}/finish-review`, { method: "POST", headers: me.headers }));
		const again = await t.json<{ verdict: string }>(await t.request(`/api/v1/chats/${chatId}/finish-review`, { method: "POST", headers: me.headers }));
		expect(first.verdict).toBe("shaky");
		expect(again.verdict).toBe("shaky");
		expect(fake.judged).toHaveLength(1);
		expect(fake.judged[0]!.model).toBe("claude-haiku-5-5");
		expect(fake.judged[0]).not.toHaveProperty("tool_choice");
		const [row] = await t.db.select().from(sectionReviews).where(eq(sectionReviews.chatId, chatId));
		expect(row).toMatchObject({ verdict: "shaky", note: "You got there with a hint." });
	});

	it("closes ungraded when the answer can't be read or takes too long", async () => {
		const bad = await reviewed(() => ({ content: [text("I think they did well!")] }));
		const res = await bad.t.json<{ verdict: unknown; why: unknown }>(await bad.t.request(`/api/v1/chats/${bad.chatId}/finish-review`, { method: "POST", headers: bad.me.headers }));
		expect(res).toMatchObject({ verdict: null, why: null });

		const slow = await reviewed(() => new Promise(() => undefined));
		const out = await finishReview(slow.t.deps, slow.me.userId, slow.chatId, { timeoutMs: 40 });
		expect(out.verdict).toBeNull();
		const [row] = await slow.t.db.select().from(sectionReviews).where(eq(sectionReviews.chatId, slow.chatId));
		expect(row!.verdict).toBeNull();
	});

	it("only finishes review chats", async () => {
		const { t, me, chatId } = await lesson();
		const res = await t.request(`/api/v1/chats/${chatId}/finish-review`, { method: "POST", headers: me.headers });
		expect(res.status).toBe(400);
	});
});

describe("whose chat it is", () => {
	it("answers 404 when another learner guesses a chat id, and 404 for their track", async () => {
		const { t, me, trackId, chatId } = await lesson();
		const other = await t.signUp();
		for (const [method, path] of [
			["GET", `/api/v1/chats/${chatId}`],
			["POST", `/api/v1/chats/${chatId}/turns`],
			["POST", `/api/v1/chats/${chatId}/finish-review`],
			["DELETE", `/api/v1/chats/${chatId}`],
		] as const) {
			const res = await t.request(path, { method, headers: other.headers, ...(method === "POST" && path.endsWith("turns") ? { json: { type: "start" } } : {}) });
			expect(res.status, `${method} ${path}`).toBe(404);
		}
		const steal = await startChat(t, other, { purpose: "lesson", trackId, sectionKey: "1.1" });
		expect(steal.res.status).toBe(404);
		const mine = await getChat(t, me, chatId);
		expect(mine.id).toBe(chatId);
		const list = await t.json<unknown[]>(await t.request("/api/v1/chats", { headers: other.headers }));
		expect(list).toEqual([]);
	});

	it("answers 401 when signed out", async () => {
		const { t, chatId } = await lesson();
		for (const [method, path] of [
			["GET", "/api/v1/chats"],
			["POST", "/api/v1/chats"],
			["GET", `/api/v1/chats/${chatId}`],
			["POST", `/api/v1/chats/${chatId}/turns`],
			["POST", `/api/v1/chats/${chatId}/finish-review`],
			["DELETE", `/api/v1/chats/${chatId}`],
		] as const) {
			const res = await t.request(path, { method });
			expect(res.status, `${method} ${path}`).toBe(401);
		}
	});

	it("deletes a chat and its messages", async () => {
		const { t, me, chatId } = await lesson();
		const res = await t.request(`/api/v1/chats/${chatId}`, { method: "DELETE", headers: me.headers });
		expect(res.status).toBe(200);
		expect(await t.db.select().from(chatMessages).where(eq(chatMessages.chatId, chatId))).toHaveLength(0);
		expect((await t.request(`/api/v1/chats/${chatId}`, { headers: me.headers })).status).toBe(404);
	});
});
