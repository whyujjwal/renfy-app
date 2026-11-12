import { describe, expect, it } from "vitest";
import { OpenAiClient, OpenAiError } from "../src/services/models/openai.ts";

const sse = (...chunks: unknown[]) => chunks.map((c) => `data: ${typeof c === "string" ? c : JSON.stringify(c)}\n\n`).join("");
const respond = (body: string, status = 200) => new Response(body, { status, headers: { "content-type": "text/event-stream" } });

function client(fake: (url: string, init: RequestInit) => Response | Promise<Response>, over: Partial<ConstructorParameters<typeof OpenAiClient>[0]> = {}) {
	const calls: Array<{ url: string; body: Record<string, unknown>; headers: Record<string, string> }> = [];
	const c = new OpenAiClient({
		provider: "openai",
		baseUrl: "https://api.example.com/v1",
		apiKey: "sk-test-key-1234",
		contextTokens: 128_000,
		fetch: async (url, init) => {
			const headers: Record<string, string> = {};
			new Headers(init?.headers).forEach((v, k) => (headers[k] = v));
			calls.push({ url, body: init?.body ? JSON.parse(String(init.body)) : {}, headers });
			return fake(url, init ?? {});
		},
		...over,
	});
	return { c, calls };
}

const req = { model: "gpt-x", system: "sys", messages: [{ role: "user" as const, content: [{ type: "text", text: "hi" }] }], tools: [{ name: "probe", description: "d", schema: { type: "object", properties: {} } }], maxTokens: 1000, thinking: null, cache: "default" as const };

describe("OpenAiClient.stream", () => {
	it("streams text, reports its index, and returns blocks, stop reason and tokens", async () => {
		const { c, calls } = client(() =>
			respond(sse(
				{ id: "c1", model: "gpt-x-2026", choices: [{ delta: { content: "Hel" } }] },
				{ choices: [{ delta: { content: "lo" } }] },
				{ choices: [{ delta: {}, finish_reason: "stop" }] },
				{ choices: [], usage: { prompt_tokens: 120, completion_tokens: 30, prompt_tokens_details: { cached_tokens: 20 } } },
				"[DONE]",
			)),
		);
		const seen: Array<[number, string]> = [];
		const result = await c.stream(req, { onText: (i, d) => seen.push([i, d]) });
		expect(seen).toEqual([[0, "Hel"], [0, "lo"]]);
		expect(result.content).toEqual([{ type: "text", text: "Hello" }]);
		expect(result.stopReason).toBe("end_turn");
		expect(result.usage).toMatchObject({ input_tokens: 100, output_tokens: 30, cache_read_input_tokens: 20 });
		expect(result.model).toBe("gpt-x-2026");
		expect(calls[0]!.url).toBe("https://api.example.com/v1/chat/completions");
		expect(calls[0]!.headers.authorization).toBe("Bearer sk-test-key-1234");
		expect(calls[0]!.body).toMatchObject({ model: "gpt-x", stream: true, stream_options: { include_usage: true } });
		expect(calls[0]!.body.tools).toHaveLength(1);
	});

	it("builds tool calls from streamed fragments", async () => {
		const { c } = client(() =>
			respond(sse(
				{ choices: [{ delta: { content: "Let me ask." } }] },
				{ choices: [{ delta: { tool_calls: [{ index: 0, id: "call_1", function: { name: "probe", arguments: "{\"ques" } }] } }] },
				{ choices: [{ delta: { tool_calls: [{ index: 0, function: { arguments: "tion\":\"Q?\"}" } }] } }] },
				{ choices: [{ delta: {}, finish_reason: "tool_calls" }] },
				"[DONE]",
			)),
		);
		const r = await c.stream(req);
		expect(r.stopReason).toBe("tool_use");
		expect(r.content).toEqual([{ type: "text", text: "Let me ask." }, { type: "tool_use", id: "call_1", name: "probe", input: { question: "Q?" } }]);
	});

	it("gives a tool call with broken arguments an empty input, so the tutor can ask again", async () => {
		const { c } = client(() => respond(sse({ choices: [{ delta: { tool_calls: [{ index: 0, id: "c", function: { name: "probe", arguments: "{oops" } }] } }] }, { choices: [{ delta: {}, finish_reason: "tool_calls" }] }, "[DONE]")));
		expect((await c.stream(req)).content).toEqual([{ type: "tool_use", id: "c", name: "probe", input: {} }]);
	});

	it("maps length and content filter stops", async () => {
		const one = (reason: string) => client(() => respond(sse({ choices: [{ delta: { content: "x" }, finish_reason: reason }] }, "[DONE]"))).c.stream(req);
		expect((await one("length")).stopReason).toBe("max_tokens");
		expect((await one("content_filter")).stopReason).toBe("refusal");
	});

	it("sends the right token field and thinking level", async () => {
		const done = () => respond(sse({ choices: [{ delta: { content: "x" }, finish_reason: "stop" }] }, "[DONE]"));
		const openai = client(done);
		await openai.c.stream({ ...req, thinking: "high" });
		expect(openai.calls[0]!.body).toMatchObject({ max_completion_tokens: 1000, reasoning_effort: "high", parallel_tool_calls: false });
		expect(openai.calls[0]!.body).not.toHaveProperty("max_tokens");
		const groq = client(done, { provider: "groq" });
		await groq.c.stream({ ...req, thinking: "off" });
		expect(groq.calls[0]!.body).toMatchObject({ max_tokens: 1000 });
		expect(groq.calls[0]!.body).not.toHaveProperty("reasoning_effort");
		expect(groq.calls[0]!.body).not.toHaveProperty("parallel_tool_calls");
	});

	it("turns provider errors into calm errors that carry the status and never the key", async () => {
		const { c } = client(() => new Response(JSON.stringify({ error: { message: "bad key sk-test-key-1234" } }), { status: 401 }));
		const err = await c.stream(req).catch((e) => e);
		expect(err).toBeInstanceOf(OpenAiError);
		expect(err.status).toBe(401);
		expect(String(err.message)).not.toContain("sk-test-key-1234");
	});
});

describe("OpenAiClient.complete and list", () => {
	it("returns the text and tokens of one short call", async () => {
		const { c, calls } = client(() => Response.json({ model: "m", choices: [{ message: { content: "VERDICT: got" } }], usage: { prompt_tokens: 10, completion_tokens: 4 } }));
		const r = await c.complete({ model: "m", system: "s", messages: [{ role: "user", content: [{ type: "text", text: "go" }] }], maxTokens: 50 });
		expect(r.text).toBe("VERDICT: got");
		expect(r.usage).toMatchObject({ input_tokens: 10, output_tokens: 4 });
		expect(calls[0]!.body).not.toHaveProperty("stream");
	});

	it("lists models, and reads the Gemini style names", async () => {
		const { c, calls } = client(() => Response.json({ data: [{ id: "models/gemini-2.5-pro" }, { id: "gemini-2.5-flash" }] }), { provider: "google" });
		expect(await c.listModels()).toEqual(["gemini-2.5-pro", "gemini-2.5-flash"]);
		expect(calls[0]!.url).toBe("https://api.example.com/v1/models");
	});
});
