/**
 * A smaller model cannot read a long chat. When the chat would overflow, the oldest turns are left out of
 * what the model is sent (the saved chat is never changed). A turn starts at a learner message that is not a
 * tool result, so a tool call is never separated from its result.
 */
import type { ChatMsg, ToolSpec } from "./types.ts";

/** Characters per token for this estimate: low on purpose, so a chat is trimmed a little early rather than late. */
const CHARS_PER_TOKEN = 3;

export function estimateTokens(system: string, tools: ToolSpec[], messages: ChatMsg[]): number {
	return Math.ceil((system.length + JSON.stringify(tools).length + JSON.stringify(messages).length) / CHARS_PER_TOKEN);
}

const startsTurn = (m: ChatMsg) => m.role === "user" && !m.content.some((b) => b.type === "tool_result");

export function fitToContext(a: { system: string; tools: ToolSpec[]; messages: ChatMsg[]; contextTokens: number | null; maxOutput: number }): { messages: ChatMsg[]; dropped: number } {
	if (a.contextTokens === null) return { messages: a.messages, dropped: 0 };
	const room = a.contextTokens - a.maxOutput;
	if (estimateTokens(a.system, a.tools, a.messages) <= room) return { messages: a.messages, dropped: 0 };
	const starts = a.messages.map((m, i) => (startsTurn(m) ? i : -1)).filter((i) => i >= 0);
	let kept = a.messages;
	let dropped = 0;
	for (const at of starts) {
		if (at === 0) continue;
		kept = a.messages.slice(at);
		dropped = at;
		if (estimateTokens(a.system, a.tools, kept) <= room) break;
	}
	// Even the newest turn alone may be too big: send it anyway, the provider will say so.
	return { messages: kept, dropped };
}
