import type { BetaMessageStreamParams } from "@anthropic-ai/sdk/resources/beta/messages/messages";
import type { FileRef } from "@renfy/core/teaching";
import type { AnthropicUsage } from "../metering.ts";

/** One Anthropic content block, kept as the API sent it. */
export type Block = { type: string; [key: string]: unknown };

/** What we keep of a finished model response. */
export interface ModelMessage {
	id: string;
	model: string;
	content: Block[];
	stop_reason: string | null;
	stop_details?: { category?: string | null } | null;
	usage: AnthropicUsage;
}

/** The raw stream events the runner reads (a subset of Anthropic's). */
export interface StreamEvent {
	type: string;
	index?: number;
	content_block?: Block;
	delta?: { type: string; text?: string };
}

export interface ModelStream extends AsyncIterable<StreamEvent> {
	finalMessage(): Promise<ModelMessage>;
}

/** The part of the Anthropic client the tutor uses. The real SDK client, the simulated tutor and test fakes all fit. */
export interface TutorClient {
	beta: { messages: { stream(params: BetaMessageStreamParams, options?: { signal?: AbortSignal }): ModelStream } };
	messages: { create(params: Record<string, unknown>, options?: { signal?: AbortSignal; timeout?: number }): Promise<{ content: Block[]; usage?: AnthropicUsage; model?: string }> };
}

/** Renfy-only facts stored beside each message. */
export type MessageMeta = {
	kind?: "opening" | "text" | "answer" | "thinking" | "next" | "dismiss" | "tool-result" | "handoff" | "job-result" | "code";
	toolUseId?: string;
	grade?: { correct: boolean; answer: string[]; confidence?: 1 | 2 | 3; dontKnow?: boolean };
	answer?: string | string[];
	confidence?: 1 | 2 | 3;
	dontKnow?: boolean;
	/** Tool results for an assistant message's other tool calls, sent together with the learner's answer. */
	pendingResults?: Array<{ tool_use_id: string; content: string; is_error?: boolean }>;
	/** The learner typed instead of answering the open question. */
	typed?: boolean;
	/** The ideas a session was started from, picked in the knowledge graph. */
	graphContext?: { propositions: Array<{ id: string; name: string; statement: string }>; chains: string[] };
	/** Files the learner attached to this message. */
	files?: FileRef[];
	/** Background jobs whose results this message carries to the tutor. */
	jobIds?: string[];
	/** Coding questions: what the learner's browser reported from the tests, a code submission's language and the thinking sent with it. */
	run?: { status: "passed" | "failed" | "error"; summary: string; output: string };
	language?: string;
	thinking?: string;
};

export interface StoredMessage {
	id: string;
	seq: number;
	role: "user" | "assistant";
	content: Block[];
	meta: MessageMeta | null;
	createdAt: Date;
}
