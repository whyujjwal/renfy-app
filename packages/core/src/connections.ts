/**
 * Connections: the AI providers a learner on "Your own AI" has saved, the three model slots, and the
 * per-chat model choice. Pure: the presets, the model catalog rules, thinking levels, and the zod bodies
 * and views the API and the apps share. Secrets never appear here: a view carries the last four characters.
 *
 * The model pickers follow LearnHarness (AGPL-3.0): Strong teaches, Cheap helps, Vision reads images.
 */
import { z } from "zod";

export const PROVIDER_IDS = ["anthropic", "openai", "google", "xai", "openrouter", "groq", "deepseek", "mistral", "together", "fireworks", "cerebras", "custom"] as const;
export type ProviderId = (typeof PROVIDER_IDS)[number];

/**
 * The one saved connection that stands for the learner's own computer (Renfy Connect). It is not a preset:
 * it has no key and no address, and it cannot be added by hand. Its models are "<connectProvider>/<modelId>".
 */
export const COMPUTER_PROVIDER = "computer" as const;
export type StoredProvider = ProviderId | typeof COMPUTER_PROVIDER;
export const COMPUTER_LABEL = "My computer";
/** One row per learner, so the id never changes. */
export const computerConnectionId = (userId: string): string => `computer:${userId}`;
export const isComputerConnection = (provider: string): boolean => provider === COMPUTER_PROVIDER;

/** `chatgpt/gpt-5` is the ChatGPT subscription's gpt-5. Split at the first slash only: a local model may have its own. */
export function splitComputerModel(id: string): { provider: string; model: string } | null {
	const at = id.indexOf("/");
	if (at <= 0 || at === id.length - 1) return null;
	return { provider: id.slice(0, at), model: id.slice(at + 1) };
}

/** Tokens a My computer model reads at once: what Renfy knows, else 32,000 for a local model and 128,000 for the rest. */
export function computerContextWindow(id: string): number {
	const split = splitComputerModel(id);
	return (split ? knownContextWindow(split.model) : null) ?? (split?.provider === "local" ? 32_000 : 128_000);
}

export interface ProviderPreset {
	id: ProviderId;
	label: string;
	/** The API base. Anthropic uses its own SDK; every other one speaks the OpenAI chat format. */
	baseUrl: string;
	kind: "anthropic" | "openai";
	keyHint: string;
	/** Where a learner gets a key. */
	keyUrl: string;
	/** Suggested models until "Test connection" has listed the real ones. */
	suggested: string[];
}

export const PROVIDER_PRESETS: readonly ProviderPreset[] = [
	{ id: "anthropic", label: "Anthropic", baseUrl: "https://api.anthropic.com", kind: "anthropic", keyHint: "sk-ant-", keyUrl: "https://console.anthropic.com/settings/keys", suggested: ["claude-sonnet-5-5", "claude-haiku-5-5"] },
	{ id: "openai", label: "OpenAI", baseUrl: "https://api.openai.com/v1", kind: "openai", keyHint: "sk-", keyUrl: "https://platform.openai.com/api-keys", suggested: ["gpt-4.1", "gpt-4.1-mini", "o4-mini"] },
	{ id: "google", label: "Google Gemini", baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai", kind: "openai", keyHint: "AIza", keyUrl: "https://aistudio.google.com/apikey", suggested: ["gemini-2.5-pro", "gemini-2.5-flash"] },
	{ id: "xai", label: "xAI", baseUrl: "https://api.x.ai/v1", kind: "openai", keyHint: "xai-", keyUrl: "https://console.x.ai", suggested: ["grok-4", "grok-3-mini"] },
	{ id: "openrouter", label: "OpenRouter", baseUrl: "https://openrouter.ai/api/v1", kind: "openai", keyHint: "sk-or-", keyUrl: "https://openrouter.ai/keys", suggested: ["openai/gpt-4.1", "google/gemini-2.5-flash"] },
	{ id: "groq", label: "Groq", baseUrl: "https://api.groq.com/openai/v1", kind: "openai", keyHint: "gsk_", keyUrl: "https://console.groq.com/keys", suggested: ["llama-3.3-70b-versatile"] },
	{ id: "deepseek", label: "DeepSeek", baseUrl: "https://api.deepseek.com/v1", kind: "openai", keyHint: "sk-", keyUrl: "https://platform.deepseek.com/api_keys", suggested: ["deepseek-chat", "deepseek-reasoner"] },
	{ id: "mistral", label: "Mistral", baseUrl: "https://api.mistral.ai/v1", kind: "openai", keyHint: "", keyUrl: "https://console.mistral.ai/api-keys", suggested: ["mistral-large-latest", "mistral-small-latest"] },
	{ id: "together", label: "Together", baseUrl: "https://api.together.xyz/v1", kind: "openai", keyHint: "", keyUrl: "https://api.together.ai/settings/api-keys", suggested: ["meta-llama/Llama-3.3-70B-Instruct-Turbo"] },
	{ id: "fireworks", label: "Fireworks", baseUrl: "https://api.fireworks.ai/inference/v1", kind: "openai", keyHint: "fw_", keyUrl: "https://fireworks.ai/account/api-keys", suggested: ["accounts/fireworks/models/llama-v3p3-70b-instruct"] },
	{ id: "cerebras", label: "Cerebras", baseUrl: "https://api.cerebras.ai/v1", kind: "openai", keyHint: "csk-", keyUrl: "https://cloud.cerebras.ai", suggested: ["llama-3.3-70b"] },
	{ id: "custom", label: "Custom endpoint", baseUrl: "", kind: "openai", keyHint: "", keyUrl: "", suggested: [] },
];

export function presetOf(id: string): ProviderPreset | undefined {
	return PROVIDER_PRESETS.find((p) => p.id === id);
}

// ------------------------------------------------------------------ thinking and cache

export const THINKING_LEVELS = ["off", "low", "medium", "high"] as const;
export type ThinkingLevel = (typeof THINKING_LEVELS)[number];
/** The level a fresh model pick gets first: the first one the model supports (LearnHarness's order). */
export const DEFAULT_THINKING_ORDER: readonly ThinkingLevel[] = ["medium", "low", "high", "off"];

export const CACHE_RETENTIONS = ["default", "none", "short", "long"] as const;
export type CacheRetention = (typeof CACHE_RETENTIONS)[number];

export const MODEL_SLOTS = ["strong", "cheap", "vision"] as const;
export type ModelSlot = (typeof MODEL_SLOTS)[number];
export const SLOT_META: Record<ModelSlot, { label: string; roster: string }> = {
	strong: { label: "Strong", roster: "The main model for your sessions" },
	cheap: { label: "Cheap", roster: "The helper that grades reviews and does quick jobs" },
	vision: { label: "Vision", roster: "The model that reads images" },
};

// ------------------------------------------------------------------ the model catalog

export interface ModelEntry {
	connectionId: string;
	provider: StoredProvider;
	/** The connection's own name, for custom endpoints. */
	connectionLabel: string;
	id: string;
	name: string;
	contextWindow: number | null;
	input: Array<"text" | "image">;
	/** USD per million tokens, or null when Renfy has no price. Unpriced is not free. */
	price: { input: number; output: number } | null;
	supportedLevels: ThinkingLevel[];
	/** My computer models only: the program that serves it is not running right now. */
	offline?: boolean;
}

/** The thinking levels a model takes. Models that do not think report exactly ["off"]. */
export function supportedLevels(provider: StoredProvider, modelId: string, declaredReasoning = false): ThinkingLevel[] {
	// Renfy Connect carries no thinking setting.
	if (provider === COMPUTER_PROVIDER) return ["off"];
	const id = modelId.toLowerCase().split("/").pop() ?? "";
	const all: ThinkingLevel[] = ["off", "low", "medium", "high"];
	if (provider === "anthropic" || id.startsWith("claude")) return all;
	if (provider === "custom") return declaredReasoning ? all : ["off"];
	if (/^(o\d|gpt-5)/.test(id)) return ["low", "medium", "high"];
	if (id.startsWith("gemini-2.5") || id.startsWith("gemini-3")) return id.includes("pro") ? ["low", "medium", "high"] : all;
	if (id.startsWith("grok-3-mini")) return ["low", "high"];
	if (id.startsWith("grok-4")) return ["off"];
	if (id.includes("gpt-oss")) return ["low", "medium", "high"];
	return declaredReasoning ? all : ["off"];
}

/** The first level of the default order the model supports, else its first, else "off". */
export function defaultLevel(supported: readonly ThinkingLevel[]): ThinkingLevel {
	for (const l of DEFAULT_THINKING_ORDER) if (supported.includes(l)) return l;
	return supported[0] ?? "off";
}

/** A level the model lacks moves to the nearest one it has (up before down on a tie). */
export function clampLevel(level: ThinkingLevel, supported: readonly ThinkingLevel[]): ThinkingLevel {
	if (supported.length === 0 || supported.includes(level)) return level;
	const at = THINKING_LEVELS.indexOf(level);
	let best: ThinkingLevel = supported[0]!;
	let bestGap = Infinity;
	for (const s of supported) {
		const gap = Math.abs(THINKING_LEVELS.indexOf(s) - at);
		if (gap < bestGap) {
			best = s;
			bestGap = gap;
		}
	}
	return best;
}

/** Context windows by model family, in tokens. Unknown models use the connection's own number. */
export function knownContextWindow(modelId: string): number | null {
	const id = modelId.toLowerCase().split("/").pop() ?? "";
	if (id.startsWith("claude")) return 200_000;
	if (id.startsWith("gemini")) return 1_000_000;
	if (id.startsWith("gpt-4.1")) return 1_000_000;
	if (id.startsWith("gpt-5")) return 400_000;
	if (/^(gpt-4o|o\d)/.test(id)) return 128_000;
	if (id.startsWith("grok-4")) return 256_000;
	if (id.startsWith("grok")) return 131_072;
	if (id.startsWith("deepseek")) return 128_000;
	if (id.startsWith("mistral") || id.startsWith("llama-3")) return 128_000;
	return null;
}

/** Models that read images, by family. Custom endpoint models stay selectable for Vision. */
export function readsImages(provider: StoredProvider, modelId: string): boolean {
	const id = modelId.toLowerCase().split("/").pop() ?? "";
	if (provider === "custom" || provider === COMPUTER_PROVIDER) return false;
	return /^(claude|gemini|gpt-4o|gpt-4\.1|gpt-5|o\d|grok-4|grok-2-vision|pixtral|llama-3\.2-.*vision|llama-4)/.test(id);
}

/** Smallest context a fallback assumes for a model nobody told us about. */
export const FALLBACK_CONTEXT = 32_000;

/** Ranked fuzzy match: every character of the query appears in order. Higher is better; null is no match. */
export function fuzzyScore(query: string, ...terms: string[]): number | null {
	const q = query.trim().toLowerCase();
	if (!q) return 0;
	let best: number | null = null;
	for (const term of terms) {
		const t = term.toLowerCase();
		const whole = t.indexOf(q);
		let score: number | null = null;
		if (whole >= 0) score = 1000 - whole * 5 - (t.length - q.length);
		else {
			let at = 0;
			let gaps = 0;
			let ok = true;
			for (const ch of q) {
				const found = t.indexOf(ch, at);
				if (found < 0) {
					ok = false;
					break;
				}
				gaps += found - at;
				at = found + 1;
			}
			if (ok) score = 500 - gaps;
		}
		if (score !== null && (best === null || score > best)) best = score;
	}
	return best;
}

// ------------------------------------------------------------------ bodies

const slotPick = z.object({ connectionId: z.string().min(1).max(80), model: z.string().min(1).max(200) });
export const ThinkingLevelSchema = z.enum(THINKING_LEVELS);

export const ConnectionBody = z.object({
	provider: z.enum(PROVIDER_IDS),
	/** A name for a custom endpoint. */
	label: z.string().trim().min(1).max(60).optional(),
	/** Required for a custom endpoint. The whole API base, such as https://example.com/v1. */
	baseUrl: z.string().trim().max(300).optional(),
	apiKey: z.string().trim().min(8).max(400),
	/** Model ids to offer, for endpoints that cannot list them. */
	models: z.array(z.string().trim().min(1).max(200)).max(50).optional(),
	/** Tokens a custom endpoint's models can read at once. */
	contextTokens: z.number().int().min(2000).max(10_000_000).optional(),
	/** A custom endpoint's models think when asked to. */
	reasoning: z.boolean().optional(),
});
export type ConnectionBody = z.infer<typeof ConnectionBody>;

export const ConnectionPatchBody = z
	.object({
		apiKey: z.string().trim().min(8).max(400),
		models: z.array(z.string().trim().min(1).max(200)).max(50),
		contextTokens: z.number().int().min(2000).max(10_000_000).nullable(),
		reasoning: z.boolean(),
		label: z.string().trim().min(1).max(60),
	})
	.partial();
export type ConnectionPatchBody = z.infer<typeof ConnectionPatchBody>;

export const SlotsBody = z
	.object({
		strong: slotPick.nullable(),
		cheap: slotPick.nullable(),
		vision: slotPick.nullable(),
		/** The thinking level for the strong slot; null leaves the model's own default. */
		strongThinking: ThinkingLevelSchema.nullable(),
		cacheStrong: z.enum(CACHE_RETENTIONS),
		cacheCheap: z.enum(CACHE_RETENTIONS),
		cacheVision: z.enum(CACHE_RETENTIONS),
	})
	.partial();
export type SlotsBody = z.infer<typeof SlotsBody>;

/** One chat's own model, over the saved slots. */
export const ChatModelBody = z.object({ connectionId: z.string().min(1).max(80), model: z.string().min(1).max(200), thinking: ThinkingLevelSchema.nullable().optional() });
export type ChatModelBody = z.infer<typeof ChatModelBody>;

export const SEARCH_ENGINES = ["tavily", "brave", "exa"] as const;
export type SearchEngine = (typeof SEARCH_ENGINES)[number];
export const SearchKeyBody = z.object({ engine: z.enum(SEARCH_ENGINES), apiKey: z.string().trim().min(8).max(400) });
export type SearchKeyBody = z.infer<typeof SearchKeyBody>;

// ------------------------------------------------------------------ views

export interface ConnectionView {
	id: string;
	provider: ProviderId;
	label: string;
	baseUrl: string;
	/** Last four characters of the key. Never more. */
	last4: string;
	models: string[];
	contextTokens: number | null;
	reasoning: boolean;
	createdAt: string;
}

export interface SlotPickView {
	connectionId: string;
	model: string;
}

export interface SlotsView {
	strong: SlotPickView | null;
	cheap: SlotPickView | null;
	vision: SlotPickView | null;
	strongThinking: ThinkingLevel | null;
	cacheStrong: CacheRetention;
	cacheCheap: CacheRetention;
	cacheVision: CacheRetention;
}

/** The learner's own computer as the pickers see it. Null until a computer is paired. */
export interface ComputerView {
	connectionId: string;
	paired: number;
	/** At least one paired computer has the program running. */
	online: boolean;
}

export interface ConnectionsView {
	/** False until the learner is on "Your own AI". */
	enabled: boolean;
	/** Saved providers with keys. My computer is not in this list: see `computer`. */
	connections: ConnectionView[];
	computer: ComputerView | null;
	slots: SlotsView;
	search: { engine: SearchEngine; last4: string } | null;
	models: ModelEntry[];
}

export interface TestConnectionResult {
	ok: boolean;
	message: string;
	models: string[];
}

export interface ChatModelView {
	/** The model this chat runs on, and whether the chat chose it or it is the saved Strong slot. */
	connectionId: string | null;
	model: string | null;
	thinking: ThinkingLevel | null;
	own: boolean;
	pinned: boolean;
	supportedLevels: ThinkingLevel[];
	contextTokens: number | null;
}

/** What a learner on their own connection has spent in one chat. Unpriced models report tokens only. */
export interface ChatUsageView {
	calls: number;
	inputTokens: number;
	outputTokens: number;
	cacheReadTokens: number;
	/** Tokens the last call read, for the context meter. */
	lastContextTokens: number | null;
	contextWindow: number | null;
	/** Dollars for the priced calls; null when none had a price. */
	usd: number | null;
	/** Some calls had no price, so the dollars are a floor. */
	partlyUnpriced: boolean;
}

// ------------------------------------------------------------------ reading the catalog

/** Models in the order a picker lists them: saved providers as they were added, My computer last. */
export function orderModels(models: readonly ModelEntry[]): ModelEntry[] {
	const rank = (m: ModelEntry) => (m.provider === "computer" ? 1 : 0);
	return models.map((m, i) => ({ m, i })).sort((a, b) => rank(a.m) - rank(b.m) || a.i - b.i).map((x) => x.m);
}

/** The words for a model in a button: its name, which for My computer says the subscription too. */
export function modelName(models: readonly ModelEntry[] | undefined, connectionId: string, id: string): string {
	return models?.find((m) => m.connectionId === connectionId && m.id === id)?.name ?? id;
}
