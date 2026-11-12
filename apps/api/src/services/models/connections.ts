/**
 * Connections: a learner's saved AI providers, the three model slots, their web search key, and the
 * model each chat runs on. Everything is scoped to the signed-in learner. Keys are encrypted with the
 * same AES-256-GCM store as the old own key and are never returned: a view carries four characters.
 */
import Anthropic from "@anthropic-ai/sdk";
import { and, eq } from "drizzle-orm";
import {
	CACHE_RETENTIONS,
	COMPUTER_PROVIDER,
	PROVIDER_PRESETS,
	computerContextWindow,
	splitComputerModel,
	clampLevel,
	defaultLevel,
	knownContextWindow,
	presetOf,
	readsImages,
	supportedLevels,
	type CacheRetention,
	type ChatModelBody,
	type ChatModelView,
	type ConnectionBody,
	type ConnectionPatchBody,
	type ConnectionsView,
	type ConnectionView,
	type ComputerView,
	type ModelEntry,
	type ProviderId,
	type StoredProvider,
	type SearchEngine,
	type SearchKeyBody,
	type SlotsBody,
	type SlotsView,
	type TestConnectionResult,
	type ThinkingLevel,
} from "@renfy/core/connections";
import { chatModels, chats, modelConnections, modelSlots, searchKeys, subscriptions, type ModelConnectionRow } from "@renfy/db";
import { nowOf, type AppDeps } from "../../lib/deps.ts";
import { rateLimit } from "../../lib/rate-limit.ts";
import { CONNECT_PROVIDER_LABELS, type ConnectDeviceView } from "@renfy/core/connect";
import { listDevices } from "../connect.ts";
import { decryptKey, encryptKey } from "../own-key.ts";
import { priceOf } from "../metering.ts";
import { AnthropicModelClient } from "./anthropic.ts";
import { assertPublicUrl, BlockedAddressError, guardedFetch } from "./outbound.ts";
import { OpenAiClient, OpenAiError, type FetchLike } from "./openai.ts";
import type { ModelClient } from "./types.ts";
import type { TutorClient } from "../tutor/types.ts";

export class ConnectionError extends Error {
	constructor(
		readonly status: 400 | 403 | 404 | 422 | 429,
		message: string,
	) {
		super(message);
	}
}

const MAX_CONNECTIONS = 10;

const COMPUTER_MANAGED = "My computer is set up under Settings, My computer. There is nothing to edit here.";
const isComputer = (r: Pick<ModelConnectionRow, "provider">) => r.provider === COMPUTER_PROVIDER;

/** The fetch the model clients and the web tools use: guarded, unless a test has faked the network edge. */
export function outboundFetch(deps: AppDeps, o: { followRedirects?: boolean } = {}): FetchLike {
	const cfg = deps.outbound ?? {};
	if (cfg.fetch) return cfg.fetch;
	return (url, init) => guardedFetch(url, init, { ...cfg, followRedirects: o.followRedirects ?? false });
}

// ------------------------------------------------------------------ who may

export async function planOf(deps: AppDeps, userId: string): Promise<string | undefined> {
	const [sub] = await deps.db.select({ plan: subscriptions.plan }).from(subscriptions).where(eq(subscriptions.userId, userId)).limit(1);
	return sub?.plan;
}

/** Your own AI is open to everyone in free mode (PRICING off), and a separate plan otherwise. */
export async function ownAiAllowed(deps: AppDeps, userId: string): Promise<boolean> {
	return !deps.env.PRICING || (await planOf(deps, userId)) === "own_key";
}

async function requireOwnAi(deps: AppDeps, userId: string): Promise<void> {
	if (!(await ownAiAllowed(deps, userId))) {
		throw new ConnectionError(403, "Your own AI is a separate plan. Choose it under Billing to add a provider.");
	}
}

async function ownedConnection(deps: AppDeps, userId: string, id: string): Promise<ModelConnectionRow> {
	const [row] = await deps.db.select().from(modelConnections).where(and(eq(modelConnections.id, id), eq(modelConnections.userId, userId))).limit(1);
	if (!row) throw new ConnectionError(404, "No such connection");
	return row;
}

// ------------------------------------------------------------------ views

const viewOf = (r: ModelConnectionRow): ConnectionView => ({
	id: r.id,
	provider: r.provider as ProviderId,
	label: r.label,
	baseUrl: r.baseUrl,
	last4: r.last4,
	models: r.models,
	contextTokens: r.contextTokens,
	reasoning: r.reasoning,
	createdAt: r.createdAt.toISOString(),
});

/** The models a connection offers: what the provider listed or the learner typed, else the preset's suggestions. */
export function modelIdsOf(r: Pick<ModelConnectionRow, "provider" | "models">): string[] {
	const ids = r.models.length ? r.models : (presetOf(r.provider)?.suggested ?? []);
	return [...new Set(ids)];
}

export function entryOf(r: ModelConnectionRow, id: string): ModelEntry {
	const provider = r.provider as StoredProvider;
	const price = provider === "anthropic" || id.startsWith("claude") ? priceOf(id) : undefined;
	return {
		connectionId: r.id,
		provider,
		connectionLabel: r.label,
		id,
		name: id,
		contextWindow: provider === COMPUTER_PROVIDER ? computerContextWindow(id) : (r.contextTokens ?? knownContextWindow(id)),
		input: readsImages(provider, id) ? ["text", "image"] : ["text"],
		price: price ? { input: price.input, output: price.output } : null,
		supportedLevels: supportedLevels(provider, id, r.reasoning),
	};
}

/** My computer's models as the pickers list them: named for the subscription, flagged when no running computer offers them. */
function computerEntries(r: ModelConnectionRow, devices: ConnectDeviceView[]): ModelEntry[] {
	return modelIdsOf(r).map((id) => {
		const split = splitComputerModel(id);
		const offering = devices.filter((d) => d.providers.some((p) => p.id === split?.provider && p.models.some((m) => m.id === split.model)));
		const reported = offering.flatMap((d) => d.providers).find((p) => p.id === split?.provider)?.models.find((m) => m.id === split?.model);
		const subscription = split ? (CONNECT_PROVIDER_LABELS[split.provider as keyof typeof CONNECT_PROVIDER_LABELS] ?? split.provider) : "My computer";
		return { ...entryOf(r, id), name: `${reported?.name ?? split?.model ?? id} on ${subscription}`, offline: !offering.some((d) => d.online) };
	});
}

export async function slotsOf(deps: AppDeps, userId: string): Promise<SlotsView> {
	const [row] = await deps.db.select().from(modelSlots).where(eq(modelSlots.userId, userId)).limit(1);
	const pick = (c: string | null | undefined, m: string | null | undefined) => (c && m ? { connectionId: c, model: m } : null);
	const cache = (v: string | undefined): CacheRetention => ((CACHE_RETENTIONS as readonly string[]).includes(v ?? "") ? (v as CacheRetention) : "default");
	return {
		strong: pick(row?.strongConnectionId, row?.strongModel),
		cheap: pick(row?.cheapConnectionId, row?.cheapModel),
		vision: pick(row?.visionConnectionId, row?.visionModel),
		strongThinking: (row?.strongThinking as ThinkingLevel | null | undefined) ?? null,
		cacheStrong: cache(row?.cacheStrong),
		cacheCheap: cache(row?.cacheCheap),
		cacheVision: cache(row?.cacheVision),
	};
}

export async function connectionsView(deps: AppDeps, userId: string): Promise<ConnectionsView> {
	const enabled = await ownAiAllowed(deps, userId);
	const [rows, slots, [search]] = await Promise.all([
		deps.db.select().from(modelConnections).where(eq(modelConnections.userId, userId)).orderBy(modelConnections.createdAt),
		slotsOf(deps, userId),
		deps.db.select().from(searchKeys).where(eq(searchKeys.userId, userId)).limit(1),
	]);
	const computerRow = rows.find(isComputer);
	const devices = computerRow ? await listDevices(deps.db, userId, nowOf(deps)) : [];
	const computer: ComputerView | null = computerRow ? { connectionId: computerRow.id, paired: devices.length, online: devices.some((d) => d.online) } : null;
	return {
		enabled,
		// My computer has no key to show or test, so it is not among the keyed connections.
		connections: rows.filter((r) => !isComputer(r)).map(viewOf),
		computer,
		slots,
		search: search ? { engine: search.engine as SearchEngine, last4: search.last4 } : null,
		models: rows.flatMap((r) => (isComputer(r) ? computerEntries(r, devices) : modelIdsOf(r).map((id) => entryOf(r, id)))),
	};
}

// ------------------------------------------------------------------ saving

function cleanBase(raw: string): string {
	return raw.replace(/\/+$/, "");
}

async function validBaseUrl(deps: AppDeps, raw: string | undefined): Promise<string> {
	if (!raw) throw new ConnectionError(400, "Write the address of your endpoint, such as https://example.com/v1.");
	let url: URL;
	try {
		url = await assertPublicUrl(raw, deps.outbound ?? {});
	} catch (err) {
		throw new ConnectionError(400, err instanceof Error ? err.message : "That address cannot be used.");
	}
	if (url.search || url.hash) throw new ConnectionError(400, "Leave out anything after a ? or #. Write the plain base address.");
	return cleanBase(url.toString());
}

export async function addConnection(deps: AppDeps, userId: string, body: ConnectionBody): Promise<ConnectionView> {
	await requireOwnAi(deps, userId);
	const preset = presetOf(body.provider);
	if (!preset) throw new ConnectionError(400, "That provider is not supported.");
	if (!(await rateLimit(deps.db, `conn-save:${userId}`, 30, 3600, nowOf(deps)))) throw new ConnectionError(429, "You have saved a lot of keys in a short time. Wait a little and try again.");
	const key = body.apiKey.trim();
	if (preset.id === "anthropic" && !/^sk-ant-[A-Za-z0-9_-]{12,}$/.test(key)) throw new ConnectionError(422, "That does not look like an Anthropic key. It starts with sk-ant-.");
	const baseUrl = preset.id === "custom" ? await validBaseUrl(deps, body.baseUrl) : preset.baseUrl;
	if (preset.id === "custom" && !body.label) throw new ConnectionError(400, "Give the endpoint a name.");
	const existing = (await deps.db.select().from(modelConnections).where(eq(modelConnections.userId, userId))).filter((r) => !isComputer(r));
	if (preset.id !== "custom") {
		const same = existing.find((r) => r.provider === preset.id);
		if (same) return updateConnection(deps, userId, same.id, { apiKey: key });
	}
	if (existing.length >= MAX_CONNECTIONS) throw new ConnectionError(400, `You can save up to ${MAX_CONNECTIONS} connections. Remove one first.`);
	const enc = encryptKey(deps.env, key);
	const now = nowOf(deps);
	const row = {
		id: crypto.randomUUID(),
		userId,
		provider: preset.id,
		label: preset.id === "custom" ? body.label! : preset.label,
		baseUrl,
		...enc,
		last4: key.slice(-4),
		models: preset.id === "custom" ? (body.models ?? []) : [],
		contextTokens: body.contextTokens ?? null,
		reasoning: body.reasoning ?? false,
		createdAt: now,
		updatedAt: now,
	};
	await deps.db.insert(modelConnections).values(row);
	return viewOf(row);
}

export async function updateConnection(deps: AppDeps, userId: string, id: string, body: ConnectionPatchBody): Promise<ConnectionView> {
	await requireOwnAi(deps, userId);
	const row = await ownedConnection(deps, userId, id);
	if (isComputer(row)) throw new ConnectionError(400, COMPUTER_MANAGED);
	const set: Partial<typeof modelConnections.$inferInsert> = { updatedAt: nowOf(deps) };
	if (body.apiKey !== undefined) {
		const key = body.apiKey.trim();
		if (row.provider === "anthropic" && !/^sk-ant-[A-Za-z0-9_-]{12,}$/.test(key)) throw new ConnectionError(422, "That does not look like an Anthropic key. It starts with sk-ant-.");
		Object.assign(set, encryptKey(deps.env, key), { last4: key.slice(-4) });
	}
	if (body.models !== undefined) set.models = body.models;
	if (body.contextTokens !== undefined) set.contextTokens = body.contextTokens;
	if (body.reasoning !== undefined) set.reasoning = body.reasoning;
	if (body.label !== undefined && row.provider === "custom") set.label = body.label;
	const [saved] = await deps.db.update(modelConnections).set(set).where(and(eq(modelConnections.id, id), eq(modelConnections.userId, userId))).returning();
	return viewOf(saved!);
}

export async function deleteConnection(deps: AppDeps, userId: string, id: string): Promise<void> {
	const row = await ownedConnection(deps, userId, id);
	if (isComputer(row)) throw new ConnectionError(400, "To stop using My computer, remove it under Settings, My computer.");
	await deps.db.delete(modelConnections).where(and(eq(modelConnections.id, id), eq(modelConnections.userId, userId)));
}

// ------------------------------------------------------------------ building a client

export function keyOf(deps: AppDeps, row: Pick<ModelConnectionRow, "ciphertext" | "iv" | "tag">): string | null {
	try {
		return decryptKey(deps.env, row);
	} catch (err) {
		console.error("[connections] could not read a saved key:", err instanceof Error ? err.message : err);
		return null;
	}
}

export function clientForConnection(deps: AppDeps, row: ModelConnectionRow, key: string, contextOverride?: number | null): ModelClient {
	if (isComputer(row)) throw new Error("My computer has no key: build it with ConnectModelClient");
	if (row.provider === "anthropic") {
		const make = deps.makeAnthropic ?? ((k: string) => new Anthropic({ apiKey: k }) as unknown as NonNullable<AppDeps["anthropic"]>);
		return new AnthropicModelClient(make(key) as unknown as TutorClient, { defaultEffort: deps.env.TUTOR_EFFORT, contextTokens: row.contextTokens ?? 200_000 });
	}
	return new OpenAiClient({ provider: row.provider as ProviderId, baseUrl: row.baseUrl, apiKey: key, contextTokens: contextOverride ?? row.contextTokens, fetch: outboundFetch(deps) });
}

// ------------------------------------------------------------------ testing

export async function testConnection(deps: AppDeps, userId: string, id: string): Promise<TestConnectionResult> {
	await requireOwnAi(deps, userId);
	const row = await ownedConnection(deps, userId, id);
	if (isComputer(row)) throw new ConnectionError(400, COMPUTER_MANAGED);
	if (!(await rateLimit(deps.db, `conn-test:${userId}`, 10, 3600, nowOf(deps)))) throw new ConnectionError(429, "You have tested a lot in a short time. Wait a little and try again.");
	const key = keyOf(deps, row);
	if (!key) return { ok: false, message: "The saved key could not be read. Save it again.", models: [] };

	if (row.provider === "anthropic") {
		const make = deps.makeAnthropic ?? ((k: string) => new Anthropic({ apiKey: k }) as unknown as NonNullable<AppDeps["anthropic"]>);
		try {
			await make(key).messages.create({ model: deps.env.HELPER_MODEL, max_tokens: 1, messages: [{ role: "user", content: "Hi" }] });
		} catch (err) {
			const status = (err as { status?: number }).status;
			if (status === 401 || status === 403) return { ok: false, message: "Anthropic did not accept the key. Check it and save it again.", models: [] };
			if (status !== 429) return { ok: false, message: "Renfy could not check the key just now. Try again in a little while.", models: [] };
		}
		return { ok: true, message: "The key works.", models: modelIdsOf(row) };
	}

	const client = clientForConnection(deps, row, key) as OpenAiClient;
	try {
		const models = await client.listModels();
		if (models.length > 0) {
			await deps.db.update(modelConnections).set({ models, updatedAt: nowOf(deps) }).where(eq(modelConnections.id, row.id));
		}
		return { ok: true, message: models.length ? `Connected. ${models.length} models found.` : "Connected, but the provider listed no models. Type the model names you want to use.", models };
	} catch (err) {
		if (err instanceof BlockedAddressError) return { ok: false, message: err.message, models: [] };
		const status = err instanceof OpenAiError ? err.status : undefined;
		if (status === 401 || status === 403) return { ok: false, message: "The provider did not accept the key. Check it and save it again.", models: [] };
		// Some endpoints cannot list models. One tiny call on a model the learner named still proves the key.
		const named = modelIdsOf(row)[0];
		if (named) {
			try {
				await client.complete({ model: named, system: "Reply with one word.", messages: [{ role: "user", content: [{ type: "text", text: "Hi" }] }], maxTokens: 5 });
				return { ok: true, message: "Connected. The provider does not list its models, so the names you typed are used.", models: modelIdsOf(row) };
			} catch (e2) {
				if (e2 instanceof OpenAiError && (e2.status === 401 || e2.status === 403)) return { ok: false, message: "The provider did not accept the key. Check it and save it again.", models: [] };
			}
		}
		return { ok: false, message: status === 404 ? "The provider could not list its models. Add a model name by hand, then test again." : "Renfy could not reach the provider. Check the address and try again.", models: [] };
	}
}

// ------------------------------------------------------------------ slots

export async function saveSlots(deps: AppDeps, userId: string, body: SlotsBody): Promise<void> {
	await requireOwnAi(deps, userId);
	const now = nowOf(deps);
	const set: Partial<typeof modelSlots.$inferInsert> = { updatedAt: now };
	const rows = await deps.db.select().from(modelConnections).where(eq(modelConnections.userId, userId));
	const find = (id: string) => {
		const r = rows.find((x) => x.id === id);
		if (!r) throw new ConnectionError(404, "No such connection");
		return r;
	};
	for (const slot of ["strong", "cheap", "vision"] as const) {
		const pick = body[slot];
		if (pick === undefined) continue;
		const cKey = `${slot}ConnectionId` as const;
		const mKey = `${slot}Model` as const;
		if (pick === null) {
			set[cKey] = null;
			set[mKey] = null;
		} else {
			find(pick.connectionId);
			set[cKey] = pick.connectionId;
			set[mKey] = pick.model;
		}
	}
	for (const [field, col] of [["cacheStrong", "cacheStrong"], ["cacheCheap", "cacheCheap"], ["cacheVision", "cacheVision"]] as const) {
		if (body[field] !== undefined) set[col] = body[field];
	}
	if (body.strongThinking !== undefined) set.strongThinking = body.strongThinking;

	// A thinking level the Strong model lacks lands on the nearest one it has.
	const [current] = await deps.db.select().from(modelSlots).where(eq(modelSlots.userId, userId)).limit(1);
	const strongConn = (set.strongConnectionId ?? (body.strong === undefined ? current?.strongConnectionId : null)) ?? null;
	const strongModel = (set.strongModel ?? (body.strong === undefined ? current?.strongModel : null)) ?? null;
	const level = (set.strongThinking !== undefined ? set.strongThinking : current?.strongThinking) as ThinkingLevel | null | undefined;
	if (level && strongConn && strongModel) {
		const r = rows.find((x) => x.id === strongConn);
		if (r) set.strongThinking = clampLevel(level, supportedLevels(r.provider as StoredProvider, strongModel, r.reasoning));
	}
	await deps.db.insert(modelSlots).values({ userId, ...set }).onConflictDoUpdate({ target: modelSlots.userId, set });
}

// ------------------------------------------------------------------ web search key

export async function saveSearchKey(deps: AppDeps, userId: string, body: SearchKeyBody): Promise<void> {
	await requireOwnAi(deps, userId);
	const key = body.apiKey.trim();
	const row = { engine: body.engine, ...encryptKey(deps.env, key), last4: key.slice(-4), createdAt: nowOf(deps) };
	await deps.db.insert(searchKeys).values({ userId, ...row }).onConflictDoUpdate({ target: searchKeys.userId, set: row });
}

export async function deleteSearchKey(deps: AppDeps, userId: string): Promise<void> {
	await deps.db.delete(searchKeys).where(eq(searchKeys.userId, userId));
}

export async function searchKeyFor(deps: AppDeps, userId: string): Promise<{ engine: SearchEngine; key: string } | null> {
	const [row] = await deps.db.select().from(searchKeys).where(eq(searchKeys.userId, userId)).limit(1);
	if (!row) return null;
	const key = keyOf(deps, row);
	return key ? { engine: row.engine as SearchEngine, key } : null;
}

// ------------------------------------------------------------------ one chat's own model

export async function chatModelView(deps: AppDeps, userId: string, chatId: string): Promise<ChatModelView> {
	const [chat] = await deps.db.select({ id: chats.id }).from(chats).where(and(eq(chats.id, chatId), eq(chats.userId, userId))).limit(1);
	if (!chat) throw new ConnectionError(404, "No such chat");
	const own = await ownAiAllowed(deps, userId);
	const none: ChatModelView = { connectionId: null, model: null, thinking: null, own, pinned: false, supportedLevels: [], contextTokens: null };
	if (!own) return none;
	const [rows, slots, [pin]] = await Promise.all([
		deps.db.select().from(modelConnections).where(eq(modelConnections.userId, userId)),
		slotsOf(deps, userId),
		deps.db.select().from(chatModels).where(and(eq(chatModels.chatId, chatId), eq(chatModels.userId, userId))).limit(1),
	]);
	const pick = pin ? { connectionId: pin.connectionId, model: pin.model } : slots.strong;
	const conn = rows.find((r) => r.id === pick?.connectionId) ?? rows.find((r) => !isComputer(r)) ?? rows[0];
	if (!conn) return none;
	const model = rows.some((r) => r.id === pick?.connectionId) ? pick!.model : (modelIdsOf(conn)[0] ?? null);
	if (!model) return { ...none, connectionId: conn.id };
	const levels = supportedLevels(conn.provider as StoredProvider, model, conn.reasoning);
	const stored = (pin ? pin.thinking : slots.strongThinking) as ThinkingLevel | null;
	return {
		connectionId: conn.id,
		model,
		thinking: stored ? clampLevel(stored, levels) : null,
		own: true,
		pinned: !!pin && rows.some((r) => r.id === pin.connectionId),
		supportedLevels: levels,
		contextTokens: entryOf(conn, model).contextWindow,
	};
}

export async function saveChatModel(deps: AppDeps, userId: string, chatId: string, body: ChatModelBody): Promise<ChatModelView> {
	await requireOwnAi(deps, userId);
	const [chat] = await deps.db.select({ id: chats.id }).from(chats).where(and(eq(chats.id, chatId), eq(chats.userId, userId))).limit(1);
	if (!chat) throw new ConnectionError(404, "No such chat");
	const conn = await ownedConnection(deps, userId, body.connectionId);
	const levels = supportedLevels(conn.provider as StoredProvider, body.model, conn.reasoning);
	// A fresh pick keeps the level it was given when the model has it, else takes the nearest one, else the default.
	const thinking = body.thinking ? clampLevel(body.thinking, levels) : defaultLevel(levels);
	const row = { connectionId: conn.id, model: body.model, thinking, updatedAt: nowOf(deps) };
	await deps.db.insert(chatModels).values({ chatId, userId, ...row }).onConflictDoUpdate({ target: chatModels.chatId, set: row });
	return chatModelView(deps, userId, chatId);
}
