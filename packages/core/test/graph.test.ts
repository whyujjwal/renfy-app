import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
	birthSessionPartition,
	chainKey,
	deleteNode,
	deriveView,
	formatChainLine,
	graphContextText,
	graphSessionIndex,
	graphSessionPropositions,
	graphSnapshot,
	mergeFindings,
	pickContext,
	purgeSource,
	resolveTargetId,
	simplifyChains,
	type GraphChain,
	type GraphNode,
	type GraphState,
	type SessionFindings,
} from "../src/graph.ts";

const NOW = "2026-11-12T10:00:00.000Z";
const node = (id: string, name: string, chat = "c1", over: Partial<GraphNode> = {}): GraphNode => ({
	id,
	name,
	statement: `${name} is true.`,
	aliases: [],
	createdAt: NOW,
	provenance: [{ chatId: chat, messageId: "" }],
	...over,
});
const chain = (id: string, premises: string[], conclusion: string, chat = "c1", at = NOW): GraphChain => ({
	id,
	premises,
	conclusion,
	provenance: [{ chatId: chat, messageId: "" }],
	createdAt: at,
});
const ids = (prefix: string) => {
	let n = 0;
	return () => `${prefix}${++n}`;
};
const fresh = () => ({ now: NOW, newNodeId: ids("n_new"), newChainId: ids("arg_new") });
const empty: GraphState = { nodes: [], chains: [] };

describe("merging an extraction", () => {
	const findings: SessionFindings = {
		propositions: [
			{ id: "p1", name: "Force", statement: "Force is mass times acceleration.", aliases: ["F = ma"], messageId: "m1" },
			{ id: "p2", name: "Mass", statement: "Mass resists acceleration.", aliases: [] },
		],
		chains: [{ premises: ["p2"], conclusion: "p1" }],
	};

	it("makes nodes and chains with ids, the date and where they came from", () => {
		const r = mergeFindings(empty, "c1", findings, { links: [] }, fresh());
		assert.equal(r.state.nodes.length, 2);
		assert.deepEqual(r.state.nodes[0]!.provenance, [{ chatId: "c1", messageId: "m1" }]);
		assert.deepEqual(r.state.nodes[1]!.provenance, [{ chatId: "c1", messageId: "" }]);
		assert.deepEqual(r.state.chains[0]!.premises, ["n_new2"]);
		assert.equal(r.state.chains[0]!.conclusion, "n_new1");
		assert.deepEqual(r.stats, { nodes: 2, chains: 1, droppedChains: 0 });
	});

	it("links an idea to an existing node: wording and source join, name and statement stay", () => {
		const o = fresh();
		const first = mergeFindings(empty, "c1", findings, { links: [] }, o).state;
		const again = mergeFindings(
			first,
			"c2",
			{ propositions: [{ id: "p1", name: "Newton two", statement: "The net force equals mass times acceleration.", aliases: ["Second law"], messageId: "m9" }], chains: [] },
			{ links: [{ id: "p1", linkTo: "n_new1" }] },
			o,
		);
		const n = again.state.nodes.find((x) => x.id === "n_new1")!;
		assert.equal(n.name, "Force");
		assert.equal(n.statement, "Force is mass times acceleration.");
		assert.deepEqual(n.aliases, ["F = ma", "The net force equals mass times acceleration.", "Second law"]);
		assert.deepEqual(n.provenance.map((p) => p.chatId), ["c1", "c2"]);
		assert.equal(again.stats.nodes, 0);
		assert.deepEqual(again.upsertNodes.map((x) => x.id), ["n_new1"]);
	});

	it("makes a new node when the link points at nothing", () => {
		const r = mergeFindings(empty, "c1", { propositions: [findings.propositions[0]!], chains: [] }, { links: [{ id: "p1", linkTo: "n_gone" }] }, fresh());
		assert.equal(r.state.nodes.length, 1);
		assert.equal(r.stats.nodes, 1);
	});

	it("keeps a chain that names an existing node, and drops one that names nothing", () => {
		const base: GraphState = { nodes: [node("n_a", "A")], chains: [] };
		const r = mergeFindings(
			base,
			"c2",
			{
				propositions: [{ id: "p1", name: "B", statement: "B holds.", aliases: [] }],
				chains: [
					{ premises: ["n_a"], conclusion: "p1" },
					{ premises: ["ghost"], conclusion: "p1" },
					{ premises: ["p1"], conclusion: "p1" },
				],
			},
			{ links: [] },
			fresh(),
		);
		assert.equal(r.state.chains.length, 1);
		assert.deepEqual(r.state.chains[0]!.premises, ["n_a"]);
	});

	it("does not add the same argument twice, and adds a second source to its provenance", () => {
		const o = fresh();
		const one = mergeFindings(empty, "c1", findings, { links: [] }, o).state;
		const same = mergeFindings(one, "c1", { propositions: [], chains: [{ premises: ["n_new2"], conclusion: "n_new1" }] }, { links: [] }, o);
		assert.equal(same.state.chains.length, 1);
		assert.equal(same.upsertChains.length, 0);
		const other = mergeFindings(one, "c2", { propositions: [], chains: [{ premises: ["n_new2"], conclusion: "n_new1" }] }, { links: [] }, o);
		assert.equal(other.state.chains.length, 1);
		assert.deepEqual(other.state.chains[0]!.provenance.map((p) => p.chatId), ["c1", "c2"]);
		assert.equal(other.stats.chains, 0);
	});

	it("does not change the graph it was given", () => {
		const before: GraphState = { nodes: [node("n_a", "A")], chains: [] };
		const snapshot = JSON.stringify(before);
		mergeFindings(before, "c2", { propositions: [{ id: "p1", name: "A again", statement: "A is true.", aliases: ["alt"] }], chains: [] }, { links: [{ id: "p1", linkTo: "n_a" }] }, fresh());
		assert.equal(JSON.stringify(before), snapshot);
	});
});

describe("simplifying chains", () => {
	it("drops a chain whose premises include a leaner chain's premises", () => {
		const lean = chain("arg_1", ["a"], "x");
		const fat = chain("arg_2", ["a", "b"], "x", "c1", "2026-11-12T11:00:00.000Z");
		assert.deepEqual(simplifyChains([fat, lean]).map((c) => c.id), ["arg_1"]);
	});
	it("drops a chain whose premises can be reached through another chain", () => {
		const ab = chain("arg_1", ["a", "b"], "x");
		const xc = chain("arg_2", ["x", "c"], "y");
		const abc = chain("arg_3", ["a", "b", "c"], "y", "c1", "2026-11-12T11:00:00.000Z");
		assert.deepEqual(simplifyChains([ab, xc, abc]).map((c) => c.id).sort(), ["arg_1", "arg_2"]);
	});
	it("keeps independent arguments for one conclusion", () => {
		const out = simplifyChains([chain("arg_1", ["a"], "x"), chain("arg_2", ["b"], "x")]);
		assert.equal(out.length, 2);
	});
	it("removes the redundant chain when merging", () => {
		const base: GraphState = { nodes: [node("n_a", "A"), node("n_b", "B"), node("n_x", "X")], chains: [chain("arg_1", ["n_a"], "n_x")] };
		const r = mergeFindings(base, "c2", { propositions: [], chains: [{ premises: ["n_a", "n_b"], conclusion: "n_x" }] }, { links: [] }, fresh());
		assert.deepEqual(r.state.chains.map((c) => c.id), ["arg_1"]);
		assert.equal(r.stats.chains, 0, "a chain made and dropped in the same run is not counted");
	});
});

describe("the derived view", () => {
	const state: GraphState = {
		nodes: [node("n_a", "A"), node("n_b", "B"), node("n_c", "C")],
		chains: [chain("arg_1", ["n_a"], "n_c"), chain("arg_2", ["n_a", "n_b"], "n_c")],
	};
	it("draws one premise as an arrow and several through a junction that has the chain's id", () => {
		const v = deriveView(state);
		assert.deepEqual(v.edges, [
			{ from: "n_a", to: "n_c" },
			{ from: "n_a", to: "arg_2" },
			{ from: "n_b", to: "arg_2" },
			{ from: "arg_2", to: "n_c" },
		]);
		assert.deepEqual(v.nodes.map((n) => n.id), ["n_a", "n_b", "n_c", "arg_2"]);
		assert.equal(v.nodes.at(-1)!.statement, "A, B → C");
		assert.deepEqual(v.logicalEdges, [
			{ from: "n_a", to: "n_c" },
			{ from: "n_b", to: "n_c" },
		]);
	});
	it("skips a chain with a missing member", () => {
		const v = deriveView({ nodes: [node("n_a", "A")], chains: [chain("arg_1", ["n_a"], "n_gone")] });
		assert.deepEqual(v.edges, []);
	});
	it("writes a chain as names", () => {
		assert.equal(formatChainLine({ premises: ["b", "a"], conclusion: "c" }, { a: { name: "A" }, b: { name: "B" } }), "A, B → c");
	});
});

describe("clusters and sessions", () => {
	const state: GraphState = {
		nodes: [
			node("n_1", "One", "c1"),
			node("n_2", "Two", "c1"),
			node("n_3", "Three", "c1"),
			node("n_4", "Four", "c2"),
			node("n_5", "Five", "src_x", { provenance: [{ chatId: "src_x", messageId: "" }] }),
		],
		chains: [chain("arg_1", ["n_1", "n_2"], "n_4", "c2")],
	};
	it("groups ideas by the session that first taught them", () => {
		assert.deepEqual(birthSessionPartition(state.nodes).map((c) => [c.id, c.members.length]), [["c1", 3], ["c2", 1], ["src_x", 1]]);
	});
	it("only outlines a region of three or more, labels it with the session, and puts junctions in it", () => {
		const snap = graphSnapshot(state, { sessions: { c1: "Newton", c2: "Energy" }, fileSources: { src_x: "My notes" } });
		assert.equal(snap.clusters.length, 1);
		assert.equal(snap.clusters[0]!.label, "Newton");
		assert.deepEqual(snap.clusters[0]!.members, ["arg_1", "n_1", "n_2", "n_3"]);
		assert.deepEqual(snap.sessions, { c1: "Newton", c2: "Energy" });
		assert.deepEqual(snap.fileSources, { src_x: "My notes" });
		assert.deepEqual(snap.nodeSessions.n_5, ["src_x"]);
	});
	it("does not name a session whose chat is gone", () => {
		const snap = graphSnapshot(state, { sessions: {}, fileSources: {} });
		assert.equal(snap.nodeSessions.n_1, undefined);
		assert.equal(snap.clusters[0]!.label, null);
	});
	it("keeps only positions of things that exist", () => {
		const snap = graphSnapshot(state, { sessions: {}, fileSources: {} }, { n_1: { x: 1, y: 2 }, n_gone: { x: 3, y: 4 } });
		assert.deepEqual(snap.positions, { n_1: { x: 1, y: 2 } });
	});
	it("lists sessions latest first and the ideas each began", () => {
		const chats = new Map([
			["c1", { name: "Newton", createdAt: "2026-11-01T00:00:00Z", updatedAt: "2026-11-02T00:00:00Z" }],
			["c2", { name: "Energy", createdAt: "2026-11-05T00:00:00Z", updatedAt: "2026-11-06T00:00:00Z" }],
		]);
		const files = new Map([["src_x", { name: "My notes", createdAt: "2026-11-10T00:00:00Z", updatedAt: "2026-11-10T00:00:00Z" }]]);
		const index = graphSessionIndex(state, chats, files);
		assert.deepEqual(index.map((s) => [s.id, s.kind, s.propositions]), [["src_x", "file", 1], ["c2", "chat", 1], ["c1", "chat", 3]]);
		assert.deepEqual(graphSessionPropositions(state, "c1").map((p) => p.name), ["One", "Two", "Three"]);
		assert.deepEqual(graphSessionPropositions(state, "nope"), []);
	});
});

describe("picking ideas and checking targets", () => {
	const state: GraphState = { nodes: [node("n_1", "Force"), node("n_2", "Mass"), node("n_3", "Energy")], chains: [chain("arg_1", ["n_2"], "n_1"), chain("arg_2", ["n_3"], "n_1")] };
	it("finds the ideas picked and the chains wholly among them", () => {
		const p = pickContext(state, ["n_1", "n_2", "n_missing"]);
		assert.deepEqual(p.picks.map((x) => x.id), ["n_1", "n_2"]);
		assert.deepEqual(p.chains, ["Mass → Force"]);
	});
	it("puts the ids and statements in the context text", () => {
		const text = graphContextText([{ id: "n_1", name: "Force", statement: "F = ma." }], ["Mass → Force"]);
		assert.match(text, /\[n_1\] Force: F = ma\./);
		assert.match(text, /Mass → Force/);
		assert.match(text, /^\[Session context\]/);
	});
	it("resolves a target by id, then by name, and refuses an unknown one", () => {
		assert.equal(resolveTargetId("n_2", state.nodes), "n_2");
		assert.equal(resolveTargetId('  "mass" ', state.nodes), "n_2");
		assert.equal(resolveTargetId("`n_3`", state.nodes), "n_3");
		assert.equal(resolveTargetId("Momentum", state.nodes), null);
		assert.equal(resolveTargetId("  ", state.nodes), null);
	});
	it("keys a chain by its sorted premises", () => {
		assert.equal(chainKey(["b", "a"], "x"), "a+b>x");
	});
});

describe("deleting", () => {
	const state: GraphState = {
		nodes: [node("n_1", "One", "c1"), node("n_2", "Two", "c1"), node("n_3", "Three", "c2")],
		chains: [chain("arg_1", ["n_1"], "n_2", "c1"), chain("arg_2", ["n_2"], "n_3", "c2")],
	};
	it("deleting an idea removes every chain that uses it", () => {
		const r = deleteNode(state, "n_2")!;
		assert.deepEqual(r.state.nodes.map((n) => n.id), ["n_1", "n_3"]);
		assert.deepEqual(r.state.chains, []);
		assert.deepEqual(r.stats, { nodesRemoved: 1, chainsRemoved: 2 });
	});
	it("deleting an argument spares its ideas", () => {
		const r = deleteNode(state, "arg_1")!;
		assert.equal(r.state.nodes.length, 3);
		assert.deepEqual(r.state.chains.map((c) => c.id), ["arg_2"]);
	});
	it("returns null for something that is not there", () => {
		assert.equal(deleteNode(state, "n_nope"), null);
		assert.equal(deleteNode(state, "arg_nope"), null);
	});
	it("taking out a source removes ideas only it taught, with their chains, and keeps shared ones", () => {
		const shared: GraphState = {
			nodes: [node("n_1", "One", "c1"), node("n_2", "Two", "c1", { provenance: [{ chatId: "c1", messageId: "" }, { chatId: "c2", messageId: "" }] })],
			chains: [{ ...chain("arg_1", ["n_1"], "n_2", "c1"), provenance: [{ chatId: "c1", messageId: "" }, { chatId: "c2", messageId: "" }] }],
		};
		const r = purgeSource(shared, "c1");
		assert.deepEqual(r.deletedNodeIds, ["n_1"]);
		assert.deepEqual(r.state.nodes.map((n) => [n.id, n.provenance.map((p) => p.chatId)]), [["n_2", ["c2"]]]);
		assert.deepEqual(r.deletedChainIds, ["arg_1"], "a chain with a dead member goes too");
		assert.deepEqual(purgeSource(shared, "nope").stats, { nodesRemoved: 0, chainsRemoved: 0 });
	});
});
