import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import type { ChatModelView, ChatUsageView, ConnectionView } from "@renfy/core/connections";
import type { TutorStreamEvent } from "@renfy/core/contract";
import { aiUsage, chatMessages, subscriptions } from "@renfy/db";
import { entitlement } from "../src/services/budget.ts";
import { makeTestApp, type SignedUp, type TestApp } from "./helpers.ts";
import { addTrack, mcQuestion, scriptedClient, say, startChat, text, turn, use } from "./tutor-helpers.ts";

const sse = (...chunks: unknown[]) => chunks.map((c) => `data: ${typeof c === "string" ? c : JSON.stringify(c)}\n\n`).join("");
const say1 = (content: string, usage = { prompt_tokens: 200, completion_tokens: 40 }) =>
	new Response(sse({ id: "x", model: "gpt-4.1", choices: [{ delta: { content } }] }, { choices: [{ delta: {}, finish_reason: "stop" }] }, { choices: [], usage }, "[DONE]"));
const callTool = (name: string, args: unknown, id = "call_1", lead = "") =>
	new Response(sse(
		...(lead ? [{ choices: [{ delta: { content: lead } }] }] : []),
		{ choices: [{ delta: { tool_calls: [{ index: 0, id, function: { name, arguments: JSON.stringify(args) } }] } }] },
		{ choices: [{ delta: {}, finish_reason: "tool_calls" }] },
		{ choices: [], usage: { prompt_tokens: 300, completion_tokens: 60 } },
		"[DONE]",
	));

interface Sent {
	url: string;
	body: Record<string, any>;
}

async function setup(opts: { script: Array<(sent: Sent) => Response>; slots?: Record<string, unknown>; conn?: Record<string, unknown>; makeAnthropic?: never }) {
	const t = await makeTestApp();
	const me = await t.signUp();
	await t.db.update(subscriptions).set({ plan: "own_key", status: "active" }).where(eq(subscriptions.userId, me.userId));
	const sent: Sent[] = [];
	let i = 0;
	t.deps.outbound = {
		lookup: async () => ["93.184.216.34"],
		fetch: async (url, init) => {
			const body = init?.body ? JSON.parse(String(init.body)) : {};
			const s = { url, body };
			sent.push(s);
			const next = opts.script[i++];
			if (!next) throw new Error(`no scripted reply for call ${i} to ${url}`);
			return next(s);
		},
	};
	const created = await t.json<ConnectionView>(await t.request("/api/v1/connections", { method: "POST", headers: me.headers, json: { provider: "openai", apiKey: "sk-live-abcdef-1234", ...(opts.conn ?? {}) } }));
	await t.request("/api/v1/model-slots", { method: "PUT", headers: me.headers, json: { strong: { connectionId: created.id, model: "gpt-4.1" }, cheap: { connectionId: created.id, model: "gpt-4.1-mini" }, ...(opts.slots ?? {}) } });
	const trackId = await addTrack(t, me.userId);
	const { chatId } = await startChat(t, me, { purpose: "lesson", trackId, sectionKey: "1.1" });
	return { t, me, sent, chatId, connectionId: created.id };
}

const kinds = (events: TutorStreamEvent[]) => events.map((e) => e.type);

describe("a turn on the learner's own OpenAI key", () => {
	it("streams the answer, saves it in the stored format, and records usage that is not counted against Renfy's budget", async () => {
		const { t, me, sent, chatId } = await setup({ script: [() => say1("Hello from another model.")] });
		const { events } = await turn(t, me, chatId, { type: "start" });
		expect(events.at(-1)).toMatchObject({ type: "done", agent: "prober" });
		expect(events.some((e) => e.type === "text" && e.delta.includes("Hello"))).toBe(true);

		expect(sent[0]!.url).toBe("https://api.openai.com/v1/chat/completions");
		expect(sent[0]!.body.model).toBe("gpt-4.1");
		expect(sent[0]!.body.messages[0].role).toBe("system");
		const toolNames = sent[0]!.body.tools.map((x: any) => x.function.name);
		expect(toolNames).toContain("probe");
		expect(toolNames).toContain("web_fetch");
		expect(toolNames).not.toContain("web_search");
		expect(JSON.stringify(sent[0]!.body)).not.toContain("web_search_20260209");
		expect(JSON.stringify(sent[0]!.body.messages[0].content)).toMatch(/no search/i);

		const rows = await t.db.select().from(chatMessages).where(eq(chatMessages.chatId, chatId));
		expect(rows.at(-1)!.content).toEqual([{ type: "text", text: "Hello from another model." }]);

		const usage = await t.db.select().from(aiUsage).where(eq(aiUsage.userId, me.userId));
		expect(usage).toHaveLength(1);
		expect(usage[0]).toMatchObject({ ownKey: true, model: "gpt-4.1", inputTokens: 200, outputTokens: 40, usd: 0, estimated: true });
		const ent = await entitlement(t.db, t.env, me.userId, new Date("2026-03-10T12:00:00Z"));
		expect(ent.state).toBe("ok");
		expect(JSON.stringify(usage)).not.toContain("sk-live");
	});

	it("runs a question tool call and sends the learner's answer back as a tool message", async () => {
		const { t, me, sent, chatId } = await setup({ script: [() => callTool("probe", mcQuestion(), "call_q1", "A question."), () => say1("Good.")] });
		const first = await turn(t, me, chatId, { type: "start" });
		expect(first.events.at(-1)).toMatchObject({ type: "done", pending: "call_q1" });
		expect(JSON.stringify(first.events)).not.toContain("SECRET-EXPLANATION");
		const second = await turn(t, me, chatId, { type: "answer", toolUseId: "call_q1", answer: "b", confidence: 3 });
		expect(second.events.at(-1)).toMatchObject({ type: "done" });
		const msgs = sent[1]!.body.messages as any[];
		const assistant = msgs.find((m) => m.role === "assistant");
		expect(assistant.tool_calls[0]).toMatchObject({ id: "call_q1", function: { name: "probe" } });
		const tool = msgs.find((m) => m.role === "tool");
		expect(tool.tool_call_id).toBe("call_q1");
		expect(tool.content).toContain("correct");
	});

	it("reads a page for the model with the guarded web_fetch and carries on", async () => {
		const { t, me, sent, chatId } = await setup({
			script: [
				() => callTool("web_fetch", { url: "https://example.com/one" }, "call_w1"),
				(s) => (s.url.startsWith("https://example.com") ? new Response("<html><title>One</title><body><p>Page words here.</p></body></html>", { headers: { "content-type": "text/html" } }) : say1("")),
				() => say1("I read it."),
			],
		});
		const { events } = await turn(t, me, chatId, { type: "start" });
		expect(events.at(-1)).toMatchObject({ type: "done" });
		expect(sent[1]!.url).toBe("https://example.com/one");
		const last = sent.at(-1)!.body.messages as any[];
		expect(last.find((m) => m.role === "tool").content).toContain("Page words here.");
	});

	it("offers web_search only after the learner saves a search key, and runs it", async () => {
		const { t, me, sent, chatId } = await setup({
			script: [
				() => callTool("web_search", { query: "softmax" }, "call_s1"),
				() => Response.json({ results: [{ title: "S", url: "https://s.example/a", content: "found it" }] }),
				() => say1("Found."),
			],
		});
		await t.request("/api/v1/search-key", { method: "PUT", headers: me.headers, json: { engine: "tavily", apiKey: "tvly-secret-key-7788" } });
		await turn(t, me, chatId, { type: "start" });
		expect(sent[0]!.body.tools.map((x: any) => x.function.name)).toContain("web_search");
		expect(JSON.stringify(sent[0]!.body.messages[0].content)).not.toMatch(/no search/i);
		expect(sent[1]!.url).toBe("https://api.tavily.com/search");
		const last = sent.at(-1)!.body.messages as any[];
		expect(last.find((m) => m.role === "tool").content).toContain("found it");
	});

	it("drops the oldest turns for a small model and tells the learner", async () => {
		const { t, me, sent, chatId } = await setup({ script: [() => say1("ok"), () => say1("ok"), () => say1("ok")], conn: undefined, slots: {} });
		await t.deps.db.update((await import("@renfy/db")).modelConnections).set({ contextTokens: 6000 });
		await turn(t, me, chatId, { type: "start" });
		const long = "word ".repeat(1500);
		await turn(t, me, chatId, { type: "text", text: long });
		const third = await turn(t, me, chatId, { type: "text", text: long });
		const notice = third.events.find((e) => e.type === "notice") as { message: string } | undefined;
		expect(notice?.message).toMatch(/earliest|oldest/i);
		expect(JSON.stringify(sent[2]!.body.messages)).not.toContain("Teach me");
		// the saved chat keeps every message
		const rows = await t.db.select().from(chatMessages).where(eq(chatMessages.chatId, chatId));
		expect(rows.length).toBeGreaterThanOrEqual(5);
		expect(kinds(third.events).at(-1)).toBe("done");
	});

	it("uses the model a chat was pinned to, and says so in the chat's model view", async () => {
		const { t, me, sent, chatId, connectionId } = await setup({ script: [() => say1("pinned")] });
		const put = await t.request(`/api/v1/chats/${chatId}/model`, { method: "PUT", headers: me.headers, json: { connectionId, model: "o4-mini", thinking: "high" } });
		const view = await t.json<ChatModelView>(put);
		expect(view).toMatchObject({ model: "o4-mini", pinned: true, thinking: "high", own: true });
		await turn(t, me, chatId, { type: "start" });
		expect(sent[0]!.body).toMatchObject({ model: "o4-mini", reasoning_effort: "high" });
	});

	it("reports the chat's own spend, with tokens when the model has no price", async () => {
		const { t, me, chatId } = await setup({ script: [() => say1("hi")] });
		await turn(t, me, chatId, { type: "start" });
		const usage = await t.json<ChatUsageView>(await t.request(`/api/v1/chats/${chatId}/usage`, { headers: me.headers }));
		expect(usage).toMatchObject({ calls: 1, inputTokens: 200, outputTokens: 40, usd: null, partlyUnpriced: true, lastContextTokens: 240 });
		expect(usage.contextWindow).toBe(1_000_000);
	});

	it("keeps another learner's chat out of reach for the model and usage views", async () => {
		const { t, chatId } = await setup({ script: [] });
		const other = await t.signUp();
		await t.db.update(subscriptions).set({ plan: "own_key", status: "active" }).where(eq(subscriptions.userId, other.userId));
		expect((await t.request(`/api/v1/chats/${chatId}/usage`, { headers: other.headers })).status).toBe(404);
		expect((await t.request(`/api/v1/chats/${chatId}/model`, { headers: other.headers })).status).toBe(404);
	});

	it("tells the learner what to do when the provider refuses the key", async () => {
		const { t, me, chatId } = await setup({ script: [() => new Response("{}", { status: 401 })] });
		const { events } = await turn(t, me, chatId, { type: "start" });
		const err = events.at(-1) as { type: string; message: string };
		expect(err.type).toBe("error");
		expect(err.message).toMatch(/key/i);
		expect(err.message).toMatch(/Connections|settings/i);
	});
});

describe("plans that stay on Renfy's Claude key", () => {
	it("ignores saved connections once the learner is no longer on Your own AI", async () => {
		const fake = scriptedClient([say(text("From Renfy's key."))]);
		const t = await makeTestApp({ anthropic: fake.client });
		const me = await t.signUp();
		await t.db.update(subscriptions).set({ plan: "own_key", status: "active" }).where(eq(subscriptions.userId, me.userId));
		t.deps.outbound = { lookup: async () => ["93.184.216.34"], fetch: async () => { throw new Error("must not be called"); } };
		await t.request("/api/v1/connections", { method: "POST", headers: me.headers, json: { provider: "openai", apiKey: "sk-live-abcdef-1234" } });
		await t.db.update(subscriptions).set({ plan: "steady" }).where(eq(subscriptions.userId, me.userId));
		const trackId = await addTrack(t, me.userId);
		const { chatId } = await startChat(t, me, { purpose: "lesson", trackId, sectionKey: "1.1" });
		const { events } = await turn(t, me, chatId, { type: "start" });
		expect(events.at(-1)).toMatchObject({ type: "done" });
		expect(fake.calls).toHaveLength(1);
		const [row] = await t.db.select().from(aiUsage).where(eq(aiUsage.userId, me.userId));
		expect(row!.ownKey).toBe(false);
	});

	it("still runs a legacy Anthropic own key unchanged", async () => {
		const fake = scriptedClient([say(text("On the learner's Claude key."))]);
		const t = await makeTestApp({ makeAnthropic: () => fake.client });
		const me = await t.signUp();
		await t.db.update(subscriptions).set({ plan: "own_key", status: "active" }).where(eq(subscriptions.userId, me.userId));
		await t.request("/api/v1/billing/own-key", { method: "PUT", headers: me.headers, json: { key: "sk-ant-api03-abcdefghijkl" } });
		const trackId = await addTrack(t, me.userId);
		const { chatId } = await startChat(t, me, { purpose: "lesson", trackId, sectionKey: "1.1" });
		await turn(t, me, chatId, { type: "start" });
		const [row] = await t.db.select().from(aiUsage).where(eq(aiUsage.userId, me.userId));
		expect(row).toMatchObject({ ownKey: true, model: "claude-sonnet-5-5" });
	});
});
