/** Turns the Anthropic-style blocks Renfy stores into what OpenAI-style APIs take. Pure; tested. */
import type { ConnectMessage, ConnectModelRequest } from "@renfy/core/connect";

const resultText = (c: string | Array<{ text: string }>) => (typeof c === "string" ? c : c.map((b) => b.text).join("\n"));

// ---- chat completions (GitHub Copilot, local servers)

type ChatMsg =
	| { role: "system" | "user"; content: string }
	| { role: "assistant"; content: string | null; tool_calls?: Array<{ id: string; type: "function"; function: { name: string; arguments: string } }> }
	| { role: "tool"; tool_call_id: string; content: string };

export function toChatMessages(req: Pick<ConnectModelRequest, "system" | "messages">): ChatMsg[] {
	const out: ChatMsg[] = [];
	if (req.system) out.push({ role: "system", content: req.system });
	for (const m of req.messages) {
		if (m.role === "user") {
			for (const b of m.content) if (b.type === "tool_result") out.push({ role: "tool", tool_call_id: b.tool_use_id, content: (b.is_error ? "Error: " : "") + resultText(b.content) });
			const text = m.content.filter((b) => b.type === "text").map((b) => (b as { text: string }).text).join("\n");
			if (text) out.push({ role: "user", content: text });
		} else {
			const text = m.content.filter((b) => b.type === "text").map((b) => (b as { text: string }).text).join("\n");
			const calls = m.content.filter((b) => b.type === "tool_use").map((b) => {
				const t = b as { id: string; name: string; input: Record<string, unknown> };
				return { id: t.id, type: "function" as const, function: { name: t.name, arguments: JSON.stringify(t.input) } };
			});
			out.push({ role: "assistant", content: text || null, ...(calls.length ? { tool_calls: calls } : {}) });
		}
	}
	return out;
}

export function toChatTools(tools: ConnectModelRequest["tools"]) {
	return tools.map((t) => ({ type: "function" as const, function: { name: t.name, description: t.description ?? "", parameters: t.input_schema } }));
}

// ---- responses API (ChatGPT)

export function toResponsesInput(messages: ConnectMessage[]): unknown[] {
	const out: unknown[] = [];
	for (const m of messages) {
		if (m.role === "user") {
			for (const b of m.content) if (b.type === "tool_result") out.push({ type: "function_call_output", call_id: b.tool_use_id, output: (b.is_error ? "Error: " : "") + resultText(b.content) });
			const text = m.content.filter((b) => b.type === "text").map((b) => (b as { text: string }).text).join("\n");
			if (text) out.push({ role: "user", content: [{ type: "input_text", text }] });
		} else {
			const text = m.content.filter((b) => b.type === "text").map((b) => (b as { text: string }).text).join("\n");
			if (text) out.push({ role: "assistant", content: [{ type: "output_text", text }] });
			for (const b of m.content) if (b.type === "tool_use") out.push({ type: "function_call", call_id: b.id, name: b.name, arguments: JSON.stringify(b.input) });
		}
	}
	return out;
}

export function toResponsesTools(tools: ConnectModelRequest["tools"]) {
	return tools.map((t) => ({ type: "function" as const, name: t.name, description: t.description ?? "", parameters: t.input_schema, strict: false }));
}

export function parseArgs(json: string): Record<string, unknown> {
	try {
		const v = JSON.parse(json || "{}") as unknown;
		return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
	} catch {
		return {};
	}
}
