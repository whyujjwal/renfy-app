/**
 * The OpenAI-compatible model client: OpenAI, Google Gemini (its compatible endpoint), OpenRouter, xAI,
 * Groq, DeepSeek, Mistral, Together, Fireworks, Cerebras and any custom base URL. It speaks the chat
 * completions format over a guarded fetch, streams the answer, and builds the same content blocks the
 * Anthropic client returns. Prompt caching, extended thinking and Claude's own search are not used here.
 */
import type { ProviderId } from "@renfy/core/connections";
import { toOpenAiMessages, toOpenAiTools } from "./translate.ts";
import type { Block, CompleteResult, ModelClient, ModelRequest, ModelResult, StreamHandlers } from "./types.ts";
import type { AnthropicUsage } from "../metering.ts";

export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

export class OpenAiError extends Error {
	constructor(
		message: string,
		readonly status?: number,
	) {
		super(message);
		this.name = "OpenAiError";
	}
}

export interface OpenAiClientOptions {
	provider: ProviderId;
	baseUrl: string;
	apiKey: string;
	contextTokens: number | null;
	/** The guarded fetch in production; a fake in tests. */
	fetch: FetchLike;
	signal?: AbortSignal;
}

function statusMessage(status: number): string {
	if (status === 401 || status === 403) return "The provider did not accept the key.";
	if (status === 404) return "The provider does not know that model or address.";
	if (status === 400 || status === 422) return "The provider refused the request. The model may not support a thinking level or tools.";
	if (status === 429) return "The provider is busy or your limit is used up.";
	return `The provider answered with an error (${status}).`;
}

const STOP: Record<string, string> = { stop: "end_turn", tool_calls: "tool_use", function_call: "tool_use", length: "max_tokens", content_filter: "refusal" };

export class OpenAiClient implements ModelClient {
	readonly kind = "openai" as const;
	readonly caps;
	constructor(private readonly o: OpenAiClientOptions) {
		this.caps = { anthropicFeatures: false, contextTokens: o.contextTokens };
	}

	private url(path: string): string {
		return `${this.o.baseUrl.replace(/\/+$/, "")}${path}`;
	}

	private headers(): Record<string, string> {
		return { "content-type": "application/json", authorization: `Bearer ${this.o.apiKey}`, accept: "text/event-stream, application/json" };
	}

	/** Provider quirks in one place. */
	private body(req: Pick<ModelRequest, "model" | "system" | "messages" | "maxTokens"> & Partial<Pick<ModelRequest, "tools" | "thinking" | "toolChoice">>, stream: boolean) {
		const p = this.o.provider;
		const body: Record<string, unknown> = { model: req.model, messages: toOpenAiMessages(req.system, req.messages) };
		body[p === "openai" ? "max_completion_tokens" : "max_tokens"] = req.maxTokens;
		if (stream) {
			body.stream = true;
			body.stream_options = { include_usage: true };
		}
		if (req.tools?.length) {
			body.tools = toOpenAiTools(req.tools, { stripAdditionalProperties: p === "google" });
			body.tool_choice = req.toolChoice ? { type: "function", function: { name: req.toolChoice.name } } : "auto";
			if (p === "openai") body.parallel_tool_calls = false;
		}
		if (req.thinking && req.thinking !== "off") body.reasoning_effort = req.thinking;
		return body;
	}

	private async post(body: unknown, signal?: AbortSignal): Promise<Response> {
		let res: Response;
		try {
			res = await this.o.fetch(this.url("/chat/completions"), { method: "POST", headers: this.headers(), body: JSON.stringify(body), signal: signal ?? this.o.signal });
		} catch (err) {
			if (err instanceof Error && err.name === "BlockedAddressError") throw err;
			throw new OpenAiError("Renfy could not reach the provider.", undefined);
		}
		if (!res.ok) {
			void res.body?.cancel().catch(() => undefined);
			throw new OpenAiError(statusMessage(res.status), res.status);
		}
		return res;
	}

	async stream(req: ModelRequest, h: StreamHandlers = {}): Promise<ModelResult> {
		const res = await this.post(this.body(req, true), req.signal);
		if (!res.body) throw new OpenAiError("The provider sent no answer.");
		let text = "";
		let writing = false;
		let finish: string | null = null;
		let id = `msg_${crypto.randomUUID()}`;
		let model = req.model;
		let usage: AnthropicUsage = {};
		const calls = new Map<number, { id: string; name: string; args: string }>();

		const handle = (data: string) => {
			let chunk: {
				id?: string;
				model?: string;
				choices?: Array<{ delta?: { content?: string | null; tool_calls?: Array<{ index?: number; id?: string; function?: { name?: string; arguments?: string } }> }; finish_reason?: string | null }>;
				usage?: { prompt_tokens?: number; completion_tokens?: number; prompt_tokens_details?: { cached_tokens?: number } };
			};
			try {
				chunk = JSON.parse(data);
			} catch {
				return;
			}
			if (chunk.id) id = chunk.id;
			if (chunk.model) model = chunk.model;
			if (chunk.usage) {
				const cached = chunk.usage.prompt_tokens_details?.cached_tokens ?? 0;
				usage = { input_tokens: Math.max(0, (chunk.usage.prompt_tokens ?? 0) - cached), output_tokens: chunk.usage.completion_tokens ?? 0, cache_read_input_tokens: cached };
			}
			const choice = chunk.choices?.[0];
			if (!choice) return;
			const delta = choice.delta;
			if (delta?.content) {
				if (!writing) {
					writing = true;
					h.onStatus?.("writing");
				}
				text += delta.content;
				h.onText?.(0, delta.content);
			}
			for (const tc of delta?.tool_calls ?? []) {
				const at = tc.index ?? 0;
				const cur = calls.get(at) ?? { id: "", name: "", args: "" };
				if (tc.id) cur.id = tc.id;
				if (tc.function?.name) cur.name += tc.function.name;
				if (tc.function?.arguments) cur.args += tc.function.arguments;
				calls.set(at, cur);
			}
			if (choice.finish_reason) finish = choice.finish_reason;
		};

		const reader = res.body.getReader();
		const decoder = new TextDecoder();
		let buf = "";
		for (;;) {
			const { done, value } = await reader.read();
			if (done) break;
			buf += decoder.decode(value, { stream: true });
			let at: number;
			while ((at = buf.search(/\r?\n\r?\n/)) >= 0) {
				const eventText = buf.slice(0, at);
				buf = buf.slice(at).replace(/^\r?\n\r?\n/, "");
				for (const line of eventText.split(/\r?\n/)) {
					if (!line.startsWith("data:")) continue;
					const data = line.slice(5).trim();
					if (data && data !== "[DONE]") handle(data);
				}
			}
		}
		if (buf.trim().startsWith("data:")) {
			const data = buf.trim().slice(5).trim();
			if (data && data !== "[DONE]") handle(data);
		}

		const content: Block[] = [];
		if (text) content.push({ type: "text", text });
		for (const [, c] of [...calls.entries()].sort((a, b) => a[0] - b[0])) {
			let input: Record<string, unknown> = {};
			try {
				const parsed = c.args.trim() ? JSON.parse(c.args) : {};
				if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) input = parsed as Record<string, unknown>;
			} catch {
				/* a broken call gets an empty input; the tutor's own checks ask the model to try again */
			}
			content.push({ type: "tool_use", id: c.id || `call_${crypto.randomUUID().slice(0, 8)}`, name: c.name, input });
		}
		const hasCalls = calls.size > 0;
		const stopReason = finish ? (STOP[finish] ?? "end_turn") : hasCalls ? "tool_use" : "end_turn";
		return { id, model, content, stopReason: hasCalls && stopReason === "end_turn" ? "tool_use" : stopReason, usage };
	}

	async complete(req: Pick<ModelRequest, "model" | "system" | "messages" | "maxTokens" | "signal">): Promise<CompleteResult> {
		const res = await this.post(this.body(req, false), req.signal);
		const data = (await res.json()) as { model?: string; choices?: Array<{ message?: { content?: string | null } }>; usage?: { prompt_tokens?: number; completion_tokens?: number; prompt_tokens_details?: { cached_tokens?: number } } };
		const cached = data.usage?.prompt_tokens_details?.cached_tokens ?? 0;
		return {
			text: data.choices?.[0]?.message?.content ?? "",
			model: data.model ?? req.model,
			usage: { input_tokens: Math.max(0, (data.usage?.prompt_tokens ?? 0) - cached), output_tokens: data.usage?.completion_tokens ?? 0, cache_read_input_tokens: cached },
		};
	}

	/** The model ids the provider lists. Gemini writes them as models/<id>. */
	async listModels(signal?: AbortSignal): Promise<string[]> {
		let res: Response;
		try {
			res = await this.o.fetch(this.url("/models"), { headers: { authorization: `Bearer ${this.o.apiKey}`, accept: "application/json" }, signal });
		} catch (err) {
			if (err instanceof Error && err.name === "BlockedAddressError") throw err;
			throw new OpenAiError("Renfy could not reach the provider.");
		}
		if (!res.ok) {
			void res.body?.cancel().catch(() => undefined);
			throw new OpenAiError(statusMessage(res.status), res.status);
		}
		const data = (await res.json().catch(() => ({}))) as { data?: Array<{ id?: unknown }> };
		return (data.data ?? []).map((m) => String(m.id ?? "").replace(/^models\//, "")).filter(Boolean).slice(0, 2000);
	}
}
