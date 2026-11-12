/**
 * The knowledge graph, as pure logic. Ported from LearnHarness (AGPL-3.0, src/core/graph.ts,
 * graph-deletion.ts, session-clusters.ts, chains.ts) and reshaped for a database: the old app
 * kept append-only JSONL lines and merged them on every read; Renfy keeps one merged row per
 * idea and per chain, so the merge happens when something is written.
 *
 * The model:
 * - A node is one true idea: a short name, a precise statement, the other ways it was put, and
 *   where it came up (the session, and the message in it).
 * - A chain is an argument: premises that together lead to a conclusion.
 * - Edges are never stored. They are worked out from the chains each time (`deriveView`).
 * - A node's cluster is the session that first taught it. Nothing is guessed from meaning.
 *
 * Everything here is a function of plain data: no database, no clock, no randomness except the
 * ids, which the caller may supply.
 */

// ------------------------------------------------------------------ types

/** Where an idea or an argument came up. `messageId` is "" when only the session is known (imports, chains). */
export interface ProvenancePoint {
	/** A chat id, or a notes source id ("src_..."). */
	chatId: string;
	messageId: string;
}

export interface GraphNode {
	/** "n_" and 12 hex characters. */
	id: string;
	/** A very short label, like a glossary headword. Not unique. */
	name: string;
	/** One true, self-contained statement, at full precision. The identity of the node. */
	statement: string;
	/** Other ways the same idea was put. */
	aliases: string[];
	createdAt: string;
	provenance: ProvenancePoint[];
}

export interface GraphChain {
	/** "arg_" and 12 hex characters. Also the id of the junction drawn for a many-premise chain. */
	id: string;
	/** At least one. Together they lead to the conclusion. */
	premises: string[];
	conclusion: string;
	provenance: ProvenancePoint[];
	createdAt: string;
}

export interface GraphEdge {
	from: string;
	to: string;
}

export interface GraphState {
	nodes: GraphNode[];
	chains: GraphChain[];
}

export interface Position {
	x: number;
	y: number;
}

/** One idea the extractor found. `id` is local to one extraction ("p1", "p2"). */
export interface ExtractedProposition {
	id: string;
	name: string;
	statement: string;
	aliases: string[];
	/** The message the idea came from (sessions only). */
	messageId?: string;
}

export interface ExtractedChain {
	/** Local ids, or ids of nodes already in the graph. */
	premises: string[];
	conclusion: string;
}

export interface SessionFindings {
	propositions: ExtractedProposition[];
	chains: ExtractedChain[];
}

/** The auditor's verdict: this new idea is that existing node. */
export interface IdentityLink {
	id: string;
	linkTo: string;
}

export interface AuditVerdicts {
	links: IdentityLink[];
}

export interface Cluster {
	id: string;
	/** The session's title, or null when its record is gone. */
	label: string | null;
	/** Node ids, plus the ids of junctions for many-premise chains, sorted. */
	members: string[];
}

export interface GraphSnapshot {
	/** Ideas plus junction points for many-premise chains. */
	nodes: GraphNode[];
	/** The ideas alone. */
	propositions: GraphNode[];
	edges: GraphEdge[];
	/** Premise to conclusion, over ideas only. */
	logicalEdges: GraphEdge[];
	impLinks: Array<{ id: string; premises: string[]; conclusion: string }>;
	chains: GraphChain[];
	/** Session id to title, for sessions that still exist. */
	sessions: Record<string, string>;
	/** Notes source id to its title. */
	fileSources: Record<string, string>;
	/** Node id to the sessions and sources that touched it. */
	nodeSessions: Record<string, string[]>;
	clusters: Cluster[];
	positions?: Record<string, Position>;
}

export interface MergeStats {
	nodes: number;
	chains: number;
	droppedChains: number;
}

export interface MergeResult {
	state: GraphState;
	stats: MergeStats;
	/** Nodes created or changed, to write. */
	upsertNodes: GraphNode[];
	/** Chains created or changed, to write. */
	upsertChains: GraphChain[];
	/** Chains removed by simplification. */
	deletedChainIds: string[];
}

/** A region needs at least this many ideas to get an outline and a label. */
export const MIN_CLUSTER_SIZE = 3;

// ------------------------------------------------------------------ ids and keys

const hex12 = () => crypto.randomUUID().replace(/-/g, "").slice(0, 12);
export const newNodeId = () => `n_${hex12()}`;
export const newChainId = () => `arg_${hex12()}`;
export const newSourceId = () => `src_${hex12()}`;

/** A chain's identity: its premises, sorted, and its conclusion. */
export function chainKey(premises: readonly string[], conclusion: string): string {
	return `${[...premises].sort().join("+")}>${conclusion}`;
}

const samePoint = (a: ProvenancePoint, b: ProvenancePoint) => a.chatId === b.chatId && a.messageId === b.messageId;

function unionPoints(into: ProvenancePoint[], more: readonly ProvenancePoint[]): boolean {
	let changed = false;
	for (const p of more) {
		if (!into.some((q) => samePoint(q, p))) {
			into.push(p);
			changed = true;
		}
	}
	return changed;
}

const cloneNode = (n: GraphNode): GraphNode => ({ ...n, aliases: [...n.aliases], provenance: n.provenance.map((p) => ({ ...p })) });
const cloneChain = (c: GraphChain): GraphChain => ({ ...c, premises: [...c.premises], provenance: c.provenance.map((p) => ({ ...p })) });

// ------------------------------------------------------------------ the merge

export interface MergeOptions {
	now: string;
	newNodeId?: () => string;
	newChainId?: () => string;
}

/**
 * Fold one extraction into the graph. Deterministic. The model decided what the ideas are, which
 * argument holds them together and whether an idea is one the graph already has (`verdicts`);
 * everything that could be miscopied (ids, dates, where it came from) is made here.
 *
 * - An idea linked to an existing node adds its wording to that node's aliases and its source to
 *   the node's provenance. The node keeps its name and statement.
 * - A link to a node that does not exist is ignored and the idea becomes a new node.
 * - A chain may name local ids or existing node ids. One that names anything else is dropped. A
 *   premise equal to the conclusion is dropped; a chain left with no premises is dropped.
 * - A chain this source already asserted is not added twice. One another source asserted gains
 *   this source in its provenance.
 * - After adding, redundant chains are removed (`simplifyChains`).
 */
export function mergeFindings(state: GraphState, sourceId: string, findings: SessionFindings, verdicts: AuditVerdicts, opts: MergeOptions): MergeResult {
	const mkNode = opts.newNodeId ?? newNodeId;
	const mkChain = opts.newChainId ?? newChainId;
	const nodes = new Map(state.nodes.map((n) => [n.id, cloneNode(n)]));
	const chains = new Map(state.chains.map((c) => [c.id, cloneChain(c)]));
	const changedNodes = new Set<string>();
	const changedChains = new Set<string>();
	const stats: MergeStats = { nodes: 0, chains: 0, droppedChains: 0 };

	const linkOf = new Map(verdicts.links.map((l) => [l.id, l.linkTo]));
	const mapping = new Map<string, string>();
	for (const p of findings.propositions) {
		if (mapping.has(p.id)) continue;
		const point: ProvenancePoint = { chatId: sourceId, messageId: p.messageId ?? "" };
		const target = linkOf.get(p.id);
		const existing = target !== undefined ? nodes.get(target) : undefined;
		if (existing) {
			for (const phrase of [p.statement, ...p.aliases]) {
				const t = phrase.trim();
				if (t && t !== existing.statement && !existing.aliases.includes(t)) existing.aliases.push(t);
			}
			unionPoints(existing.provenance, [point]);
			changedNodes.add(existing.id);
			mapping.set(p.id, existing.id);
		} else {
			const node: GraphNode = {
				id: mkNode(),
				name: p.name.trim(),
				statement: p.statement.trim(),
				aliases: [...new Set(p.aliases.map((a) => a.trim()).filter((a) => a && a !== p.statement.trim()))],
				createdAt: opts.now,
				provenance: [point],
			};
			nodes.set(node.id, node);
			changedNodes.add(node.id);
			mapping.set(p.id, node.id);
			stats.nodes++;
		}
	}

	const idOfKey = new Map<string, string>();
	for (const c of chains.values()) idOfKey.set(chainKey(c.premises, c.conclusion), c.id);
	const resolve = (endpoint: string): string | undefined => mapping.get(endpoint) ?? (nodes.has(endpoint) ? endpoint : undefined);
	for (const chain of findings.chains) {
		const conclusion = resolve(chain.conclusion);
		if (conclusion === undefined) continue;
		const resolved = chain.premises.map(resolve);
		if (resolved.some((p) => p === undefined)) continue;
		const premises = [...new Set(resolved as string[])].filter((p) => p !== conclusion);
		if (premises.length === 0) continue;
		const key = chainKey(premises, conclusion);
		const existingId = idOfKey.get(key);
		const point: ProvenancePoint = { chatId: sourceId, messageId: "" };
		if (existingId) {
			const existing = chains.get(existingId)!;
			if (unionPoints(existing.provenance, [point])) changedChains.add(existing.id);
			continue;
		}
		const made: GraphChain = { id: mkChain(), premises, conclusion, provenance: [point], createdAt: opts.now };
		chains.set(made.id, made);
		idOfKey.set(key, made.id);
		changedChains.add(made.id);
		stats.chains++;
	}

	const kept = simplifyChains([...chains.values()]);
	const keptIds = new Set(kept.map((c) => c.id));
	const deletedChainIds = [...chains.keys()].filter((id) => !keptIds.has(id));
	for (const id of deletedChainIds) {
		chains.delete(id);
		changedChains.delete(id);
	}
	// A chain created in this run and then dropped does not count as new.
	stats.chains = [...changedChains].filter((id) => !state.chains.some((c) => c.id === id)).length;
	stats.droppedChains = deletedChainIds.filter((id) => state.chains.some((c) => c.id === id)).length;

	return {
		state: { nodes: [...nodes.values()], chains: [...chains.values()] },
		stats,
		upsertNodes: [...changedNodes].map((id) => nodes.get(id)!),
		upsertChains: [...changedChains].map((id) => chains.get(id)!),
		deletedChainIds: deletedChainIds.filter((id) => state.chains.some((c) => c.id === id)),
	};
}

/**
 * Remove chains that add nothing. Two rules, applied per conclusion, leanest and oldest first:
 * - fewest premises: a chain whose premises include all of a kept chain's premises is redundant;
 * - ancestry: a chain whose every premise is a premise of a kept chain, or can be reached from
 *   one through other chains, is redundant.
 * So [A, B] gives X, and [X, C] gives Y, makes [A, B, C] giving Y redundant.
 */
export function simplifyChains(chains: readonly GraphChain[]): GraphChain[] {
	if (chains.length < 2) return [...chains];
	const premisesOf = new Map<string, string[][]>();
	for (const c of chains) {
		const list = premisesOf.get(c.conclusion);
		if (list) list.push(c.premises);
		else premisesOf.set(c.conclusion, [c.premises]);
	}
	const memo = new Map<string, Set<string>>();
	const ancestry = (id: string, visiting: Set<string>): Set<string> => {
		const hit = memo.get(id);
		if (hit) return hit;
		const out = new Set<string>();
		if (visiting.has(id)) return out;
		visiting.add(id);
		for (const premises of premisesOf.get(id) ?? []) {
			for (const p of premises) {
				out.add(p);
				for (const a of ancestry(p, visiting)) out.add(a);
			}
		}
		visiting.delete(id);
		memo.set(id, out);
		return out;
	};

	const byConclusion = new Map<string, GraphChain[]>();
	for (const c of chains) {
		const list = byConclusion.get(c.conclusion);
		if (list) list.push(c);
		else byConclusion.set(c.conclusion, [c]);
	}
	const dropped = new Set<string>();
	for (const group of byConclusion.values()) {
		const sorted = [...group].sort(
			(a, b) =>
				a.premises.length - b.premises.length ||
				a.createdAt.localeCompare(b.createdAt) ||
				chainKey(a.premises, a.conclusion).localeCompare(chainKey(b.premises, b.conclusion)),
		);
		const kept: GraphChain[] = [];
		for (const candidate of sorted) {
			const own = new Set(candidate.premises);
			const redundant = kept.some((k) => {
				if (k.premises.every((p) => own.has(p))) return true;
				const covered = new Set(k.premises);
				for (const p of k.premises) for (const a of ancestry(p, new Set())) covered.add(a);
				return candidate.premises.every((p) => covered.has(p));
			});
			if (redundant) dropped.add(candidate.id);
			else kept.push(candidate);
		}
	}
	return dropped.size === 0 ? [...chains] : chains.filter((c) => !dropped.has(c.id));
}

// ------------------------------------------------------------------ reading

/** A chain as one line of names: "Premise one, Premise two -> Conclusion". */
export function formatChainLine(chain: Pick<GraphChain, "premises" | "conclusion">, names: Readonly<Record<string, { name: string }>>): string {
	const nameOf = (id: string) => names[id]?.name ?? id;
	const premises = [...chain.premises].sort().map(nameOf).join(", ");
	return `${premises} → ${nameOf(chain.conclusion)}`;
}

export const namesOf = (nodes: readonly Pick<GraphNode, "id" | "name">[]): Record<string, { name: string }> =>
	Object.fromEntries(nodes.map((n) => [n.id, { name: n.name }]));

/**
 * What the canvas draws. A chain with one premise is a plain arrow. A chain with several gets a
 * junction (a node with the chain's id): each premise points at it, and it points at the
 * conclusion. A chain with a missing member is skipped, not drawn.
 */
export function deriveView(state: GraphState): {
	nodes: GraphNode[];
	edges: GraphEdge[];
	logicalEdges: GraphEdge[];
	impLinks: Array<{ id: string; premises: string[]; conclusion: string }>;
} {
	const names = namesOf(state.nodes);
	const live = new Set(state.nodes.map((n) => n.id));
	const junctions: GraphNode[] = [];
	const edges: GraphEdge[] = [];
	const impLinks: Array<{ id: string; premises: string[]; conclusion: string }> = [];
	const logicalEdges: GraphEdge[] = [];
	const seen = new Set<string>();
	for (const chain of state.chains) {
		if (!live.has(chain.conclusion) || !chain.premises.every((p) => live.has(p))) continue;
		for (const p of chain.premises) {
			const key = `${p}\u0000${chain.conclusion}`;
			if (seen.has(key)) continue;
			seen.add(key);
			logicalEdges.push({ from: p, to: chain.conclusion });
		}
		if (chain.premises.length === 1) {
			edges.push({ from: chain.premises[0]!, to: chain.conclusion });
			continue;
		}
		junctions.push({ id: chain.id, name: "⟹", statement: formatChainLine(chain, names), aliases: [], createdAt: chain.createdAt, provenance: chain.provenance.map((p) => ({ ...p })) });
		impLinks.push({ id: chain.id, premises: [...chain.premises], conclusion: chain.conclusion });
		for (const p of chain.premises) edges.push({ from: p, to: chain.id });
		edges.push({ from: chain.id, to: chain.conclusion });
	}
	return { nodes: [...state.nodes, ...junctions], edges, logicalEdges, impLinks };
}

/** The session that first taught an idea: the first place in its provenance. */
export const birthSessionOf = (node: Pick<GraphNode, "provenance">): string | null => node.provenance[0]?.chatId ?? null;

export interface BirthCluster {
	id: string;
	members: string[];
}

/** Ideas grouped by the session that first taught them, biggest first. An idea with no provenance belongs to none. */
export function birthSessionPartition(nodes: readonly GraphNode[]): BirthCluster[] {
	const members = new Map<string, string[]>();
	for (const node of nodes) {
		const birth = birthSessionOf(node);
		if (birth === null) continue;
		const list = members.get(birth);
		if (list) list.push(node.id);
		else members.set(birth, [node.id]);
	}
	return [...members.entries()]
		.map(([id, list]) => ({ id, members: [...list].sort() }))
		.sort((a, b) => b.members.length - a.members.length || (a.id < b.id ? -1 : 1));
}

/** Put each many-premise chain's junction in the cluster most of its premises were born in (ties: the chain's own first session). */
function attachJunctions(clusters: Cluster[], state: GraphState): void {
	const birthOf = new Map(state.nodes.map((n) => [n.id, birthSessionOf(n)]));
	const live = new Set(state.nodes.map((n) => n.id));
	for (const chain of state.chains) {
		if (chain.premises.length < 2) continue;
		if (!live.has(chain.conclusion) || !chain.premises.every((p) => live.has(p))) continue;
		const counts = new Map<string, number>();
		for (const p of chain.premises) {
			const b = birthOf.get(p);
			if (b) counts.set(b, (counts.get(b) ?? 0) + 1);
		}
		const own = chain.provenance[0]?.chatId ?? null;
		let key: string | null = own;
		if (counts.size > 0) {
			const max = Math.max(...counts.values());
			const winners = [...counts].filter(([, n]) => n === max).map(([k]) => k);
			key = winners.length === 1 ? winners[0]! : (own ?? winners.sort()[0]!);
		}
		const home = key === null ? undefined : clusters.find((c) => c.id === key);
		if (home) home.members.push(chain.id);
	}
	for (const c of clusters) c.members.sort();
}

export interface SourceLabels {
	/** Chat id to title, for chats that still exist. */
	sessions: Readonly<Record<string, string>>;
	/** Notes source id to title. */
	fileSources: Readonly<Record<string, string>>;
}

/** Everything the graph page needs in one read. */
export function graphSnapshot(state: GraphState, labels: SourceLabels, positions: Readonly<Record<string, Position>> = {}): GraphSnapshot {
	const view = deriveView(state);
	const sessions: Record<string, string> = {};
	const fileSources: Record<string, string> = {};
	const nodeSessions: Record<string, string[]> = {};
	for (const node of view.nodes) {
		const ids: string[] = [];
		for (const p of node.provenance) {
			if (ids.includes(p.chatId)) continue;
			if (labels.sessions[p.chatId] !== undefined) {
				sessions[p.chatId] = labels.sessions[p.chatId]!;
				ids.push(p.chatId);
			} else if (labels.fileSources[p.chatId] !== undefined) {
				fileSources[p.chatId] = labels.fileSources[p.chatId]!;
				ids.push(p.chatId);
			}
		}
		if (ids.length > 0) nodeSessions[node.id] = ids;
	}
	const clusters: Cluster[] = birthSessionPartition(state.nodes)
		.filter((c) => c.members.length >= MIN_CLUSTER_SIZE)
		.map((c) => ({ id: c.id, label: labels.sessions[c.id] ?? labels.fileSources[c.id] ?? null, members: [...c.members] }));
	attachJunctions(clusters, state);
	const live = new Set(view.nodes.map((n) => n.id));
	const kept = Object.fromEntries(Object.entries(positions).filter(([id]) => live.has(id)));
	return {
		nodes: view.nodes,
		propositions: state.nodes,
		edges: view.edges,
		logicalEdges: view.logicalEdges,
		impLinks: view.impLinks,
		chains: state.chains,
		sessions,
		fileSources,
		nodeSessions,
		clusters,
		...(Object.keys(kept).length > 0 ? { positions: kept } : {}),
	};
}

// ------------------------------------------------------------------ session views (the tutor's graph tools)

export interface SessionInfo {
	name: string;
	createdAt: string | null;
	updatedAt: string | null;
}

export interface GraphSessionEntry {
	id: string;
	name: string;
	kind: "chat" | "file";
	createdAt: string | null;
	updatedAt: string | null;
	/** Ideas first taught in this session. */
	propositions: number;
}

/** Every session that taught the graph something, latest first. `chats` and `files` say what still exists. */
export function graphSessionIndex(state: GraphState, chats: ReadonlyMap<string, SessionInfo>, files: ReadonlyMap<string, SessionInfo>): GraphSessionEntry[] {
	const out: GraphSessionEntry[] = [];
	for (const cluster of birthSessionPartition(state.nodes)) {
		const chat = chats.get(cluster.id);
		const file = files.get(cluster.id);
		const info = chat ?? file;
		out.push({
			id: cluster.id,
			name: info?.name ?? cluster.id,
			kind: chat ? "chat" : "file",
			createdAt: info?.createdAt ?? null,
			updatedAt: info?.updatedAt ?? null,
			propositions: cluster.members.length,
		});
	}
	return out.sort((a, b) => (b.updatedAt ?? "").localeCompare(a.updatedAt ?? "") || (b.createdAt ?? "").localeCompare(a.createdAt ?? "") || (a.id < b.id ? -1 : 1));
}

/** The ideas first taught in one session, by id. */
export function graphSessionPropositions(state: GraphState, sessionId: string): Array<{ nodeId: string; name: string }> {
	return state.nodes
		.filter((n) => birthSessionOf(n) === sessionId)
		.map((n) => ({ nodeId: n.id, name: n.name }))
		.sort((a, b) => (a.nodeId < b.nodeId ? -1 : 1));
}

// ------------------------------------------------------------------ picking ideas and checking targets

/** Strip the quotes, brackets and colons a model sometimes wraps around an id or a name. */
export function stripValueDebris(value: string): string {
	return value.trim().replace(/^[\s:`'"“‘([{<]+/, "").replace(/[\s:`'"”’)\]}>.,;]+$/, "").trim();
}

/** Turn a practice problem's target into a node id: an id first, then a name (case does not matter). Null when nothing matches. */
export function resolveTargetId(target: string, nodes: ReadonlyArray<Pick<GraphNode, "id" | "name">>): string | null {
	const t = stripValueDebris(target);
	if (t.length === 0) return null;
	if (nodes.some((n) => n.id === t)) return t;
	const lower = t.toLowerCase();
	for (const n of nodes) if (stripValueDebris(n.name).toLowerCase() === lower) return n.id;
	return null;
}

/** The picked ideas, and the chains among them: a chain counts when its conclusion and every premise were picked. */
export function pickContext(state: GraphState, ids: readonly string[]): { picks: Array<{ id: string; name: string; statement: string }>; chains: string[] } {
	const wanted = new Set(ids);
	const picks = state.nodes.filter((n) => wanted.has(n.id)).map((n) => ({ id: n.id, name: n.name, statement: n.statement }));
	const names = namesOf(state.nodes);
	const chains = state.chains
		.filter((c) => wanted.has(c.conclusion) && c.premises.every((p) => wanted.has(p)))
		.map((c) => formatChainLine(c, names))
		.sort();
	return { picks, chains };
}

/**
 * The words that carry picked ideas into a session. They go to the model as part of the learner's
 * opening message, so they are marked as context and not as something the learner said.
 */
export function graphContextText(picks: ReadonlyArray<{ id: string; name: string; statement: string }>, chains: readonly string[]): string {
	const lines = [
		"[Session context] These ideas were picked from the learner's own knowledge graph when starting this session:",
		"",
		"Ideas (id, name, statement; a practice problem's target field uses these ids):",
		...picks.map((p) => `- [${p.id}] ${p.name}: ${p.statement}`),
	];
	if (chains.length > 0) lines.push("", "Reasoning among them (premises to conclusion):", ...chains.map((c) => `- ${c}`));
	return lines.join("\n");
}

// ------------------------------------------------------------------ deleting

export interface DeletionStats {
	nodesRemoved: number;
	chainsRemoved: number;
}

export interface DeletionResult {
	state: GraphState;
	stats: DeletionStats;
	deletedNodeIds: string[];
	deletedChainIds: string[];
	upsertNodes: GraphNode[];
	upsertChains: GraphChain[];
}

/**
 * Delete one idea and every trace of it: the node, and every chain that uses it as a premise or
 * conclusion, whoever asserted it. A chain id ("arg_...") deletes just that argument and spares
 * its ideas. Null when there is no such node or chain.
 */
export function deleteNode(state: GraphState, id: string): DeletionResult | null {
	if (id.startsWith("arg_")) {
		if (!state.chains.some((c) => c.id === id)) return null;
		return {
			state: { nodes: state.nodes, chains: state.chains.filter((c) => c.id !== id) },
			stats: { nodesRemoved: 0, chainsRemoved: 1 },
			deletedNodeIds: [],
			deletedChainIds: [id],
			upsertNodes: [],
			upsertChains: [],
		};
	}
	if (!state.nodes.some((n) => n.id === id)) return null;
	const dead = state.chains.filter((c) => c.conclusion === id || c.premises.includes(id)).map((c) => c.id);
	return {
		state: { nodes: state.nodes.filter((n) => n.id !== id), chains: state.chains.filter((c) => !dead.includes(c.id)) },
		stats: { nodesRemoved: 1, chainsRemoved: dead.length },
		deletedNodeIds: [id],
		deletedChainIds: dead,
		upsertNodes: [],
		upsertChains: [],
	};
}

/**
 * Take one source (a session or an imported file) out of the graph, as if it never happened. Its
 * provenance goes from every idea and chain. An idea only that source taught dies, with every
 * chain that uses it. An idea another source also taught stays. A chain dies when its provenance
 * empties or a member idea died.
 */
export function purgeSource(state: GraphState, sourceId: string): DeletionResult {
	const touched = (n: GraphNode) => n.provenance.some((p) => p.chatId === sourceId);
	const deadNodes = new Set(state.nodes.filter((n) => touched(n) && n.provenance.every((p) => p.chatId === sourceId)).map((n) => n.id));
	const nodes: GraphNode[] = [];
	const upsertNodes: GraphNode[] = [];
	for (const n of state.nodes) {
		if (deadNodes.has(n.id)) continue;
		if (touched(n)) {
			const next = { ...n, provenance: n.provenance.filter((p) => p.chatId !== sourceId) };
			nodes.push(next);
			upsertNodes.push(next);
		} else nodes.push(n);
	}
	const chains: GraphChain[] = [];
	const upsertChains: GraphChain[] = [];
	const deletedChainIds: string[] = [];
	for (const c of state.chains) {
		const memberDead = deadNodes.has(c.conclusion) || c.premises.some((p) => deadNodes.has(p));
		const points = c.provenance.filter((p) => p.chatId !== sourceId);
		const emptied = c.provenance.length > 0 && points.length === 0;
		if (memberDead || emptied) {
			deletedChainIds.push(c.id);
			continue;
		}
		if (points.length !== c.provenance.length) {
			const next = { ...c, provenance: points };
			chains.push(next);
			upsertChains.push(next);
		} else chains.push(c);
	}
	return {
		state: { nodes, chains },
		stats: { nodesRemoved: deadNodes.size, chainsRemoved: deletedChainIds.length },
		deletedNodeIds: [...deadNodes],
		deletedChainIds,
		upsertNodes,
		upsertChains,
	};
}

// ------------------------------------------------------------------ the title of a chat started from the graph

/** A short title for a session started from picked ideas: the names, trimmed. */
export function pickedTitle(prefix: string, picks: ReadonlyArray<{ name: string }>): string {
	const names = picks.map((p) => p.name).filter(Boolean);
	const joined = names.slice(0, 3).join(", ");
	const more = names.length > 3 ? ` and ${names.length - 3} more` : "";
	const text = `${prefix}${joined}${more}`;
	return text.length > 80 ? `${text.slice(0, 77).trimEnd()}...` : text;
}
