/** The real Anthropic SDK, pointed at a fake network: checks what actually goes on the wire and that the real stream parses. */
import Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it } from "vitest";
import type { AnthropicLike } from "../src/lib/deps.ts";
import { makeTestApp } from "./helpers.ts";
import { addTrack, getChat, startChat, turn } from "./tutor-helpers.ts";

const sse = (events: Array<[string, unknown]>) => events.map(([name, data]) => `event: ${name}\ndata: ${JSON.stringify(data)}\n\n`).join("");

describe("with the real SDK", () => {
	it("sends the beta request and reads a streamed answer with a tool call", async () => {
		const sent: Array<{ url: string; headers: Headers; body: Record<string, unknown> }> = [];
		const fakeFetch = (async (input: string | URL | Request, init?: RequestInit) => {
			sent.push({ url: String(input), headers: new Headers(init?.headers), body: JSON.parse(String(init?.body)) as Record<string, unknown> });
			const body = sse([
				["message_start", { type: "message_start", message: { id: "msg_1", type: "message", role: "assistant", model: "claude-sonnet-5-5", content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1200, output_tokens: 1 } } }],
				["content_block_start", { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } }],
				["content_block_delta", { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "One question " } }],
				["content_block_delta", { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "first." } }],
				["content_block_stop", { type: "content_block_stop", index: 0 }],
				["content_block_start", { type: "content_block_start", index: 1, content_block: { type: "tool_use", id: "toolu_1", name: "recall", input: {} } }],
				["content_block_delta", { type: "content_block_delta", index: 1, delta: { type: "input_json_delta", partial_json: '{"question":"What is a loop?",' } }],
				["content_block_delta", { type: "content_block_delta", index: 1, delta: { type: "input_json_delta", partial_json: '"correctAnswer":"Code that repeats."}' } }],
				["content_block_stop", { type: "content_block_stop", index: 1 }],
				["message_delta", { type: "message_delta", delta: { stop_reason: "tool_use", stop_sequence: null }, usage: { output_tokens: 90 } }],
				["message_stop", { type: "message_stop" }],
			]);
			return new Response(body, { status: 200, headers: { "content-type": "text/event-stream" } });
		}) as typeof fetch;
		const client = new Anthropic({ apiKey: "sk-ant-test", fetch: fakeFetch, maxRetries: 0 }) as unknown as AnthropicLike;

		const t = await makeTestApp({ anthropic: client });
		const me = await t.signUp();
		const trackId = await addTrack(t, me.userId);
		const { chatId } = await startChat(t, me, { purpose: "lesson", trackId, sectionKey: "1.1" });
		const { events } = await turn(t, me, chatId, { type: "start" });

		expect(events.filter((e) => e.type === "text").map((e) => (e as { delta: string }).delta).join("")).toBe("One question first.");
		expect(events.at(-1)).toMatchObject({ type: "done", agent: "prober", pending: "toolu_1" });
		const view = await getChat(t, me, chatId);
		expect(view.items.find((i) => i.type === "question")).toMatchObject({ tool: "recall", question: "What is a loop?" });
		expect(JSON.stringify(view)).not.toContain("Code that repeats");

		const req = sent[0]!;
		expect(req.url).toContain("/v1/messages");
		expect(req.headers.get("anthropic-beta")).toContain("server-side-fallback-2026-07-01");
		expect(req.headers.get("anthropic-beta")).toContain("compact-2026-01-12");
		expect(req.body).toMatchObject({ model: "claude-sonnet-5-5", stream: true, fallbacks: "default", output_config: { effort: "medium" }, context_management: { edits: [{ type: "compact_20260112" }] } });
		expect(req.body).not.toHaveProperty("betas");
	});
});
