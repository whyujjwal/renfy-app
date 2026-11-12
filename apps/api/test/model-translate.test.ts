import { describe, expect, it } from "vitest";
import { toOpenAiMessages, toOpenAiTools } from "../src/services/models/translate.ts";
import type { ChatMsg } from "../src/services/models/types.ts";

const history: ChatMsg[] = [
	{ role: "assistant", content: [{ type: "text", text: "Here is a question." }, { type: "tool_use", id: "toolu_1", name: "probe", input: { question: "Q?" } }] },
	{ role: "user", content: [{ type: "tool_result", tool_use_id: "toolu_1", content: "{\"result\":\"correct\"}" }, { type: "text", text: "Thanks" }] },
];

describe("toOpenAiMessages", () => {
	it("puts the system prompt first and turns tool_use and tool_result into the other format", () => {
		const out = toOpenAiMessages("Be kind.", [{ role: "user", content: [{ type: "text", text: "Hi" }] }, ...history]);
		expect(out[0]).toEqual({ role: "system", content: "Be kind." });
		expect(out[1]).toEqual({ role: "user", content: "Hi" });
		expect(out[2]).toMatchObject({ role: "assistant", content: "Here is a question.", tool_calls: [{ id: "toolu_1", type: "function", function: { name: "probe", arguments: "{\"question\":\"Q?\"}" } }] });
		expect(out[3]).toEqual({ role: "tool", tool_call_id: "toolu_1", content: "{\"result\":\"correct\"}" });
		expect(out[4]).toEqual({ role: "user", content: "Thanks" });
	});

	it("leaves out blocks only Claude has: thinking and server-side search", () => {
		const out = toOpenAiMessages("s", [
			{ role: "user", content: [{ type: "text", text: "go" }] },
			{ role: "assistant", content: [{ type: "thinking", thinking: "hmm", signature: "x" }, { type: "server_tool_use", id: "srv_1", name: "web_search", input: {} }, { type: "web_search_tool_result", tool_use_id: "srv_1", content: [] }, { type: "text", text: "Answer." }] },
		]);
		expect(out).toHaveLength(3);
		expect(out[2]).toEqual({ role: "assistant", content: "Answer." });
	});

	it("answers a tool call that never got a result, so the model never sees a broken pair", () => {
		const out = toOpenAiMessages("s", [
			{ role: "user", content: [{ type: "text", text: "go" }] },
			{ role: "assistant", content: [{ type: "tool_use", id: "t9", name: "recall", input: {} }] },
			{ role: "user", content: [{ type: "text", text: "next" }] },
		]);
		const tool = out.find((m) => m.role === "tool");
		expect(tool).toMatchObject({ tool_call_id: "t9" });
		expect(out.indexOf(tool!)).toBeLessThan(out.findLastIndex((m) => m.role === "user"));
	});

	it("drops a tool result whose call is gone", () => {
		const out = toOpenAiMessages("s", [{ role: "user", content: [{ type: "tool_result", tool_use_id: "ghost", content: "x" }, { type: "text", text: "hi" }] }]);
		expect(out.some((m) => m.role === "tool")).toBe(false);
		expect(out.at(-1)).toEqual({ role: "user", content: "hi" });
	});

	it("starts from a compaction summary and ignores what came before it", () => {
		const out = toOpenAiMessages("s", [
			{ role: "user", content: [{ type: "text", text: "old" }] },
			{ role: "assistant", content: [{ type: "compaction", content: "Summary of the lesson so far." }] },
			{ role: "user", content: [{ type: "text", text: "new" }] },
		]);
		expect(JSON.stringify(out)).not.toContain("old");
		expect(JSON.stringify(out)).toContain("Summary of the lesson so far.");
	});

	it("sends images as data urls", () => {
		const out = toOpenAiMessages("s", [{ role: "user", content: [{ type: "text", text: "look" }, { type: "image", source: { type: "base64", media_type: "image/png", data: "AAAA" } }] }]);
		expect(out[1]).toMatchObject({ role: "user", content: [{ type: "text", text: "look" }, { type: "image_url", image_url: { url: "data:image/png;base64,AAAA" } }] });
	});
});

describe("toOpenAiTools", () => {
	it("maps a tool to a function and can drop additionalProperties for providers that reject it", () => {
		const tool = { name: "probe", description: "d", schema: { type: "object", additionalProperties: false, properties: { a: { type: "object", additionalProperties: false, properties: {} } } } };
		expect(toOpenAiTools([tool])).toEqual([{ type: "function", function: { name: "probe", description: "d", parameters: tool.schema } }]);
		const stripped = toOpenAiTools([tool], { stripAdditionalProperties: true });
		expect(JSON.stringify(stripped)).not.toContain("additionalProperties");
	});
});
