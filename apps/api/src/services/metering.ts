/** Pricing and the usage ledger. One ai_usage row per Claude call, dollars frozen when written. */
import { aiUsage, type Db } from "@renfy/db";
import type { Env } from "../env.ts";
import { notePaused } from "./budget.ts";

/** USD per million tokens. */
export interface ModelPrice {
	input: number;
	output: number;
	cacheRead: number;
	cacheWrite: number;
}

export const MODEL_PRICES: Record<string, ModelPrice> = {
	"claude-sonnet-5-5": { input: 2, output: 10, cacheRead: 0.2, cacheWrite: 2.5 },
	"claude-haiku-5-5": { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 },
};

/** USD for one web search. */
export const WEB_SEARCH_USD = 10 / 1000;
/** Charged when a model has no price, so an unknown model never looks free. */
export const UNPRICED_CALL_USD = 0.1;

/** The `usage` object of an Anthropic message. */
export interface AnthropicUsage {
	input_tokens?: number | null;
	output_tokens?: number | null;
	cache_read_input_tokens?: number | null;
	cache_creation_input_tokens?: number | null;
	server_tool_use?: { web_search_requests?: number | null } | null;
}

export function priceOf(model: string): ModelPrice | undefined {
	if (MODEL_PRICES[model]) return MODEL_PRICES[model];
	// A dated id such as claude-sonnet-5-5-20261101 prices like its family.
	const family = Object.keys(MODEL_PRICES).find((k) => model.startsWith(`${k}-`));
	return family ? MODEL_PRICES[family] : undefined;
}

export function costOf(model: string, usage: AnthropicUsage): { usd: number; estimated: boolean } {
	// A model reached through Renfy Connect runs on the learner's own computer and subscription: $0 to Renfy, not "unpriced".
	if (model.startsWith("connect:")) return { usd: 0, estimated: false };
	const price = priceOf(model);
	if (!price) return { usd: UNPRICED_CALL_USD, estimated: true };
	const searches = usage.server_tool_use?.web_search_requests ?? 0;
	const usd =
		((usage.input_tokens ?? 0) * price.input +
			(usage.output_tokens ?? 0) * price.output +
			(usage.cache_read_input_tokens ?? 0) * price.cacheRead +
			(usage.cache_creation_input_tokens ?? 0) * price.cacheWrite) /
			1_000_000 +
		searches * WEB_SEARCH_USD;
	return { usd, estimated: false };
}

export type UsageWork = "turn" | "judge" | "design" | "compaction" | "graph" | "research" | "visual" | "demo" | "cards" | "note";

export interface UsageInput {
	userId: string;
	chatId?: string | null;
	work: UsageWork;
	model: string;
	usage: AnthropicUsage;
	ownKey: boolean;
	/** For tests. */
	now?: Date;
	/** When given, a call that uses up the learner's budget records `budget_paused` straight away. */
	env?: Env;
}

/** Write one ledger row and return its dollars. A call with no tokens at all writes nothing and costs 0. */
export async function recordUsage(db: Db, input: UsageInput): Promise<number> {
	const u = input.usage;
	const tokens = (u.input_tokens ?? 0) + (u.output_tokens ?? 0) + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0);
	if (tokens === 0 && !(u.server_tool_use?.web_search_requests ?? 0)) return 0;
	const priced = costOf(input.model, u);
	// A model Renfy has no price for is never charged to Renfy's books when the learner pays: it stays unpriced, not free.
	const estimated = priced.estimated;
	const usd = input.ownKey && estimated ? 0 : priced.usd;
	await db.insert(aiUsage).values({
		id: crypto.randomUUID(),
		userId: input.userId,
		chatId: input.chatId ?? null,
		work: input.work,
		model: input.model,
		inputTokens: u.input_tokens ?? 0,
		outputTokens: u.output_tokens ?? 0,
		cacheReadTokens: u.cache_read_input_tokens ?? 0,
		cacheWriteTokens: u.cache_creation_input_tokens ?? 0,
		webSearches: u.server_tool_use?.web_search_requests ?? 0,
		usd,
		estimated,
		ownKey: input.ownKey,
		...(input.now ? { createdAt: input.now } : {}),
	});
	if (input.env && !input.ownKey) await notePaused(db, input.env, input.userId, input.now ?? new Date());
	return usd;
}
