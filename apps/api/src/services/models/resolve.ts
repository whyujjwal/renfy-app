/**
 * Which model answers for a learner. A learner on "Your own AI" with saved connections gets their own
 * Strong and Cheap models (or the one their chat was pinned to). Anyone else stays on Renfy's Claude key.
 */
import { and, eq } from "drizzle-orm";
import { COMPUTER_PROVIDER, clampLevel, supportedLevels, type CacheRetention, type StoredProvider, type ThinkingLevel } from "@renfy/core/connections";
import { chatModels, modelConnections, type ModelConnectionRow } from "@renfy/db";
import type { AppDeps } from "../../lib/deps.ts";
import { clientForConnection, keyOf, modelIdsOf, ownAiAllowed, searchKeyFor, slotsOf } from "./connections.ts";
import { ConnectModelClient } from "./connect-client.ts";
import type { SearchAccess } from "./web-tools.ts";
import type { ModelClient } from "./types.ts";

export interface Resolved {
	client: ModelClient;
	model: string;
	connectionId: string;
	provider: StoredProvider;
}

export interface OwnModels {
	strong: Resolved;
	cheap: Resolved;
	vision: { connectionId: string; model: string } | null;
	thinking: ThinkingLevel | null;
	cache: { strong: CacheRetention; cheap: CacheRetention };
	search: SearchAccess | null;
}

function build(deps: AppDeps, rows: ModelConnectionRow[], connectionId: string | null | undefined, model: string | null | undefined, contextFor?: (m: string) => number | null, chatId?: string): Resolved | null {
	const row = rows.find((r) => r.id === connectionId);
	if (!row || !model) return null;
	// My computer has no key: its client asks the learner's own computer, through Renfy Connect.
	if (row.provider === COMPUTER_PROVIDER) return { client: new ConnectModelClient({ deps, userId: row.userId, model, chatId: chatId ?? null }), model, connectionId: row.id, provider: COMPUTER_PROVIDER };
	const key = keyOf(deps, row);
	if (!key) return null;
	return { client: clientForConnection(deps, row, key, contextFor?.(model)), model, connectionId: row.id, provider: row.provider as StoredProvider };
}

/** Null when the learner may not use their own AI (a Renfy plan with pricing on), or has no usable connection. */
export async function resolveOwnModels(deps: AppDeps, userId: string, chatId?: string): Promise<OwnModels | null> {
	if (!(await ownAiAllowed(deps, userId))) return null;
	const rows = await deps.db.select().from(modelConnections).where(eq(modelConnections.userId, userId)).orderBy(modelConnections.createdAt);
	if (rows.length === 0) return null;
	const [slots, pin, search] = await Promise.all([
		slotsOf(deps, userId),
		chatId ? deps.db.select().from(chatModels).where(and(eq(chatModels.chatId, chatId), eq(chatModels.userId, userId))).limit(1).then((r) => r[0]) : Promise.resolve(undefined),
		searchKeyFor(deps, userId),
	]);
	const contextOf = (connectionId: string) => (m: string) => {
		const row = rows.find((r) => r.id === connectionId)!;
		return row.contextTokens ?? (supportedModelWindow(row, m));
	};
	// With nothing chosen, a keyed connection is the fallback: My computer only runs while its program does.
	const usable = (r: ModelConnectionRow) => modelIdsOf(r).length > 0 && (r.provider === COMPUTER_PROVIDER || keyOf(deps, r));
	const first = rows.find((r) => r.provider !== COMPUTER_PROVIDER && usable(r)) ?? rows.find(usable) ?? null;
	const fallback = first ? { connectionId: first.id, model: modelIdsOf(first)[0]! } : null;

	const pinned = pin && rows.some((r) => r.id === pin.connectionId) ? build(deps, rows, pin.connectionId, pin.model, contextOf(pin.connectionId), chatId) : null;
	const strong = pinned ?? build(deps, rows, slots.strong?.connectionId, slots.strong?.model, slots.strong ? contextOf(slots.strong.connectionId) : undefined, chatId) ?? (fallback ? build(deps, rows, fallback.connectionId, fallback.model, contextOf(fallback.connectionId), chatId) : null);
	if (!strong) return null;
	const cheapPick = build(deps, rows, slots.cheap?.connectionId, slots.cheap?.model, slots.cheap ? contextOf(slots.cheap.connectionId) : undefined, chatId);
	// With no Cheap pick, a Claude connection helps with Renfy's helper model and anything else helps with its own Strong model.
	const cheap = cheapPick ?? (strong.provider === "anthropic" ? { ...strong, model: deps.env.HELPER_MODEL } : strong);

	const row = rows.find((r) => r.id === strong.connectionId)!;
	const levels = supportedLevels(strong.provider, strong.model, row.reasoning);
	const stored = (pin ? pin.thinking : slots.strongThinking) as ThinkingLevel | null | undefined;
	return {
		strong,
		cheap,
		vision: slots.vision,
		thinking: stored ? clampLevel(stored, levels) : null,
		cache: { strong: slots.cacheStrong, cheap: slots.cacheCheap },
		search,
	};
}

import { knownContextWindow } from "@renfy/core/connections";
function supportedModelWindow(_row: ModelConnectionRow, model: string): number | null {
	return knownContextWindow(model) ?? 32_000;
}
