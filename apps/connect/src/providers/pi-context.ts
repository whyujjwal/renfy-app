/** Renfy's Anthropic-style blocks to pi-ai's message shapes, and pi-ai's stream back to protocol events. */
import type { AssistantMessage, AssistantMessageEvent, Context, Message, Model, Tool, Api } from "@earendil-works/pi-ai";
import type { ConnectEvent, ConnectModelRequest } from "@renfy/core/connect";

const ZERO_USAGE = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, totalTokens: 0, cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 } };
const textOf = (c: string | Array<{ text: string }>) => (typeof c === "string" ? c : c.map((b) => b.text).join("\n"));

export function toPiContext(req: ConnectModelRequest, model: Pick<Model<Api>, "api" | "provider" | "id">, at = Date.now()): Context {
	const names = new Map<string, string>();
	const messages: Message[] = [];
	for (const m of req.messages) {
		if (m.role === "user") {
			for (const b of m.content) {
				if (b.type === "tool_result") {
					messages.push({ role: "toolResult", toolCallId: b.tool_use_id, toolName: names.get(b.tool_use_id) ?? "tool", content: [{ type: "text", text: textOf(b.content) }], isError: b.is_error === true, timestamp: at });
				}
			}
			const text = m.content.filter((b) => b.type === "text").map((b) => (b as { text: string }).text).join("\n");
			if (text) messages.push({ role: "user", content: text, timestamp: at });
		} else {
			const content: AssistantMessage["content"] = [];
			for (const b of m.content) {
				if (b.type === "text") content.push({ type: "text", text: b.text });
				if (b.type === "tool_use") {
					names.set(b.id, b.name);
					content.push({ type: "toolCall", id: b.id, name: b.name, arguments: b.input as never });
				}
			}
			const hasCall = content.some((c) => c.type === "toolCall");
			messages.push({ role: "assistant", content, api: model.api, provider: model.provider, model: model.id, usage: ZERO_USAGE, stopReason: hasCall ? "toolUse" : "stop", timestamp: at });
		}
	}
	const tools: Tool[] = req.tools.map((t) => ({ name: t.name, description: t.description ?? "", parameters: t.input_schema as never }));
	return { systemPrompt: req.system, messages, ...(tools.length ? { tools } : {}) };
}

/** Plain, secret-free wording for a failed provider call. The provider's own message is never passed on. */
export function plainProblem(label: string, raw: string): string {
	if (/abort|cancel/i.test(raw)) return `${label} was cancelled.`;
	if (/401|403|expired|invalid_grant|unauthor|forbidden|refresh/i.test(raw)) return `${label} did not accept the sign-in. Run "renfy-connect login" for it again.`;
	if (/429|quota|limit/i.test(raw)) return `${label} says the usage limit is reached. Try again later.`;
	if (/model|catalog/i.test(raw)) return `${label} does not offer that model. Choose another.`;
	return `${label} could not answer. Check your connection and plan, then try again.`;
}

/** Reads a pi-ai stream. Tool calls are passed back as events only for tools Renfy declared. */
export async function* piEvents(source: AsyncIterable<AssistantMessageEvent>, req: ConnectModelRequest, label: string): AsyncGenerator<ConnectEvent> {
	const declared = new Set(req.tools.map((t) => t.name));
	let calls = 0;
	for await (const ev of source) {
		if (ev.type === "text_delta") yield { type: "text", text: ev.delta };
		else if (ev.type === "toolcall_end") {
			if (!declared.has(ev.toolCall.name)) continue;
			calls++;
			yield { type: "tool_call", id: ev.toolCall.id, name: ev.toolCall.name, input: ev.toolCall.arguments as Record<string, unknown> };
		} else if (ev.type === "done") {
			yield { type: "usage", inputTokens: ev.message.usage.input + ev.message.usage.cacheRead, outputTokens: ev.message.usage.output };
			yield { type: "stop", reason: calls > 0 ? "tool_use" : ev.reason === "length" ? "max_tokens" : "end_turn" };
			return;
		} else if (ev.type === "error") {
			yield { type: "error", message: plainProblem(label, ev.error.errorMessage ?? "") };
			return;
		}
	}
	yield { type: "error", message: `${label} ended the reply early. Try again.` };
}
