/**
 * The stored messages are Anthropic content blocks (text, tool_use, tool_result). These turn them into the
 * OpenAI chat format for any other model. The way back is in openai.ts, which builds the same blocks from
 * an answer, so a chat moves between models in either direction.
 */
import type { Block, ChatMsg, ToolSpec } from "./types.ts";

type OpenAiPart = { type: "text"; text: string } | { type: "image_url"; image_url: { url: string } };
export type OpenAiMessage =
	| { role: "system"; content: string }
	| { role: "user"; content: string | OpenAiPart[] }
	| { role: "assistant"; content: string | null; tool_calls?: Array<{ id: string; type: "function"; function: { name: string; arguments: string } }> }
	| { role: "tool"; tool_call_id: string; content: string };

/** Block types only Claude produces or reads. They are left out, never faked. */
const CLAUDE_ONLY = new Set(["thinking", "redacted_thinking", "server_tool_use", "web_search_tool_result", "web_fetch_tool_result", "code_execution_tool_result", "mcp_tool_use", "mcp_tool_result"]);

const textOf = (b: Block) => String(b.text ?? "");

export function resultText(content: unknown): string {
	if (typeof content === "string") return content;
	if (Array.isArray(content)) return content.map((p) => (p && typeof p === "object" && "text" in p ? String((p as { text: unknown }).text) : "")).join("");
	return "";
}

/** From the last compaction summary on, if the chat has one. */
export function afterCompaction(messages: ChatMsg[]): ChatMsg[] {
	for (let i = messages.length - 1; i >= 0; i--) {
		const c = messages[i]!.content.find((b) => b.type === "compaction");
		if (c) {
			const summary = resultText(c.content);
			const rest = messages.slice(i + 1);
			return [{ role: "user", content: [{ type: "text", text: `Summary of the lesson so far:\n${summary}` }] }, ...rest];
		}
	}
	return messages;
}

export function toOpenAiMessages(system: string, history: ChatMsg[]): OpenAiMessage[] {
	const out: OpenAiMessage[] = [{ role: "system", content: system }];
	const open = new Set<string>(); // tool calls waiting for their result
	const flushOpen = () => {
		for (const id of open) out.push({ role: "tool", tool_call_id: id, content: "No result was recorded for this call." });
		open.clear();
	};
	for (const msg of afterCompaction(history)) {
		if (msg.role === "assistant") {
			flushOpen();
			const text = msg.content.filter((b) => b.type === "text").map(textOf).join("");
			const calls = msg.content
				.filter((b) => b.type === "tool_use")
				.map((b) => ({ id: String(b.id), type: "function" as const, function: { name: String(b.name), arguments: JSON.stringify(b.input ?? {}) } }));
			if (!text && calls.length === 0) continue;
			for (const c of calls) open.add(c.id);
			out.push(calls.length ? { role: "assistant", content: text || null, tool_calls: calls } : { role: "assistant", content: text });
			continue;
		}
		// user: results first (they must follow the call), then what the learner wrote
		for (const b of msg.content) {
			if (b.type !== "tool_result") continue;
			const id = String(b.tool_use_id);
			if (!open.has(id)) continue; // its call is gone
			open.delete(id);
			out.push({ role: "tool", tool_call_id: id, content: resultText(b.content) });
		}
		flushOpen();
		const parts: OpenAiPart[] = [];
		for (const b of msg.content) {
			if (b.type === "text" && textOf(b)) parts.push({ type: "text", text: textOf(b) });
			else if (b.type === "image") {
				const src = b.source as { type?: string; media_type?: string; data?: string; url?: string } | undefined;
				if (src?.type === "base64" && src.data) parts.push({ type: "image_url", image_url: { url: `data:${src.media_type ?? "image/png"};base64,${src.data}` } });
				else if (src?.url) parts.push({ type: "image_url", image_url: { url: src.url } });
			}
		}
		if (parts.length === 0) continue;
		out.push({ role: "user", content: parts.every((p) => p.type === "text") ? parts.map((p) => (p as { text: string }).text).join("\n") : parts });
	}
	flushOpen();
	return out;
}

function stripAdditional(schema: unknown): unknown {
	if (Array.isArray(schema)) return schema.map(stripAdditional);
	if (schema && typeof schema === "object") {
		return Object.fromEntries(Object.entries(schema).filter(([k]) => k !== "additionalProperties").map(([k, v]) => [k, stripAdditional(v)]));
	}
	return schema;
}

export function toOpenAiTools(tools: ToolSpec[], opts: { stripAdditionalProperties?: boolean } = {}) {
	return tools.map((t) => ({
		type: "function" as const,
		function: { name: t.name, description: t.description, parameters: opts.stripAdditionalProperties ? (stripAdditional(t.schema) as Record<string, unknown>) : t.schema },
	}));
}

export { CLAUDE_ONLY };
