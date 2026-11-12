/**
 * The model client behind "My computer": a learner's own computer, reached through Renfy Connect, serving
 * ChatGPT, Copilot, Grok, Claude Code or a local model. A model id here is `<connectProvider>/<modelId>`,
 * for example `chatgpt/gpt-5` or `local/llama3.2`.
 *
 * It turns a model request into the bounded Connect request (text, tool calls and tool results only),
 * relays the events as they arrive, and builds the same answer blocks every other client builds. It
 * writes no usage row: the caller records usage once for every client, from the usage returned here, and
 * a `connect:` model is always the learner's own and costs Renfy nothing (see costOf).
 */
import { CONNECT_LIMITS, requestBytes, type ConnectBlock, type ConnectEvent, type ConnectMessage, type ConnectModelRequest, type ConnectProvider } from "@renfy/core/connect";
import { knownContextWindow, splitComputerModel } from "@renfy/core/connections";
import type { AppDeps } from "../../lib/deps.ts";
import { runViaConnect, type RunViaConnectOptions } from "../connect.ts";
import type { AnthropicUsage } from "../metering.ts";
import { afterCompaction } from "./translate.ts";
import type { Block, ChatMsg, CompleteResult, ModelClient, ModelRequest, ModelResult, StreamHandlers } from "./types.ts";

/** A problem with the learner's computer, in Connect's own plain sentence. The tutor shows it as written. */
export class ConnectModelError extends Error {
	constructor(message: string) {
		super(message);
		this.name = "ConnectModelError";
	}
}

const PICTURE_NOTE = "[A picture was shared here. This model cannot see pictures.]";
const PDF_NOTE = "[A PDF was shared here. This model cannot read PDFs.]";
const TOOL_NAME = /^[A-Za-z0-9_-]+$/;

const cut = (s: string, max = CONNECT_LIMITS.maxTextChars) => (s.length > max ? s.slice(0, max) : s);

/** The words of a tool result: its text, with a note where a picture or PDF would have been. */
function flatten(content: unknown): string {
	if (typeof content === "string") return content;
	if (!Array.isArray(content)) return "";
	return content
		.map((p) => {
			const part = p as { type?: string; text?: unknown };
			if (part?.type === "image") return PICTURE_NOTE;
			if (part?.type === "document") return PDF_NOTE;
			return typeof part?.text === "string" ? part.text : "";
		})
		.join("");
}

function blocksOf(content: Block[]): ConnectBlock[] {
	const out: ConnectBlock[] = [];
	for (const b of content) {
		switch (b.type) {
			case "text": {
				const text = String(b.text ?? "");
				if (text) out.push({ type: "text", text: cut(text) });
				break;
			}
			case "image":
				out.push({ type: "text", text: PICTURE_NOTE });
				break;
			case "document":
				out.push({ type: "text", text: PDF_NOTE });
				break;
			case "tool_use": {
				const id = String(b.id ?? "");
				const name = String(b.name ?? "");
				if (!id || !name) break;
				const input = b.input && typeof b.input === "object" && !Array.isArray(b.input) ? (b.input as Record<string, unknown>) : {};
				out.push({ type: "tool_use", id: id.slice(0, 200), name: name.slice(0, 200), input });
				break;
			}
			case "tool_result": {
				const id = String(b.tool_use_id ?? "");
				if (!id) break;
				const text = cut(flatten(b.content)) || "No output.";
				out.push({ type: "tool_result", tool_use_id: id.slice(0, 200), content: text, ...(b.is_error === true ? { is_error: true } : {}) });
				break;
			}
			// thinking, server tool use and the rest are Claude's own: they are left out, never faked
		}
	}
	return out.slice(0, CONNECT_LIMITS.maxBlocksPerMessage);
}

const startsTurn = (m: ConnectMessage) => m.role === "user" && !m.content.some((b) => b.type === "tool_result");

/** Drop messages from the oldest end, keeping whole turns so a tool result never loses its call. */
function dropOldest(messages: ConnectMessage[], keepAtMost: number): ConnectMessage[] {
	let from = Math.max(0, messages.length - keepAtMost);
	for (let i = from; i < messages.length; i++) {
		if (startsTurn(messages[i]!)) return messages.slice(i);
	}
	// No turn starts inside the window: take the tail and strip any result whose call was cut off.
	const tail = messages.slice(from);
	const cleaned: ConnectMessage[] = [];
	for (const m of tail) {
		const content = cleaned.length === 0 ? m.content.filter((b) => b.type !== "tool_result") : m.content;
		if (content.length) cleaned.push({ role: m.role, content });
	}
	return cleaned.length ? cleaned : tail.slice(-1);
}

/** The Connect request for a model request. Pure, so the limits are testable without a computer. */
export function toConnectRequest(req: Pick<ModelRequest, "model" | "system" | "messages" | "tools" | "maxTokens">): ConnectModelRequest {
	const split = splitComputerModel(req.model);
	const provider = (split?.provider ?? "local") as ConnectProvider;
	const model = split?.model ?? req.model;

	let messages: ConnectMessage[] = [];
	for (const m of afterCompaction(req.messages as ChatMsg[])) {
		const content = blocksOf(m.content);
		if (content.length) messages.push({ role: m.role, content });
	}
	// The conversation begins with the learner.
	const first = messages.findIndex(startsTurn);
	if (first > 0) messages = messages.slice(first);
	if (messages.length > CONNECT_LIMITS.maxMessages) messages = dropOldest(messages, CONNECT_LIMITS.maxMessages);

	const tools = req.tools
		.filter((t) => t.name.length <= 64 && TOOL_NAME.test(t.name))
		.slice(0, CONNECT_LIMITS.maxTools)
		.map((t) => ({ name: t.name, ...(t.description ? { description: t.description.slice(0, 10_000) } : {}), input_schema: t.schema }));

	const build = (): ConnectModelRequest => ({
		provider,
		model,
		system: req.system.slice(0, CONNECT_LIMITS.maxSystemChars),
		messages,
		tools,
		maxTokens: Math.max(1, Math.min(Math.floor(req.maxTokens), CONNECT_LIMITS.maxOutputTokens)),
	});
	let out = build();
	// Too big for one request: leave out the earliest turns until it fits (the saved chat is never changed).
	while (requestBytes(out) > CONNECT_LIMITS.maxRequestBytes && messages.length > 1) {
		const next = messages.findIndex((m, i) => i > 0 && startsTurn(m));
		if (next < 0) break;
		messages = messages.slice(next);
		out = build();
	}
	return out;
}

export interface ConnectModelClientOptions {
	deps: Pick<AppDeps, "db" | "now">;
	userId: string;
	/** The connect model id, `<provider>/<model>`; sets how much the client says it can read. */
	model?: string;
	chatId?: string | null;
	/** Test seams: poll and time-out settings for runViaConnect. */
	run?: Pick<RunViaConnectOptions, "pollMs" | "pickupTimeoutMs" | "idleTimeoutMs" | "totalTimeoutMs">;
}

const STOP: Record<string, string> = { end_turn: "end_turn", tool_use: "tool_use", max_tokens: "max_tokens", refusal: "refusal" };

export class ConnectModelClient implements ModelClient {
	readonly kind = "openai" as const;
	readonly caps;
	constructor(private readonly o: ConnectModelClientOptions) {
		const split = o.model ? splitComputerModel(o.model) : null;
		// Claude Code's own tools are off on the computer, so Renfy's search and fetch are used here too: no Claude-only features.
		this.caps = { anthropicFeatures: false, contextTokens: (split ? knownContextWindow(split.model) : null) ?? (split?.provider === "local" ? 32_000 : 128_000) };
	}

	private async *events(req: ModelRequest | Pick<ModelRequest, "model" | "system" | "messages" | "maxTokens" | "signal">, tools: boolean): AsyncGenerator<ConnectEvent> {
		const request = toConnectRequest({ ...req, tools: tools && "tools" in req ? req.tools : [] });
		const opts: RunViaConnectOptions = { ...this.o.run, signal: req.signal, chatId: this.o.chatId ?? null, recordUsage: false };
		yield* runViaConnect(this.o.deps, this.o.userId, request, opts);
	}

	async stream(req: ModelRequest, h: StreamHandlers = {}): Promise<ModelResult> {
		let text = "";
		let writing = false;
		let stop: string | null = null;
		let usage: AnthropicUsage = {};
		const calls: Block[] = [];
		for await (const ev of this.events(req, true)) {
			if (ev.type === "text") {
				if (!writing) {
					writing = true;
					h.onStatus?.("writing");
				}
				text += ev.text;
				h.onText?.(0, ev.text);
			} else if (ev.type === "tool_call") {
				calls.push({ type: "tool_use", id: ev.id, name: ev.name, input: ev.input });
			} else if (ev.type === "usage") {
				usage = { input_tokens: ev.inputTokens, output_tokens: ev.outputTokens };
			} else if (ev.type === "stop") {
				stop = ev.reason;
			} else if (ev.type === "error") {
				throw new ConnectModelError(ev.message);
			}
		}
		if (stop === null) {
			if (req.signal?.aborted) throw Object.assign(new Error("Stopped"), { name: "AbortError" });
			throw new ConnectModelError("Your computer stopped before it finished. Check Renfy Connect is running, then try again.");
		}
		const content: Block[] = [];
		if (text) content.push({ type: "text", text });
		content.push(...calls);
		const stopReason = calls.length > 0 && stop === "end_turn" ? "tool_use" : (STOP[stop] ?? "end_turn");
		return { id: `msg_${crypto.randomUUID()}`, model: this.modelId(req.model), content, stopReason, usage };
	}

	async complete(req: Pick<ModelRequest, "model" | "system" | "messages" | "maxTokens" | "signal">): Promise<CompleteResult> {
		let text = "";
		let usage: AnthropicUsage = {};
		let stopped = false;
		for await (const ev of this.events(req, false)) {
			if (ev.type === "text") text += ev.text;
			else if (ev.type === "usage") usage = { input_tokens: ev.inputTokens, output_tokens: ev.outputTokens };
			else if (ev.type === "stop") stopped = true;
			else if (ev.type === "error") throw new ConnectModelError(ev.message);
		}
		if (!stopped) {
			if (req.signal?.aborted) throw Object.assign(new Error("Stopped"), { name: "AbortError" });
			throw new ConnectModelError("Your computer stopped before it finished. Check Renfy Connect is running, then try again.");
		}
		return { text, model: this.modelId(req.model), usage };
	}

	/** The name usage is recorded under. */
	private modelId(id: string): string {
		return `connect:${id}`;
	}
}
