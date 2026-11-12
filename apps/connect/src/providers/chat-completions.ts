/** One streamed OpenAI-style chat completion, as protocol events. Shared by Copilot and local servers. */
import type { ConnectEvent, ConnectModelRequest } from "@renfy/core/connect";
import { httpProblem, sseJson } from "./sse.ts";
import { parseArgs, toChatMessages, toChatTools } from "./translate.ts";
import type { Fetchish } from "./types.ts";

export async function* streamChatCompletions(o: {
	fetch: Fetchish;
	url: string;
	headers: Record<string, string>;
	label: string;
	req: ConnectModelRequest;
	signal: AbortSignal;
	usageOption?: boolean;
}): AsyncGenerator<ConnectEvent> {
	const body = {
		model: o.req.model,
		messages: toChatMessages(o.req),
		stream: true,
		...(o.usageOption === false ? {} : { stream_options: { include_usage: true } }),
		max_tokens: o.req.maxTokens,
		...(o.req.tools.length ? { tools: toChatTools(o.req.tools) } : {}),
	};
	const res = await o.fetch(o.url, { method: "POST", headers: { "content-type": "application/json", accept: "text/event-stream", ...o.headers }, body: JSON.stringify(body), signal: o.signal, redirect: "error" });
	if (!res.ok) {
		yield { type: "error", message: httpProblem(o.label, res.status) };
		return;
	}
	const calls = new Map<number, { id: string; name: string; args: string }>();
	let finish: string | null = null;
	let usage: { inputTokens: number; outputTokens: number } | null = null;
	for await (const chunk of sseJson(res, o.signal)) {
		const u = chunk.usage as { prompt_tokens?: number; completion_tokens?: number } | null | undefined;
		if (u) usage = { inputTokens: u.prompt_tokens ?? 0, outputTokens: u.completion_tokens ?? 0 };
		const choice = (chunk.choices as Array<Record<string, unknown>> | undefined)?.[0];
		if (!choice) continue;
		const delta = choice.delta as { content?: string | null; tool_calls?: Array<{ index?: number; id?: string; function?: { name?: string; arguments?: string } }> } | undefined;
		if (delta?.content) yield { type: "text", text: delta.content };
		for (const tc of delta?.tool_calls ?? []) {
			const i = tc.index ?? 0;
			const cur = calls.get(i) ?? { id: "", name: "", args: "" };
			if (tc.id) cur.id = tc.id;
			if (tc.function?.name) cur.name += tc.function.name;
			if (tc.function?.arguments) cur.args += tc.function.arguments;
			calls.set(i, cur);
		}
		if (typeof choice.finish_reason === "string") finish = choice.finish_reason;
	}
	if (finish === null && calls.size === 0 && !usage) {
		yield { type: "error", message: `${o.label} ended the reply early. Try again.` };
		return;
	}
	const declared = new Set(o.req.tools.map((t) => t.name));
	let n = 0;
	for (const [, c] of [...calls.entries()].sort((a, b) => a[0] - b[0])) {
		if (!declared.has(c.name)) continue; // a tool Renfy did not offer is dropped, never passed on
		yield { type: "tool_call", id: c.id || `call_${++n}`, name: c.name, input: parseArgs(c.args) };
	}
	if (usage) yield { type: "usage", ...usage };
	const hadCall = [...calls.values()].some((c) => declared.has(c.name));
	yield { type: "stop", reason: hadCall ? "tool_use" : finish === "length" ? "max_tokens" : finish === "content_filter" ? "refusal" : "end_turn" };
}
