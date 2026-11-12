import type { GraphPage } from "@renfy/core/contract";
import type { GraphNode, GraphSnapshot } from "@renfy/core/graph";
import { chainRows, ideaGroups, matchesQuery, plural } from "@renfy/core/graph-lists";

export const GRAPH_INTRO = "The ideas from your sessions and notes, and the arguments that join them. Only you can see this.";
export const GRAPH_EMPTY = "Finish a teaching session and the ideas in it show up here, joined by the arguments that lead to them. To add your own notes, open Knowledge graph on the web.";
export const noMatchLine = "No ideas match.";
export const NO_IDEAS_TO_PICK = "There are no ideas yet. Finish a teaching session, and they will show up here.";

export interface IdeaItem {
	id: string;
	name: string;
}

export interface IdeaSection {
	id: string;
	label: string;
	countLine: string;
	ideas: IdeaItem[];
}

/** Ideas grouped by the session or notes that taught them, narrowed by the search. */
export function ideaSections(graph: GraphSnapshot, query: string): IdeaSection[] {
	return ideaGroups(graph)
		.map((g) => ({ g, ideas: g.ideas.filter((i: GraphNode) => matchesQuery(i, query)) }))
		.filter((x) => x.ideas.length > 0)
		.map(({ g, ideas }) => ({ id: g.id, label: g.label, countLine: plural(ideas.length, "idea", "ideas"), ideas: ideas.map((i) => ({ id: i.id, name: i.name })) }));
}

export interface ArgumentRow {
	id: string;
	premises: string[];
	premiseIds: string[];
	conclusion: string;
	conclusionId: string;
}

/** Arguments (premises that lead to a conclusion) that mention an idea matching the search. */
export function argumentRows(graph: GraphSnapshot, query: string): ArgumentRow[] {
	const shown = new Set(graph.propositions.filter((i) => matchesQuery(i, query)).map((i) => i.id));
	return chainRows(graph)
		.filter((r) => query.trim() === "" || [...r.premises, r.conclusion].some((p) => shown.has(p.id)))
		.map((r) => ({ id: r.id, premises: r.premises.map((p) => p.name), premiseIds: r.premises.map((p) => p.id), conclusion: r.conclusion.name, conclusionId: r.conclusion.id }));
}

export function togglePick(picked: ReadonlySet<string>, id: string): Set<string> {
	const next = new Set(picked);
	if (!next.delete(id)) next.add(id);
	return next;
}

export const canStart = (picked: ReadonlySet<string>, busy: string | null) => picked.size > 0 && busy === null;
export const pickLine = (n: number) => (n === 0 ? "Pick at least one idea." : `${plural(n, "idea", "ideas")} picked.`);
export const startLabel = (busy: boolean) => (busy ? "Starting" : "Start session");

/** What the tutor is doing in the background for the graph, or null when nothing is waiting. */
export function workLine(work: GraphPage["work"]): string | null {
	if (work.pending <= 0) return null;
	return work.waiting ? "Reading is paused until tutoring is available again. It will carry on by itself." : "Reading your sessions and notes. New ideas will appear here.";
}

export function deleteBody(name: string, argumentCount: number): string {
	const uses = argumentCount > 0 ? `, with ${plural(argumentCount, "argument", "arguments")} that ${argumentCount === 1 ? "uses" : "use"} it` : "";
	return `${name} will be removed from your graph${uses}. This cannot be undone.`;
}
