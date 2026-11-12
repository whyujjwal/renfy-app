/**
 * The Anthropic model client. It builds the request the tutor has always sent (prompt caching, effort,
 * server-side fallback, compaction, Claude's own web search and fetch) and reads the stream the same way.
 * Behaviour is unchanged; it now sits behind the provider-neutral ModelClient.
 */
import type { BetaMessageStreamParams } from "@anthropic-ai/sdk/resources/beta/messages/messages";
import type { ThinkingLevel } from "@renfy/core/connections";
import { SERVER_TOOLS } from "../tutor/tools.ts";
import type { TutorClient } from "../tutor/types.ts";
import type { CompleteResult, ModelClient, ModelRequest, ModelResult, StreamHandlers } from "./types.ts";

export interface AnthropicClientOptions {
	/** Effort when the learner has not chosen a thinking level. */
	defaultEffort: string;
	contextTokens?: number | null;
	kind?: "anthropic" | "simulated";
}

const EFFORT: Record<ThinkingLevel, string> = { off: "low", low: "low", medium: "medium", high: "high" };

export class AnthropicModelClient implements ModelClient {
	readonly kind: "anthropic" | "simulated";
	readonly caps;
	constructor(
		private readonly client: TutorClient,
		private readonly o: AnthropicClientOptions,
	) {
		this.kind = o.kind ?? "anthropic";
		this.caps = { anthropicFeatures: true, contextTokens: o.contextTokens ?? 200_000 };
	}

	async stream(req: ModelRequest, h: StreamHandlers = {}): Promise<ModelResult> {
		const cacheControl = req.cache === "none" ? {} : { cache_control: req.cache === "long" ? { type: "ephemeral", ttl: "1h" } : { type: "ephemeral" } };
		const forced = req.toolChoice;
		const params = {
			model: req.model,
			max_tokens: req.maxTokens,
			system: [{ type: "text", text: req.system, ...cacheControl }],
			tools: [
				...req.tools.map((t) => ({ name: t.name, description: t.description, strict: true, eager_input_streaming: true, input_schema: t.schema })),
				...(forced ? [] : SERVER_TOOLS),
			],
			tool_choice: forced ? { type: "tool", name: forced.name, disable_parallel_tool_use: true } : { type: "auto", disable_parallel_tool_use: true },
			messages: req.messages.map((m) => ({ role: m.role, content: m.content })),
			// A forced tool call cannot be combined with extended thinking, so effort is left to the model then.
			...(forced ? {} : { output_config: { effort: req.thinking ? EFFORT[req.thinking] : this.o.defaultEffort } }),
			betas: ["server-side-fallback-2026-07-01", "compact-2026-01-12"],
			fallbacks: "default",
			context_management: { edits: [{ type: "compact_20260112" }] },
		} as unknown as BetaMessageStreamParams;

		const stream = this.client.beta.messages.stream(params, req.signal ? { signal: req.signal } : undefined);
		const writing = new Set<number>();
		for await (const ev of stream) {
			if (ev.type === "content_block_start" && ev.content_block) {
				const t = ev.content_block.type;
				if (t === "server_tool_use") h.onStatus?.("searching");
				else if (t === "thinking") h.onStatus?.("thinking");
			} else if (ev.type === "content_block_delta" && ev.delta?.type === "text_delta" && ev.delta.text && ev.index !== undefined) {
				if (!writing.has(ev.index)) {
					writing.add(ev.index);
					h.onStatus?.("writing");
				}
				h.onText?.(ev.index, ev.delta.text);
			}
		}
		const final = await stream.finalMessage();
		return { id: final.id, model: final.model || req.model, content: final.content, stopReason: final.stop_reason, usage: final.usage ?? {} };
	}

	async complete(req: Pick<ModelRequest, "model" | "system" | "messages" | "maxTokens" | "signal">): Promise<CompleteResult> {
		const messages = req.messages.map((m) => ({
			role: m.role,
			content: m.content.length === 1 && m.content[0]!.type === "text" ? String(m.content[0]!.text ?? "") : m.content,
		}));
		const r = await this.client.messages.create(
			{ model: req.model, max_tokens: req.maxTokens, system: req.system, messages },
			req.signal ? { signal: req.signal } : undefined,
		);
		return {
			text: r.content.filter((b) => b.type === "text").map((b) => String(b.text ?? "")).join(""),
			model: r.model ?? req.model,
			usage: (r.usage ?? {}) as CompleteResult["usage"],
		};
	}
}
