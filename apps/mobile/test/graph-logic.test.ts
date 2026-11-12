import assert from "node:assert/strict";
import { test } from "node:test";
import { graphSnapshot, type GraphChain, type GraphNode } from "@renfy/core/graph";
import { GRAPH_EMPTY, argumentRows, canStart, deleteBody, ideaSections, noMatchLine, pickLine, startLabel, togglePick, workLine } from "../components/graph/logic.ts";

const NOW = "2026-11-12T10:00:00.000Z";
const node = (id: string, name: string, chat: string): GraphNode => ({ id, name, statement: `${name} holds.`, aliases: [], createdAt: NOW, provenance: [{ chatId: chat, messageId: "" }] });
const chain = (id: string, premises: string[], conclusion: string): GraphChain => ({ id, premises, conclusion, createdAt: NOW, provenance: [{ chatId: "c1", messageId: "" }] });
const nodes = [node("n_1", "Force", "c1"), node("n_2", "Mass", "c1"), node("n_3", "Energy", "src_1"), node("n_4", "Speed", "c1")];
const graph = graphSnapshot({ nodes, chains: [chain("arg_1", ["n_2", "n_4"], "n_1")] }, { sessions: { c1: "How force works" }, fileSources: { src_1: "Physics notes" } });

test("ideas are grouped by the session or notes they came from, with a count", () => {
	const sections = ideaSections(graph, "");
	assert.deepEqual(sections.map((s) => [s.label, s.countLine, s.ideas.map((i) => i.name)]), [
		["How force works", "3 ideas", ["Force", "Mass", "Speed"]],
		["Physics notes", "1 idea", ["Energy"]],
	]);
});

test("search narrows the ideas and drops groups with none", () => {
	assert.deepEqual(ideaSections(graph, "energy").map((s) => s.label), ["Physics notes"]);
	assert.deepEqual(ideaSections(graph, "zzz"), []);
});

test("an argument reads as its premises leading to its conclusion", () => {
	assert.deepEqual(argumentRows(graph, ""), [{ id: "arg_1", premises: ["Mass", "Speed"], conclusion: "Force", conclusionId: "n_1", premiseIds: ["n_2", "n_4"] }]);
});

test("an argument shows when any idea in it matches the search", () => {
	assert.equal(argumentRows(graph, "speed").length, 1);
	assert.equal(argumentRows(graph, "energy").length, 0);
});

test("picking ideas toggles them, and starting needs at least one", () => {
	let picked = new Set<string>();
	picked = togglePick(picked, "n_1");
	picked = togglePick(picked, "n_2");
	assert.equal(canStart(picked, null), true);
	picked = togglePick(picked, "n_1");
	picked = togglePick(picked, "n_2");
	assert.equal(canStart(picked, null), false);
	assert.equal(canStart(new Set(["n_1"]), "new"), false);
});

test("the pick line and the start button say what happens", () => {
	assert.equal(pickLine(0), "Pick at least one idea.");
	assert.equal(pickLine(1), "1 idea picked.");
	assert.equal(pickLine(3), "3 ideas picked.");
	assert.equal(startLabel(false), "Start session");
	assert.equal(startLabel(true), "Starting");
});

test("the background reading line says whether it is paused", () => {
	assert.equal(workLine({ pending: 0, waiting: false }), null);
	assert.match(workLine({ pending: 2, waiting: false }) ?? "", /Reading your sessions/);
	assert.match(workLine({ pending: 2, waiting: true }) ?? "", /paused/);
});

test("fixed lines", () => {
	assert.match(GRAPH_EMPTY, /ideas in it show up here/);
	assert.equal(noMatchLine, "No ideas match.");
	assert.match(deleteBody("Force", 2), /2 arguments/);
	assert.doesNotMatch(deleteBody("Force", 0), /argument/);
	assert.match(deleteBody("Force", 1), /1 argument that uses it/);
});
