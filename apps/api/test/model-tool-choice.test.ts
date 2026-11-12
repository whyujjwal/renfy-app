import { describe, expect, it } from "vitest";
import { AnthropicModelClient } from "../src/services/models/anthropic.ts";
import { OpenAiClient } from "../src/services/models/openai.ts";
import type { TutorClient } from "../src/services/tutor/types.ts";
import { say, scriptedClient, use } from "./tutor-helpers.ts";

/**
 * Helper jobs that need a structured answer (graph extraction) make the model answer by calling one
 * named tool. Both clients must send that, and Claude's own search and fetch must stay out of it.
 */
const submit = { name: "submit_findings", description: "Hand in what you found.", schema: { type: "object", properties: { ideas: { type: "array" } }, required: ["ideas"] } };
const base = { model: "m", system: "Read the passage.", messages: [{ role: "user" as const, content: [{ type: "text", text: "A passage." }] }], tools: [submit], maxTokens: 2000, thinking: null, cache: "none" as const };

describe("making the model answer with one tool", () => {
	it("Claude: forces that tool and leaves its own search and fetch out", async () => {
		const fake = scriptedClient([say(use("submit_findings", { ideas: [] }))]);
		const claude = new AnthropicModelClient(fake.client as unknown as TutorClient, { defaultEffort: "medium" });
		const result = await claude.stream({ ...base, toolChoice: { name: "submit_findings" } });
		const sent = fake.calls[0] as { tool_choice: unknown; tools: Array<{ name: string }> };
		expect(sent.tool_choice).toEqual({ type: "tool", name: "submit_findings", disable_parallel_tool_use: true });
		expect(sent.tools.map((t) => t.name)).toEqual(["submit_findings"]);
		expect(result.content.some((b) => b.type === "tool_use" && (b as { name?: string }).name === "submit_findings")).toBe(true);
	});

	it("Claude: without it, the tutor's request is unchanged (auto, with search and fetch)", async () => {
		const fake = scriptedClient([say({ type: "text", text: "ok" })]);
		await new AnthropicModelClient(fake.client as unknown as TutorClient, { defaultEffort: "medium" }).stream(base);
		const sent = fake.calls[0] as { tool_choice: { type: string }; tools: Array<{ name: string }> };
		expect(sent.tool_choice.type).toBe("auto");
		expect(sent.tools.map((t) => t.name)).toEqual(expect.arrayContaining(["submit_findings", "web_search", "web_fetch"]));
	});

	it("OpenAI-compatible: names the function to call, or leaves the choice to the model", async () => {
		const bodies: Array<Record<string, unknown>> = [];
		const reply = 'data: {"choices":[{"delta":{"content":"ok"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n';
		const openai = new OpenAiClient({
			provider: "openai",
			baseUrl: "https://api.example.com/v1",
			apiKey: "sk-test-key-1234",
			contextTokens: 128_000,
			fetch: async (_url, init) => {
				bodies.push(JSON.parse(String(init?.body)));
				return new Response(reply, { status: 200, headers: { "content-type": "text/event-stream" } });
			},
		});
		await openai.stream({ ...base, toolChoice: { name: "submit_findings" } });
		await openai.stream(base);
		expect(bodies[0]!.tool_choice).toEqual({ type: "function", function: { name: "submit_findings" } });
		expect(bodies[1]!.tool_choice).toBe("auto");
	});
});
