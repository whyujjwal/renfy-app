/**
 * The model client behind "My computer": it turns a model request into a Connect request, relays the
 * events, and builds the same answer blocks every other client builds. Usage is recorded by the caller,
 * once, so this client writes none of its own.
 */
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { CONNECT_LIMITS, type ConnectEvent, type ConnectModelRequest, type CreatedConnectDevice } from "@renfy/core/connect";
import { aiUsage, connectJobs } from "@renfy/db";
import { ConnectModelClient, ConnectModelError, toConnectRequest } from "../src/services/models/connect-client.ts";
import type { ModelRequest } from "../src/services/models/types.ts";
import { makeTestApp, type SignedUp, type TestApp } from "./helpers.ts";

const REPORT = [
	{ id: "chatgpt", label: "ChatGPT", models: [{ id: "gpt-5", name: "GPT-5" }] },
	{ id: "local", label: "Local model server", models: [{ id: "org/llama3.2", name: "Llama 3.2" }] },
];
const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function pair(t: TestApp, me: SignedUp) {
	const res = await t.request("/api/v1/connect/devices", { method: "POST", headers: me.headers, json: { name: "Laptop" } });
	return t.json<CreatedConnectDevice>(res);
}

/** A computer that takes the next job, records what it was asked and answers with `events`. */
async function companion(t: TestApp, token: string, events: ConnectEvent[]): Promise<ConnectModelRequest> {
	for (let i = 0; i < 400; i++) {
		const res = await t.request("/api/v1/connect/poll", { method: "POST", headers: bearer(token), json: { providers: REPORT, waitSeconds: 0 } });
		if (res.status === 200) {
			const job = await t.json<{ jobId: string; request: ConnectModelRequest }>(res);
			await t.request(`/api/v1/connect/jobs/${job.jobId}/events`, { method: "POST", headers: bearer(token), json: { events: events.map((event, seq) => ({ seq, event })) } });
			return job.request;
		}
		await sleep(10);
	}
	throw new Error("no job arrived");
}

const base = (o: Partial<ModelRequest> = {}): ModelRequest => ({
	model: "chatgpt/gpt-5",
	system: "You are a tutor.",
	messages: [{ role: "user", content: [{ type: "text", text: "Hello" }] }],
	tools: [],
	maxTokens: 500,
	thinking: "high",
	cache: "default",
	...o,
});

async function setup(online = true) {
	const t = await makeTestApp();
	const me = await t.signUp();
	const dev = await pair(t, me);
	// The program has started: it reported what it offers.
	if (online) await t.request("/api/v1/connect/poll", { method: "POST", headers: bearer(dev.token), json: { providers: REPORT, waitSeconds: 0 } });
	const client = new ConnectModelClient({ deps: t.deps, userId: me.userId, chatId: null, run: { pollMs: 10, pickupTimeoutMs: 5000 } });
	return { t, me, dev, client };
}

describe("the request sent to the computer", () => {
	it("splits the model id at the first slash, maps tools, and leaves thinking out", () => {
		const r = toConnectRequest(base({ model: "local/org/llama3.2", tools: [{ name: "probe", description: "Ask", schema: { type: "object" } }] }));
		expect(r.provider).toBe("local");
		expect(r.model).toBe("org/llama3.2");
		expect(r.tools).toEqual([{ name: "probe", description: "Ask", input_schema: { type: "object" } }]);
		expect(JSON.stringify(r)).not.toContain("thinking");
	});

	it("sends only text, tool calls and tool results: a picture or PDF becomes a short note", () => {
		const r = toConnectRequest(
			base({
				messages: [
					{
						role: "user",
						content: [
							{ type: "text", text: "Look at this" },
							{ type: "image", source: { type: "base64", media_type: "image/png", data: "AAAA" } },
							{ type: "document", source: { type: "base64", media_type: "application/pdf", data: "BBBB" } },
						],
					},
					{ role: "assistant", content: [{ type: "thinking", thinking: "hmm", signature: "s" }, { type: "server_tool_use", id: "s1", name: "web_search", input: {} }, { type: "tool_use", id: "t1", name: "probe", input: { a: 1 } }] },
					{ role: "user", content: [{ type: "tool_result", tool_use_id: "t1", content: [{ type: "text", text: "one" }, { type: "text", text: "two" }] }] },
				],
			}),
		);
		const json = JSON.stringify(r);
		expect(json).not.toContain("AAAA");
		expect(json).not.toContain("BBBB");
		expect(json).not.toContain("thinking");
		expect(json).not.toContain("server_tool_use");
		expect(r.messages[0]!.content).toEqual([
			{ type: "text", text: "Look at this" },
			{ type: "text", text: "[A picture was shared here. This model cannot see pictures.]" },
			{ type: "text", text: "[A PDF was shared here. This model cannot read PDFs.]" },
		]);
		expect(r.messages[1]!.content).toEqual([{ type: "tool_use", id: "t1", name: "probe", input: { a: 1 } }]);
		expect(r.messages[2]!.content).toEqual([{ type: "tool_result", tool_use_id: "t1", content: "onetwo" }]);
	});

	it("never sends an empty message", () => {
		const r = toConnectRequest(
			base({
				messages: [
					{ role: "user", content: [{ type: "text", text: "Hi" }] },
					{ role: "assistant", content: [{ type: "thinking", thinking: "only thoughts", signature: "s" }] },
					{ role: "user", content: [{ type: "text", text: "" }] },
					{ role: "user", content: [{ type: "text", text: "Again" }] },
				],
			}),
		);
		expect(r.messages.every((m) => m.content.length > 0 && m.content.every((b) => b.type !== "text" || b.text.length > 0))).toBe(true);
		expect(r.messages.map((m) => m.role)).toEqual(["user", "user"]);
	});

	it("keeps inside Connect's limits, dropping the oldest messages first", () => {
		const many = Array.from({ length: 450 }, (_, i) => ({ role: (i % 2 === 0 ? "user" : "assistant") as "user" | "assistant", content: [{ type: "text", text: `m${i}` }] }));
		const r = toConnectRequest(
			base({
				system: "s".repeat(CONNECT_LIMITS.maxSystemChars + 50),
				messages: many,
				maxTokens: 999_999,
				tools: Array.from({ length: 70 }, (_, i) => ({ name: `tool_${i}`, description: "d", schema: {} })),
			}),
		);
		expect(r.system.length).toBe(CONNECT_LIMITS.maxSystemChars);
		expect(r.messages.length).toBeLessThanOrEqual(CONNECT_LIMITS.maxMessages);
		expect(r.messages[0]!.role).toBe("user");
		expect(JSON.stringify(r.messages.at(-1))).toContain("m449");
		expect(JSON.stringify(r.messages[0])).not.toContain('"m0"');
		expect(r.tools).toHaveLength(CONNECT_LIMITS.maxTools);
		expect(r.maxTokens).toBe(CONNECT_LIMITS.maxOutputTokens);
	});

	it("cuts one very long text and one very long block list", () => {
		const r = toConnectRequest(base({ messages: [{ role: "user", content: [{ type: "text", text: "x".repeat(CONNECT_LIMITS.maxTextChars + 10) }] }] }));
		expect((r.messages[0]!.content[0] as { text: string }).text.length).toBe(CONNECT_LIMITS.maxTextChars);
		const blocks = Array.from({ length: 250 }, (_, i) => ({ type: "text", text: `b${i}` }));
		expect(toConnectRequest(base({ messages: [{ role: "user", content: blocks }] })).messages[0]!.content.length).toBe(CONNECT_LIMITS.maxBlocksPerMessage);
	});

	it("starts at the beginning of a turn, so a tool result never loses its call", () => {
		const msgs: ModelRequest["messages"] = [];
		for (let i = 0; i < 201; i++) {
			msgs.push({ role: "user", content: [{ type: "text", text: `q${i}` }] });
			msgs.push({ role: "assistant", content: [{ type: "tool_use", id: `t${i}`, name: "probe", input: {} }] });
			msgs.push({ role: "user", content: [{ type: "tool_result", tool_use_id: `t${i}`, content: "ok" }] });
		}
		const r = toConnectRequest(base({ messages: msgs }));
		expect(r.messages.length).toBeLessThanOrEqual(CONNECT_LIMITS.maxMessages);
		const first = r.messages[0]!;
		expect(first.role).toBe("user");
		expect(first.content.some((b) => b.type === "tool_result")).toBe(false);
	});
});

describe("ConnectModelClient", () => {
	it("knows how much it can read", () => {
		const mk = (provider: string) => new ConnectModelClient({ deps: {} as never, userId: "u", model: `${provider}/x` });
		expect(mk("chatgpt").caps).toEqual({ anthropicFeatures: false, contextTokens: 128_000 });
		expect(mk("local").caps).toEqual({ anthropicFeatures: false, contextTokens: 32_000 });
		expect(new ConnectModelClient({ deps: {} as never, userId: "u", model: "claude-code/claude-sonnet-5-5" }).caps).toEqual({ anthropicFeatures: false, contextTokens: 200_000 });
		expect(new ConnectModelClient({ deps: {} as never, userId: "u", model: "chatgpt/gpt-5" }).caps.contextTokens).toBe(400_000);
	});

	it("streams text, then returns text and tool calls with usage, and writes no usage row itself", async () => {
		const { t, me, dev, client } = await setup();
		const seen: string[] = [];
		const statuses: string[] = [];
		const answering = companion(t, dev.token, [
			{ type: "text", text: "Hel" },
			{ type: "text", text: "lo" },
			{ type: "tool_call", id: "call_1", name: "probe", input: { q: 1 } },
			{ type: "usage", inputTokens: 120, outputTokens: 30 },
			{ type: "stop", reason: "tool_use" },
		]);
		const result = await client.stream(base({ tools: [{ name: "probe", description: "Ask", schema: { type: "object" } }] }), {
			onText: (i, d) => seen.push(`${i}:${d}`),
			onStatus: (s) => statuses.push(s),
		});
		const sent = await answering;
		expect(sent).toMatchObject({ provider: "chatgpt", model: "gpt-5", system: "You are a tutor." });
		expect(seen).toEqual(["0:Hel", "0:lo"]);
		expect(statuses).toEqual(["writing"]);
		expect(result.content).toEqual([
			{ type: "text", text: "Hello" },
			{ type: "tool_use", id: "call_1", name: "probe", input: { q: 1 } },
		]);
		expect(result.stopReason).toBe("tool_use");
		expect(result.model).toBe("connect:chatgpt/gpt-5");
		expect(result.usage).toEqual({ input_tokens: 120, output_tokens: 30 });
		expect(await t.db.select().from(aiUsage).where(eq(aiUsage.userId, me.userId))).toHaveLength(0);
	});

	it("turns Connect's own sentence into the error the learner sees", async () => {
		const { t, me } = await setup(false); // paired, but the program never polled: offline
		const client = new ConnectModelClient({ deps: t.deps, userId: me.userId, run: { pollMs: 10 } });
		const err = await client.stream(base()).catch((e) => e);
		expect(err).toBeInstanceOf(ConnectModelError);
		expect(err.message).toBe("My computer is not connected. Start Renfy Connect on your computer, then try again.");
	});

	it("carries an error the computer reported", async () => {
		const { t, dev, client } = await setup();
		void companion(t, dev.token, [{ type: "error", message: "Sign in to ChatGPT again on your computer." }]);
		await expect(client.stream(base())).rejects.toThrow("Sign in to ChatGPT again on your computer.");
	});

	it("complete() joins the text and sends no tools", async () => {
		const { t, dev, client } = await setup();
		const answering = companion(t, dev.token, [{ type: "text", text: "A" }, { type: "text", text: "B" }, { type: "usage", inputTokens: 10, outputTokens: 2 }, { type: "stop", reason: "end_turn" }]);
		const out = await client.complete({ model: "chatgpt/gpt-5", system: "s", messages: [{ role: "user", content: [{ type: "text", text: "go" }] }], maxTokens: 50 });
		expect((await answering).tools).toEqual([]);
		expect(out).toEqual({ text: "AB", model: "connect:chatgpt/gpt-5", usage: { input_tokens: 10, output_tokens: 2 } });
	});

	it("a cancelled call cancels the job", async () => {
		const { t, dev, client } = await setup();
		const ctl = new AbortController();
		const p = client.stream(base({ signal: ctl.signal })).catch((e) => e);
		await sleep(80);
		ctl.abort();
		const err = await p;
		expect(err).toBeInstanceOf(Error);
		const jobs = await t.db.select().from(connectJobs);
		expect(jobs[0]!.status).toBe("cancelled");
	});
});
