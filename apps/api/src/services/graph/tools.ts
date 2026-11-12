/**
 * The tutor's view of the learner's own knowledge graph. Ported from LearnHarness
 * (AGPL-3.0, src/agent/tools/graph.ts). Two read-only tools for the prober and the practitioner:
 * list_sessions and list_propositions. They give names and dates, never the statements: how the
 * map is organised is the tutor's business, what it says is the learner's.
 *
 * They exist only when the learner has the graph and the graph tools switched on.
 */
import { graphSessionIndex, graphSessionPropositions, resolveTargetId } from "@renfy/core/graph";
import type { Db } from "@renfy/db";
import { chatInfos, getSettings, loadGraph, provenanceIds, sourceInfos } from "./store.ts";

export const GRAPH_TOOL_NAMES: ReadonlySet<string> = new Set(["list_sessions", "list_propositions"]);

/** Which agents get the tools. Future teaching sessions read the graph through the prober, which opens every one. */
export const GRAPH_TOOL_AGENTS: ReadonlySet<string> = new Set(["prober", "practitioner"]);

export const graphToolDefs = [
	{
		name: "list_sessions",
		description:
			"List the sessions in the learner's own knowledge graph: every chat or imported-notes file that taught it something, most recent first. Each line gives the session's name, its kind, how many ideas were first taught there, its dates and its id. Use the id with list_propositions. Read this before you probe, to see what the learner has already covered and when.",
		strict: true,
		eager_input_streaming: true,
		input_schema: { type: "object", additionalProperties: false, properties: {}, required: [] },
	},
	{
		name: "list_propositions",
		description: "List the ideas first taught in one session of the learner's knowledge graph: what was covered there. Names and ids only, no statements.",
		strict: true,
		eager_input_streaming: true,
		input_schema: {
			type: "object",
			additionalProperties: false,
			properties: { session: { type: "string", description: "The session's id exactly as list_sessions gave it." } },
			required: ["session"],
		},
	},
];

/** Are the tools on for this learner? Both the graph and the tools switch must be on. */
export async function graphToolsOn(db: Db, userId: string): Promise<boolean> {
	const { settings } = await getSettings(db, userId);
	return settings.enabled && settings.graphTools;
}

export async function runGraphTool(db: Db, userId: string, name: string, input: Record<string, unknown>): Promise<{ content: string; isError?: boolean }> {
	const state = await loadGraph(db, userId);
	if (name === "list_sessions") {
		const sessions = graphSessionIndex(state, await chatInfos(db, userId, provenanceIds(state)), await sourceInfos(db, userId));
		if (sessions.length === 0) return { content: "The knowledge graph is empty. No session has taught it anything yet." };
		const lines = sessions.map(
			(s, i) =>
				`${i + 1}. ${s.name} (${s.kind === "chat" ? "session" : "notes"}, ${s.propositions} ${s.propositions === 1 ? "proposition" : "propositions"}, first taught ${s.createdAt ?? "on an unknown date"}${s.updatedAt ? `, last active ${s.updatedAt}` : ""}) id: ${s.id}`,
		);
		return { content: `${sessions.length} ${sessions.length === 1 ? "session" : "sessions"} in the knowledge graph, most recent first:\n${lines.join("\n")}` };
	}
	if (name === "list_propositions") {
		const session = typeof input.session === "string" ? input.session : "";
		const ideas = graphSessionPropositions(state, session);
		if (ideas.length === 0) return { content: `No ideas were first taught in session "${session}". Call list_sessions for the current ids.`, isError: true };
		return { content: `${ideas.length} ${ideas.length === 1 ? "idea" : "ideas"} covered in this session:\n${ideas.map((p) => `- ${p.name} (${p.nodeId})`).join("\n")}` };
	}
	return { content: `${name} is not a graph tool.`, isError: true };
}

/** Check a practice problem's target against the learner's graph. Returns what to tell the model, or null when it is fine. */
export async function checkTargets(db: Db, userId: string, target: unknown): Promise<string | null> {
	if (!Array.isArray(target) || target.length === 0) return null;
	const { nodes } = await loadGraph(db, userId);
	const unknown = target.map(String).filter((t) => resolveTargetId(t, nodes) === null);
	if (unknown.length === 0) return null;
	return `These targets are not in the learner's graph: ${unknown.join(", ")}. Each target must be the id or name of an idea in the learner's graph. Call list_sessions and list_propositions to find them, or leave target out.`;
}
