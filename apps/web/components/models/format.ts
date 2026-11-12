import type { CacheRetention, ChatUsageView, ModelEntry, ThinkingLevel } from "@renfy/core/connections";

const trim = (n: number) => String(Math.round(n * 10) / 10);

/** 12400 becomes 12.4k, 1000000 becomes 1M. */
export function formatTokens(n: number): string {
	if (n >= 1_000_000) return `${trim(n / 1_000_000)}M`;
	if (n >= 1_000) return `${trim(n / 1_000)}k`;
	return String(Math.round(n));
}

/** USD per million tokens, or a plain note when Renfy has no price. Unpriced is never shown as free. */
export function priceLabel(price: ModelEntry["price"]): string {
	if (!price) return "Price not known";
	const f = (n: number) => `$${n < 1 ? n.toFixed(2) : Number.isInteger(n) ? String(n) : n.toFixed(2)}`;
	return `${f(price.input)} in, ${f(price.output)} out per million`;
}

export const THINKING_WORDS: Record<ThinkingLevel, string> = { off: "Off", low: "Low", medium: "Medium", high: "High" };
export const THINKING_HELP: Record<ThinkingLevel, string> = {
	off: "Answers straight away.",
	low: "A little thought before answering.",
	medium: "Thinks before it answers.",
	high: "Thinks hard. Slower, and uses more.",
};

export const CACHE_OPTIONS: Array<{ value: CacheRetention; label: string; help: string }> = [
	{ value: "default", label: "Default", help: "Let the provider decide." },
	{ value: "none", label: "Do not ask for caching", help: "Providers may still cache by themselves." },
	{ value: "short", label: "Short", help: "Keep the start of the chat ready for a few minutes. Claude only." },
	{ value: "long", label: "Long", help: "Keep it ready for an hour. Writing it can cost more. Claude only." },
];
export const cacheWords = (v: CacheRetention) => CACHE_OPTIONS.find((o) => o.value === v)?.label ?? "Default";

/** Models in the order a picker lists them: saved providers as they were added, My computer last. */
export function orderModels(models: readonly ModelEntry[]): ModelEntry[] {
	const rank = (m: ModelEntry) => (m.provider === "computer" ? 1 : 0);
	return models.map((m, i) => ({ m, i })).sort((a, b) => rank(a.m) - rank(b.m) || a.i - b.i).map((x) => x.m);
}

/** The words for a model in a button: its name, which for My computer says the subscription too. */
export function modelName(models: readonly ModelEntry[] | undefined, connectionId: string, id: string): string {
	return models?.find((m) => m.connectionId === connectionId && m.id === id)?.name ?? id;
}

/** The meter's two short lines for a chat on the learner's own connection. */
export function usageLines(u: ChatUsageView): { context: string; spent: string } {
	const context =
		u.lastContextTokens === null
			? u.contextWindow
				? `Nothing read yet, room for ${formatTokens(u.contextWindow)}`
				: "Nothing read yet"
			: u.contextWindow
				? `${formatTokens(u.lastContextTokens)} of ${formatTokens(u.contextWindow)} read`
				: `${formatTokens(u.lastContextTokens)} read`;
	if (u.calls === 0) return { context, spent: "Nothing spent in this chat" };
	if (u.usd === null) return { context, spent: `${formatTokens(u.inputTokens)} in, ${formatTokens(u.outputTokens)} out. Price not known` };
	if (u.usd === 0 && !u.partlyUnpriced) return { context, spent: "Nothing charged by Renfy in this chat" };
	const usd = u.usd < 0.01 ? "under $0.01" : `$${u.usd.toFixed(2)}`;
	return { context, spent: `${usd} spent in this chat${u.partlyUnpriced ? " or more" : ""}` };
}
