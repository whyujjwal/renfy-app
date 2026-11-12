/**
 * Reading and writing one learner's knowledge graph. Every function takes the learner's id and
 * only ever touches that learner's rows, so another learner's node, source or chat is simply not
 * found. The pure rules (merging, deleting, deriving) live in @renfy/core/graph.
 */
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import type { GraphDeleteResult, GraphPage, GraphSourceView } from "@renfy/core/contract";
import { graphSnapshot, type DeletionResult, type GraphChain, type GraphNode, type GraphState, type MergeResult, type SessionInfo } from "@renfy/core/graph";
import { sanitizeGraphSettings, type GraphSettings } from "@renfy/core/graph-extract";
import { sanitizePositions, sanitizeRenderSettings, type RenderSettings } from "@renfy/core/graph-layout";
import { chats, graphChains, graphCheckpoints, graphCoverage, graphNodes, graphPositions, graphSettings, graphSources, jobs, type Db } from "@renfy/db";

type Writer = Pick<Db, "insert" | "delete" | "update" | "select">;

// ------------------------------------------------------------------ the graph itself

export async function loadGraph(db: Db, userId: string): Promise<GraphState> {
	const [nodes, chains] = await Promise.all([
		db.select().from(graphNodes).where(eq(graphNodes.userId, userId)).orderBy(graphNodes.createdAt, graphNodes.id),
		db.select().from(graphChains).where(eq(graphChains.userId, userId)).orderBy(graphChains.createdAt, graphChains.id),
	]);
	return {
		nodes: nodes.map((r): GraphNode => ({ id: r.id, name: r.name, statement: r.statement, aliases: r.aliases, provenance: r.provenance, createdAt: r.createdAt.toISOString() })),
		chains: chains.map((r): GraphChain => ({ id: r.id, premises: r.premises, conclusion: r.conclusion, provenance: r.provenance, createdAt: r.createdAt.toISOString() })),
	};
}

async function writeNodes(tx: Writer, userId: string, nodes: readonly GraphNode[]): Promise<void> {
	for (const n of nodes) {
		await tx
			.insert(graphNodes)
			.values({ id: n.id, userId, name: n.name, statement: n.statement, aliases: n.aliases, provenance: n.provenance, createdAt: new Date(n.createdAt) })
			.onConflictDoUpdate({ target: graphNodes.id, set: { aliases: n.aliases, provenance: n.provenance }, setWhere: eq(graphNodes.userId, userId) });
	}
}

async function writeChains(tx: Writer, userId: string, chains: readonly GraphChain[]): Promise<void> {
	for (const c of chains) {
		await tx
			.insert(graphChains)
			.values({ id: c.id, userId, premises: c.premises, conclusion: c.conclusion, provenance: c.provenance, createdAt: new Date(c.createdAt) })
			.onConflictDoUpdate({ target: graphChains.id, set: { provenance: c.provenance }, setWhere: eq(graphChains.userId, userId) });
	}
}

async function removeRows(tx: Writer, userId: string, nodeIds: readonly string[], chainIds: readonly string[]): Promise<void> {
	if (chainIds.length > 0) await tx.delete(graphChains).where(and(eq(graphChains.userId, userId), inArray(graphChains.id, [...chainIds])));
	if (nodeIds.length > 0) await tx.delete(graphNodes).where(and(eq(graphNodes.userId, userId), inArray(graphNodes.id, [...nodeIds])));
}

/** Save the result of a merge: new and changed nodes and chains, and chains simplification removed. */
export async function saveMerge(db: Db, userId: string, r: Pick<MergeResult, "upsertNodes" | "upsertChains" | "deletedChainIds">): Promise<void> {
	await db.transaction(async (tx) => {
		await writeNodes(tx, userId, r.upsertNodes);
		await writeChains(tx, userId, r.upsertChains);
		await removeRows(tx, userId, [], r.deletedChainIds);
	});
}

/** Save a deletion, and forget the positions of what is gone. */
export async function saveDeletion(db: Db, userId: string, r: DeletionResult): Promise<GraphDeleteResult> {
	await db.transaction(async (tx) => {
		await removeRows(tx, userId, r.deletedNodeIds, r.deletedChainIds);
		await writeNodes(tx, userId, r.upsertNodes);
		await writeChains(tx, userId, r.upsertChains);
		const [row] = await tx.select().from(graphPositions).where(eq(graphPositions.userId, userId)).limit(1);
		if (row) {
			const gone = new Set([...r.deletedNodeIds, ...r.deletedChainIds]);
			const kept = Object.fromEntries(Object.entries(row.positions).filter(([id]) => !gone.has(id)));
			if (Object.keys(kept).length !== Object.keys(row.positions).length) {
				await tx.update(graphPositions).set({ positions: kept, updatedAt: new Date() }).where(eq(graphPositions.userId, userId));
			}
		}
	});
	return r.stats;
}

// ------------------------------------------------------------------ settings and positions

export async function getSettings(db: Db, userId: string): Promise<{ settings: GraphSettings; render: RenderSettings }> {
	const [row] = await db.select().from(graphSettings).where(eq(graphSettings.userId, userId)).limit(1);
	return { settings: sanitizeGraphSettings(row), render: sanitizeRenderSettings(row?.render) };
}

export async function saveSettings(db: Db, userId: string, patch: Partial<GraphSettings>, now: Date): Promise<GraphSettings> {
	const { settings } = await getSettings(db, userId);
	const next = sanitizeGraphSettings({ ...settings, ...patch });
	await db
		.insert(graphSettings)
		.values({ userId, enabled: next.enabled, graphTools: next.graphTools, extractionTokens: next.extractionTokens, updatedAt: now })
		.onConflictDoUpdate({ target: graphSettings.userId, set: { enabled: next.enabled, graphTools: next.graphTools, extractionTokens: next.extractionTokens, updatedAt: now } });
	return next;
}

export async function saveRender(db: Db, userId: string, patch: Partial<RenderSettings>, now: Date): Promise<RenderSettings> {
	const { render } = await getSettings(db, userId);
	const next = sanitizeRenderSettings({ ...render, ...patch });
	await db
		.insert(graphSettings)
		.values({ userId, render: next as unknown as Record<string, unknown>, updatedAt: now })
		.onConflictDoUpdate({ target: graphSettings.userId, set: { render: next as unknown as Record<string, unknown>, updatedAt: now } });
	return next;
}

export async function loadPositions(db: Db, userId: string): Promise<Record<string, { x: number; y: number }>> {
	const [row] = await db.select().from(graphPositions).where(eq(graphPositions.userId, userId)).limit(1);
	return row?.positions ?? {};
}

/** Replace the saved positions. Only ids that exist in this learner's graph (nodes or junctions) are kept. */
export async function savePositions(db: Db, userId: string, raw: unknown, state: GraphState, now: Date): Promise<void> {
	const known = new Set([...state.nodes.map((n) => n.id), ...state.chains.map((c) => c.id)]);
	const positions = sanitizePositions(raw, known);
	await db
		.insert(graphPositions)
		.values({ userId, positions, updatedAt: now })
		.onConflictDoUpdate({ target: graphPositions.userId, set: { positions, updatedAt: now } });
}

// ------------------------------------------------------------------ sources and sessions

export async function listSources(db: Db, userId: string): Promise<Array<typeof graphSources.$inferSelect>> {
	return db.select().from(graphSources).where(eq(graphSources.userId, userId)).orderBy(desc(graphSources.importedAt));
}

export async function getSource(db: Db, userId: string, id: string): Promise<typeof graphSources.$inferSelect | null> {
	const [row] = await db.select().from(graphSources).where(and(eq(graphSources.id, id), eq(graphSources.userId, userId))).limit(1);
	return row ?? null;
}

/** The chats among `ids` that still exist and belong to this learner. */
export async function chatInfos(db: Db, userId: string, ids: readonly string[]): Promise<Map<string, SessionInfo>> {
	const out = new Map<string, SessionInfo>();
	if (ids.length === 0) return out;
	const rows = await db
		.select({ id: chats.id, title: chats.title, createdAt: chats.createdAt, updatedAt: chats.updatedAt })
		.from(chats)
		.where(and(eq(chats.userId, userId), inArray(chats.id, [...ids])));
	for (const r of rows) out.set(r.id, { name: r.title, createdAt: r.createdAt.toISOString(), updatedAt: r.updatedAt.toISOString() });
	return out;
}

export async function sourceInfos(db: Db, userId: string): Promise<Map<string, SessionInfo>> {
	const out = new Map<string, SessionInfo>();
	for (const s of await listSources(db, userId)) out.set(s.id, { name: s.title, createdAt: s.importedAt.toISOString(), updatedAt: s.importedAt.toISOString() });
	return out;
}

/** The ids a graph's ideas were taught in. */
export function provenanceIds(state: GraphState): string[] {
	return [...new Set(state.nodes.flatMap((n) => n.provenance.map((p) => p.chatId)))];
}

// ------------------------------------------------------------------ extraction bookkeeping

export async function coveredFingerprints(db: Db, userId: string, sourceId: string): Promise<Array<{ fp: string }>> {
	const rows = await db
		.select({ fp: graphCoverage.fingerprint })
		.from(graphCoverage)
		.where(and(eq(graphCoverage.userId, userId), eq(graphCoverage.sourceId, sourceId)));
	return rows;
}

export async function addCoverage(db: Db, userId: string, sourceId: string, slots: ReadonlyArray<{ fp: string; tokens: number }>, now: Date): Promise<void> {
	if (slots.length === 0) return;
	await db
		.insert(graphCoverage)
		.values(slots.map((s) => ({ userId, sourceId, fingerprint: s.fp, tokens: s.tokens, foldedAt: now })))
		.onConflictDoUpdate({ target: [graphCoverage.userId, graphCoverage.sourceId, graphCoverage.fingerprint], set: { foldedAt: now } });
}

export async function setCheckpoint(db: Db, userId: string, sourceId: string, now: Date): Promise<void> {
	await db
		.insert(graphCheckpoints)
		.values({ userId, sourceId, foldedAt: now })
		.onConflictDoUpdate({ target: [graphCheckpoints.userId, graphCheckpoints.sourceId], set: { foldedAt: now } });
}

/** Forget what was read from a source, so it can be read again. */
export async function clearBookkeeping(db: Db, userId: string, sourceId: string): Promise<void> {
	await db.delete(graphCoverage).where(and(eq(graphCoverage.userId, userId), eq(graphCoverage.sourceId, sourceId)));
	await db.delete(graphCheckpoints).where(and(eq(graphCheckpoints.userId, userId), eq(graphCheckpoints.sourceId, sourceId)));
}

// ------------------------------------------------------------------ the page

/** The waiting and running extraction jobs of one learner. */
export async function workOf(db: Db, userId: string, now: Date): Promise<{ pending: number; waiting: boolean }> {
	const rows = await db
		.select({ status: jobs.status, runAt: jobs.runAt, error: jobs.error })
		.from(jobs)
		.where(and(eq(jobs.kind, "graph"), sql`${jobs.payload}->>'userId' = ${userId}`, inArray(jobs.status, ["queued", "running"])));
	return { pending: rows.length, waiting: rows.some((r) => r.status === "queued" && r.runAt.getTime() > now.getTime()) };
}

export async function graphPage(db: Db, userId: string, now: Date): Promise<GraphPage> {
	const [state, { settings, render }, positions, sources] = await Promise.all([loadGraph(db, userId), getSettings(db, userId), loadPositions(db, userId), listSources(db, userId)]);
	const chatLabels = await chatInfos(db, userId, provenanceIds(state));
	const sessions = Object.fromEntries([...chatLabels].map(([id, info]) => [id, info.name]));
	const fileSources = Object.fromEntries(sources.map((s) => [s.id, s.title]));
	const ideas = new Map<string, number>();
	for (const n of state.nodes) for (const id of new Set(n.provenance.map((p) => p.chatId))) ideas.set(id, (ideas.get(id) ?? 0) + 1);
	const sourceViews: GraphSourceView[] = sources.map((s) => ({
		id: s.id,
		title: s.title,
		kind: s.kind === "file" ? "file" : "paste",
		importedAt: s.importedAt.toISOString(),
		ideas: ideas.get(s.id) ?? 0,
	}));
	return { graph: graphSnapshot(state, { sessions, fileSources }, positions), settings, render, sources: sourceViews, work: await workOf(db, userId, now) };
}
