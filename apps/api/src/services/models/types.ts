/**
 * The provider-neutral model layer. One streamed call with tools goes in; text, tool calls and token
 * counts come out. Messages stay in the stored shape (Anthropic content blocks), so a chat can move
 * between models: each client translates what it is given and translates its answer back.
 */
import type { CacheRetention, ThinkingLevel } from "@renfy/core/connections";
import type { AnthropicUsage } from "../metering.ts";
import type { Block } from "../tutor/types.ts";

export type { Block };

export interface ChatMsg {
	role: "user" | "assistant";
	content: Block[];
}

/** A client tool the model may call. `schema` is a JSON Schema object. */
export interface ToolSpec {
	name: string;
	description: string;
	schema: Record<string, unknown>;
}

export interface ModelCaps {
	/** Prompt caching, extended thinking, Anthropic's own search and fetch, and compaction: Claude only. */
	anthropicFeatures: boolean;
	/** Tokens the model reads at once, or null when unknown. */
	contextTokens: number | null;
}

export interface ModelRequest {
	model: string;
	system: string;
	messages: ChatMsg[];
	tools: ToolSpec[];
	maxTokens: number;
	/** Null leaves the model's own default. */
	thinking: ThinkingLevel | null;
	cache: CacheRetention;
	signal?: AbortSignal;
	/** Make the model answer by calling this one tool: for helper jobs that need a structured answer. Claude's own search and fetch are left out then. */
	toolChoice?: { name: string };
}

export type ModelStatus = "thinking" | "searching" | "writing";

export interface StreamHandlers {
	/** `index` is the block's place in the answer's content, the same index the saved block gets. */
	onText?(index: number, delta: string): void;
	onStatus?(status: ModelStatus): void;
}

export interface ModelResult {
	id: string;
	model: string;
	content: Block[];
	/** end_turn, tool_use, max_tokens, refusal, pause_turn or compaction. */
	stopReason: string | null;
	usage: AnthropicUsage;
}

export interface CompleteResult {
	text: string;
	model: string;
	usage: AnthropicUsage;
}

export interface ModelClient {
	readonly kind: "anthropic" | "openai" | "simulated";
	readonly caps: ModelCaps;
	stream(req: ModelRequest, handlers?: StreamHandlers): Promise<ModelResult>;
	/** One short call without tools, for the helper jobs. */
	complete(req: Pick<ModelRequest, "model" | "system" | "messages" | "maxTokens" | "signal">): Promise<CompleteResult>;
}
