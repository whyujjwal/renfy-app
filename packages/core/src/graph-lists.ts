/**
 * The knowledge graph read as lists, for screens with no room for a map (the web's phone-width view and the phone app).
 * Pure functions of a GraphSnapshot. Moved here from apps/web/components/graph/logic.ts so both apps say the same things.
 */
import { namesOf, type GraphNode, type GraphSnapshot } from "./graph.ts";

export interface ChainRow {
	id: string;
	premises: Array<{ id: string; name: string }>;
	conclusion: { id: string; name: string };
}

/** The graph's arguments as rows of names, in a stable order. */
export function chainRows(graph: GraphSnapshot): ChainRow[] {
	const names = namesOf(graph.propositions);
	const nameOf = (id: string) => names[id]?.name ?? id;
	return graph.chains
		.filter((c) => names[c.conclusion] && c.premises.every((p) => names[p]))
		.map((c) => ({
			id: c.id,
			premises: [...c.premises].sort().map((id) => ({ id, name: nameOf(id) })),
			conclusion: { id: c.conclusion, name: nameOf(c.conclusion) },
		}))
		.sort((a, b) => a.conclusion.name.localeCompare(b.conclusion.name) || (a.id < b.id ? -1 : 1));
}

export interface IdeaGroup {
	id: string;
	label: string;
	ideas: GraphNode[];
}

/** Ideas grouped by the session or notes that first taught them. A session that is gone is called "Earlier session". */
export function ideaGroups(graph: GraphSnapshot): IdeaGroup[] {
	const groups = new Map<string, IdeaGroup>();
	for (const idea of graph.propositions) {
		const birth = idea.provenance[0]?.chatId ?? "none";
		let g = groups.get(birth);
		if (!g) {
			g = { id: birth, label: graph.sessions[birth] ?? graph.fileSources[birth] ?? "Earlier session", ideas: [] };
			groups.set(birth, g);
		}
		g.ideas.push(idea);
	}
	return [...groups.values()].sort((a, b) => b.ideas.length - a.ideas.length || a.label.localeCompare(b.label));
}

export function matchesQuery(idea: Pick<GraphNode, "name" | "statement" | "aliases">, query: string): boolean {
	const q = query.trim().toLowerCase();
	if (!q) return true;
	return [idea.name, idea.statement, ...idea.aliases].some((t) => t.toLowerCase().includes(q));
}

export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** The arguments an idea is part of, as rows of names. */
export function chainsOf(graph: GraphSnapshot, ideaId: string): ChainRow[] {
	return chainRows(graph).filter((r) => r.conclusion.id === ideaId || r.premises.some((p) => p.id === ideaId));
}

/** Where an idea came up: a session (openable) or notes the learner added (not), or neither once the session is deleted. */
export function ideaOrigins(graph: GraphSnapshot, ideaId: string): Array<{ id: string; title: string; kind: "session" | "notes" }> {
	const out: Array<{ id: string; title: string; kind: "session" | "notes" }> = [];
	for (const id of graph.nodeSessions[ideaId] ?? []) {
		const session = graph.sessions[id];
		const notes = graph.fileSources[id];
		if (session) out.push({ id, title: session, kind: "session" });
		else if (notes) out.push({ id, title: notes, kind: "notes" });
	}
	return out;
}
