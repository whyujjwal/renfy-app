import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { graphSnapshot, type GraphChain, type GraphNode } from "../src/graph.ts";
import { chainRows, chainsOf, ideaGroups, ideaOrigins, matchesQuery, plural } from "../src/graph-lists.ts";

const NOW = "2026-11-12T10:00:00.000Z";
const node = (id: string, name: string, chat: string, aliases: string[] = []): GraphNode => ({ id, name, statement: `${name} holds.`, aliases, createdAt: NOW, provenance: [{ chatId: chat, messageId: "" }] });
const chain = (id: string, premises: string[], conclusion: string): GraphChain => ({ id, premises, conclusion, createdAt: NOW, provenance: [{ chatId: "c1", messageId: "" }] });
const nodes = [node("n_1", "Force", "c1", ["push"]), node("n_2", "Mass", "c1"), node("n_3", "Energy", "src_1"), node("n_4", "Lost", "gone")];
const graph = graphSnapshot({ nodes, chains: [chain("arg_1", ["n_2"], "n_1")] }, { sessions: { c1: "How force works" }, fileSources: { src_1: "Physics notes" } });

describe("the graph as lists", () => {
	it("turns chains into rows of names", () => {
		assert.deepEqual(chainRows(graph), [{ id: "arg_1", premises: [{ id: "n_2", name: "Mass" }], conclusion: { id: "n_1", name: "Force" } }]);
	});
	it("groups ideas by the session or notes that taught them, and calls a deleted session Earlier session", () => {
		assert.deepEqual(ideaGroups(graph).map((g) => [g.label, g.ideas.map((i) => i.name)]), [
			["How force works", ["Force", "Mass"]],
			["Earlier session", ["Lost"]],
			["Physics notes", ["Energy"]],
		]);
	});
	it("searches name, statement and other ways it was put", () => {
		assert.equal(matchesQuery(nodes[0]!, "PUSH"), true);
		assert.equal(matchesQuery(nodes[0]!, "force holds"), true);
		assert.equal(matchesQuery(nodes[0]!, "zebra"), false);
		assert.equal(matchesQuery(nodes[0]!, "  "), true);
	});
	it("finds the arguments an idea is part of, as premise or conclusion", () => {
		assert.deepEqual(chainsOf(graph, "n_1").map((r) => r.id), ["arg_1"]);
		assert.deepEqual(chainsOf(graph, "n_2").map((r) => r.id), ["arg_1"]);
		assert.deepEqual(chainsOf(graph, "n_3"), []);
	});
	it("says where an idea came up", () => {
		assert.deepEqual(ideaOrigins(graph, "n_1"), [{ id: "c1", title: "How force works", kind: "session" }]);
		assert.deepEqual(ideaOrigins(graph, "n_3"), [{ id: "src_1", title: "Physics notes", kind: "notes" }]);
		assert.deepEqual(ideaOrigins(graph, "n_4"), []);
	});
	it("counts in words", () => {
		assert.equal(plural(1, "idea", "ideas"), "1 idea");
		assert.equal(plural(2, "idea", "ideas"), "2 ideas");
	});
});
