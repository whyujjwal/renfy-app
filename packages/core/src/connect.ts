/**
 * Renfy Connect: the wire protocol between Renfy's server and the small program
 * a learner runs on their own computer (apps/connect). Both sides import this
 * file, so a request that one side builds is exactly what the other checks.
 *
 * The program only relays model calls. A request carries a model, a prompt, the
 * conversation and the tools the model may ask for. It never carries anything to
 * run. The reply is text, tool requests (handed back to the server, never run
 * here), usage and a stop reason.
 */
import { z } from "zod";

/** The providers a computer can offer. */
export const ConnectProviders = ["chatgpt", "copilot", "grok", "claude-code", "local"] as const;
export type ConnectProvider = (typeof ConnectProviders)[number];

export const CONNECT_PROVIDER_LABELS: Record<ConnectProvider, string> = {
	chatgpt: "ChatGPT",
	copilot: "GitHub Copilot",
	grok: "Grok",
	"claude-code": "Claude Code",
	local: "Local model server",
};

/** Bounds on a request and its reply. The program and the server both enforce them. */
export const CONNECT_LIMITS = {
	maxSystemChars: 200_000,
	maxMessages: 400,
	maxBlocksPerMessage: 200,
	maxTextChars: 400_000,
	maxTools: 64,
	maxOutputTokens: 64_000,
	/** A whole request, as JSON. */
	maxRequestBytes: 2_000_000,
	/** One batch of events posted back. */
	maxEventBatch: 100,
	maxEventBatchBytes: 256_000,
	/** All events of one job. */
	maxEventsPerJob: 20_000,
	maxEventBytesPerJob: 4_000_000,
	/** The program gives up on a model call after this long. */
	requestTimeoutMs: 300_000,
	/** At most this many calls at once on one computer. */
	maxConcurrent: 2,
	maxDevicesPerLearner: 5,
	/** One long poll. */
	pollSeconds: 25,
} as const;

/** A computer is online when it polled within this long. */
export const ONLINE_WINDOW_MS = 60_000;
export function isOnline(lastSeenAt: Date | null, now: Date): boolean {
	return lastSeenAt !== null && now.getTime() - lastSeenAt.getTime() <= ONLINE_WINDOW_MS;
}

// ------------------------------------------------------------------ the request

const text = z.string().max(CONNECT_LIMITS.maxTextChars);

const TextBlock = z.strictObject({ type: z.literal("text"), text });
const ToolUseBlock = z.strictObject({
	type: z.literal("tool_use"),
	id: z.string().min(1).max(200),
	name: z.string().min(1).max(200),
	input: z.record(z.string(), z.unknown()),
});
const ToolResultBlock = z.strictObject({
	type: z.literal("tool_result"),
	tool_use_id: z.string().min(1).max(200),
	content: z.union([text, z.array(TextBlock).max(CONNECT_LIMITS.maxBlocksPerMessage)]),
	is_error: z.boolean().optional(),
});
/** The block shapes the tutor stores: text, tool_use, tool_result. Anything else is refused. */
export const ConnectBlock = z.discriminatedUnion("type", [TextBlock, ToolUseBlock, ToolResultBlock]);
export type ConnectBlock = z.infer<typeof ConnectBlock>;

export const ConnectMessage = z.strictObject({
	role: z.enum(["user", "assistant"]),
	content: z.array(ConnectBlock).min(1).max(CONNECT_LIMITS.maxBlocksPerMessage),
});
export type ConnectMessage = z.infer<typeof ConnectMessage>;

export const ConnectTool = z.strictObject({
	name: z.string().min(1).max(64).regex(/^[A-Za-z0-9_-]+$/, "Tool names use letters, digits, - and _"),
	description: z.string().max(10_000).optional(),
	input_schema: z.record(z.string(), z.unknown()),
});
export type ConnectTool = z.infer<typeof ConnectTool>;

/** What the server asks a computer to run. The interface the model layer calls (see docs/connect.md). */
export const ConnectModelRequest = z.strictObject({
	provider: z.enum(ConnectProviders),
	model: z.string().min(1).max(200),
	system: z.string().max(CONNECT_LIMITS.maxSystemChars),
	messages: z.array(ConnectMessage).min(1).max(CONNECT_LIMITS.maxMessages),
	tools: z.array(ConnectTool).max(CONNECT_LIMITS.maxTools).default([]),
	maxTokens: z.number().int().min(1).max(CONNECT_LIMITS.maxOutputTokens),
});
export type ConnectModelRequest = z.infer<typeof ConnectModelRequest>;

export function requestBytes(request: ConnectModelRequest): number {
	return new TextEncoder().encode(JSON.stringify(request)).length;
}

// ------------------------------------------------------------------ the reply

export const ConnectStopReasons = ["end_turn", "tool_use", "max_tokens", "refusal"] as const;
export type ConnectStopReason = (typeof ConnectStopReasons)[number];

export const ConnectEvent = z.discriminatedUnion("type", [
	z.strictObject({ type: z.literal("text"), text: z.string().max(64_000) }),
	z.strictObject({ type: z.literal("tool_call"), id: z.string().min(1).max(200), name: z.string().min(1).max(200), input: z.record(z.string(), z.unknown()) }),
	z.strictObject({ type: z.literal("usage"), inputTokens: z.number().int().min(0), outputTokens: z.number().int().min(0) }),
	z.strictObject({ type: z.literal("stop"), reason: z.enum(ConnectStopReasons) }),
	z.strictObject({ type: z.literal("error"), message: z.string().max(2_000) }),
]);
export type ConnectEvent = z.infer<typeof ConnectEvent>;

/** An event with its place in the stream. The server keeps the first copy of each seq, so a retry is safe. */
export const ConnectSeqEvent = z.strictObject({ seq: z.number().int().min(0).max(CONNECT_LIMITS.maxEventsPerJob), event: ConnectEvent });
export type ConnectSeqEvent = z.infer<typeof ConnectSeqEvent>;

// ------------------------------------------------------------------ the conversation

export const ConnectProviderReport = z.strictObject({
	id: z.enum(ConnectProviders),
	label: z.string().min(1).max(60),
	models: z.array(z.strictObject({ id: z.string().min(1).max(200), name: z.string().min(1).max(200) })).max(200),
});
export type ConnectProviderReport = z.infer<typeof ConnectProviderReport>;

/** POST /api/v1/connect/poll: "here is what I can serve; give me work". */
export const ConnectPollBody = z.strictObject({
	providers: z.array(ConnectProviderReport).max(ConnectProviders.length),
	/** Seconds to wait for work, at most 25. Programs leave it out. */
	waitSeconds: z.number().min(0).max(CONNECT_LIMITS.pollSeconds).optional(),
	/** True when the program is already serving as many requests as it allows: it stays online but is handed no work. */
	busy: z.boolean().optional(),
});
export type ConnectPollBody = z.infer<typeof ConnectPollBody>;

/** The answer to a poll that found work. A poll with no work answers 204 with no body. */
export interface ConnectPollJob {
	jobId: string;
	request: ConnectModelRequest;
}

/** POST /api/v1/connect/jobs/:id/events */
export const ConnectEventsBody = z.strictObject({ events: z.array(ConnectSeqEvent).min(1).max(CONNECT_LIMITS.maxEventBatch) });
export type ConnectEventsBody = z.infer<typeof ConnectEventsBody>;

/** The answer to an events post. `cancel` true means the requester has gone: stop work. */
export interface ConnectEventsReply {
	ok: true;
	cancel: boolean;
}

// ------------------------------------------------------------------ what the settings page sees

export interface ConnectDeviceView {
	id: string;
	name: string;
	createdAt: string;
	lastUsedAt: string | null;
	online: boolean;
	providers: ConnectProviderReport[];
}

export const CreateConnectDeviceBody = z.object({ name: z.string().trim().min(1, "Give this computer a name").max(40, "Use 40 characters or fewer") });
export type CreateConnectDeviceBody = z.infer<typeof CreateConnectDeviceBody>;

/** Shown once: the token is not kept anywhere on the server. */
export interface CreatedConnectDevice {
	device: ConnectDeviceView;
	token: string;
}

export const DEVICE_TOKEN_PREFIX = "rcn_";
