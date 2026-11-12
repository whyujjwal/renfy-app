import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
	auditorPrompt,
	batchRuns,
	chunkNotes,
	coverageOf,
	createCandidateSearch,
	EXTRACTION_TOKENS_FLOOR,
	findCandidates,
	messageViewLines,
	parseFindings,
	parseVerdicts,
	sanitizeGraphSettings,
	sourceDigest,
	viewTokens,
	type CoverageMessage,
} from "../src/graph-extract.ts";
import type { GraphNode, GraphState } from "../src/graph.ts";

const hash = (s: string) => s;
const msg = (id: string, role: "user" | "assistant", ...texts: string[]): CoverageMessage => ({ id, role, content: texts.map((t) => ({ type: "text", text: t })) });
const NOW = "2026-11-12T10:00:00.000Z";
const node = (id: string, name: string, statement: string, chat = "c1", aliases: string[] = []): GraphNode => ({ id, name, statement, aliases, createdAt: NOW, provenance: [{ chatId: chat, messageId: "" }] });

describe("what the extractor sees", () => {
	it("is the tutor's prose only, labelled with the message id", () => {
		assert.deepEqual(messageViewLines(msg("m1", "assistant", " Force is mass times acceleration. ", "  ")), ["TEACHER [m1] Force is mass times acceleration."]);
		assert.deepEqual(messageViewLines(msg("m2", "user", "I think it is velocity.")), []);
		assert.deepEqual(messageViewLines({ id: "m3", role: "assistant", content: [{ type: "tool_use", name: "quiz" }, { type: "text", text: "Try this." }] }), ["TEACHER [m3] Try this."]);
	});
	it("counts a quarter of the characters as tokens, rounded up", () => {
		assert.equal(viewTokens(["abcd", "efghi"]), 3);
		assert.equal(viewTokens([]), 0);
	});
});

describe("coverage", () => {
	const messages = [msg("m1", "assistant", "a".repeat(400)), msg("m2", "user", "hello"), msg("m3", "assistant", "b".repeat(800))];
	it("leaves learner messages out, and counts the rest as uncovered until they are folded in", () => {
		const open = coverageOf(messages, [], hash);
		assert.deepEqual(open.uncovered, [0, 2]);
		assert.equal(open.uncoveredTokens, 100 + 200 + 8, "labels count: each line carries its TEACHER [id] tag");
		const done = coverageOf(messages, [{ fp: open.slots[0]!.fp }], hash);
		assert.deepEqual(done.uncovered, [2]);
		assert.equal(done.coveredCount, 1);
	});
	it("reopens a message whose prose changed", () => {
		const open = coverageOf(messages, [], hash);
		const edited = [msg("m1", "assistant", "c".repeat(400)), ...messages.slice(1)];
		const again = coverageOf(edited, [{ fp: open.slots[0]!.fp }], hash);
		assert.deepEqual(again.uncovered, [0, 2]);
	});
	it("batches the oldest first, never splits a message, and lets an oversize message ride alone", () => {
		const slots = coverageOf([msg("a", "assistant", "x".repeat(400)), msg("b", "assistant", "y".repeat(400)), msg("c", "assistant", "z".repeat(4000))], [], hash);
		const runs = batchRuns(slots.slots, slots.uncovered, 250);
		assert.deepEqual(runs.map((r) => r.map((s) => s.message.id)), [["a", "b"], ["c"]]);
		assert.deepEqual(batchRuns(slots.slots, [], 250), []);
		assert.deepEqual(batchRuns(slots.slots, slots.uncovered, 0), []);
	});
});

describe("notes in chunks", () => {
	it("splits by line under the budget and never splits a line", () => {
		const text = ["a".repeat(40), "b".repeat(40), "c".repeat(400), "d".repeat(8)].join("\n");
		assert.deepEqual(chunkNotes(text, 25).map((c) => c.split("\n").length), [2, 1, 1]);
		assert.deepEqual(chunkNotes("   \n ", 100), []);
		assert.equal(chunkNotes("short", 100).length, 1);
	});
});

describe("reading what the extractor submitted", () => {
	const ok = {
		propositions: [
			{ id: "p1", name: "Force", statement: "Force is mass times acceleration.", aliases: ["F = ma"], messageId: "m1" },
			{ id: "p2", name: "Mass", statement: "Mass resists acceleration." , messageId: "m1"},
		],
		chains: [{ premises: ["p2"], conclusion: "p1" }],
	};
	const session = { anchors: new Set(["m1", "m2"]), existingIds: new Set<string>() };
	it("accepts good findings and fills missing aliases", () => {
		const r = parseFindings(ok, session);
		assert.ok(r.ok);
		if (r.ok) assert.deepEqual(r.findings.propositions[1]!.aliases, []);
	});
	it("heals arrays that arrive as JSON text", () => {
		const r = parseFindings({ propositions: JSON.stringify(ok.propositions), chains: JSON.stringify(ok.chains) }, session);
		assert.ok(r.ok);
	});
	it("says what is wrong, in words a model can act on", () => {
		const bad = (input: unknown, opts = session) => {
			const r = parseFindings(input, opts);
			assert.ok(!r.ok);
			return r.ok ? "" : r.error;
		};
		assert.match(bad({ propositions: [] }), /chains/);
		assert.match(bad({ ...ok, chains: [{ premises: [], conclusion: "p1" }] }), /at least one/);
		assert.match(bad({ ...ok, chains: [{ premises: ["p9"], conclusion: "p1" }] }), /"p9"/);
		assert.match(bad({ ...ok, chains: [{ premises: ["p1"], conclusion: "p1" }] }), /own premise/);
		assert.match(bad({ ...ok, propositions: [{ id: "p1", name: "F", statement: "S", messageId: "" }] }), /messageId/);
		assert.match(bad({ ...ok, propositions: [{ id: "p1", name: "F", statement: "S", messageId: "zzz" }], chains: [] }), /not a passage/);
		assert.match(bad({ propositions: [{ id: "p1", name: "", statement: "S" }], chains: [] }, { anchors: null as never, existingIds: new Set() }), /name/);
	});
	it("lets a chain lean on an idea already in the graph", () => {
		const r = parseFindings({ propositions: [ok.propositions[0]], chains: [{ premises: ["n_old"], conclusion: "p1" }] }, { anchors: new Set(["m1"]), existingIds: new Set(["n_old"]) });
		assert.ok(r.ok);
	});
	it("takes notes without message ids, and drops one it is given", () => {
		const r = parseFindings({ propositions: [{ id: "p1", name: "N", statement: "S", messageId: "m1" }], chains: [] }, { anchors: null, existingIds: new Set() });
		assert.ok(r.ok);
		if (r.ok) assert.equal(r.findings.propositions[0]!.messageId, undefined);
	});
});

describe("the digest of one source", () => {
	it("lists what the source already gave, ids as they are, and the arguments", () => {
		const state: GraphState = {
			nodes: [node("n_1", "Force", "Force is mass times acceleration."), node("n_2", "Mass", "Mass resists acceleration."), node("n_3", "Other", "Other.", "c9")],
			chains: [{ id: "arg_1", premises: ["n_2"], conclusion: "n_1", createdAt: NOW, provenance: [{ chatId: "c1", messageId: "" }] }],
		};
		const d = sourceDigest(state, "c1");
		assert.match(d, /n_1 \| Force \| Force is mass times acceleration\./);
		assert.match(d, /Mass ⇒ Force|Mass => Force|Mass → Force/);
		assert.ok(!d.includes("n_3"));
		assert.equal(sourceDigest(state, "c_new"), "");
	});
});

describe("looking for ideas the graph already has", () => {
	const nodes = [
		node("n_1", "Force", "Force is mass times acceleration.", "c1", ["Newton's second law"]),
		node("n_2", "Photosynthesis", "Plants turn light, water and carbon dioxide into sugar."),
		node("n_3", "Momentum", "Momentum is mass times velocity."),
	];
	const search = createCandidateSearch(nodes);
	it("ranks by shared words and puts the best first", () => {
		const hits = findCandidates(search, { id: "p1", name: "Second law", statement: "The net force equals mass times acceleration.", aliases: [] });
		assert.equal(hits[0]!.id, "n_1");
		assert.ok(!hits.some((h) => h.id === "n_2"));
	});
	it("shows an alias only when its own words matched", () => {
		const hits = findCandidates(search, { id: "p1", name: "Law", statement: "Newton's second law holds.", aliases: [] });
		assert.deepEqual(hits[0]!.matchedAliases, ["Newton's second law"]);
	});
	it("gives at most five", () => {
		const many = Array.from({ length: 12 }, (_, i) => node(`n_${i}`, `Idea ${i}`, `Common words appear in idea ${i}.`));
		assert.equal(findCandidates(createCandidateSearch(many), { id: "p", name: "Idea", statement: "Common words appear.", aliases: [] }).length, 5);
	});
	it("returns nothing when the graph is empty", () => {
		assert.deepEqual(findCandidates(createCandidateSearch([]), { id: "p", name: "x", statement: "y", aliases: [] }), []);
	});
	it("builds the auditor's input from the findings and their candidates", () => {
		const text = auditorPrompt([{ id: "p1", name: "Second law", statement: "The net force equals mass times acceleration.", aliases: [] }], search);
		assert.match(text, /p1/);
		assert.match(text, /n_1/);
		assert.match(text, /Force is mass times acceleration/);
	});
});

describe("reading the auditor's verdicts", () => {
	it("keeps links to ids it was shown, and drops the rest", () => {
		const r = parseVerdicts({ links: [{ id: "p1", linkTo: "n_1" }, { id: "p2", linkTo: "n_zzz" }, { id: "p9", linkTo: "n_1" }] }, new Set(["p1", "p2"]), new Set(["n_1"]));
		assert.deepEqual(r.links, [{ id: "p1", linkTo: "n_1" }]);
	});
	it("takes nothing from a bad answer", () => {
		assert.deepEqual(parseVerdicts("nonsense", new Set(), new Set()).links, []);
		assert.deepEqual(parseVerdicts({ links: "[]" }, new Set(), new Set()).links, []);
	});
});

describe("graph settings", () => {
	it("fills the defaults and clamps what is out of range", () => {
		assert.deepEqual(sanitizeGraphSettings({}), { enabled: true, graphTools: true, extractionTokens: 4096 });
		assert.equal(sanitizeGraphSettings({ extractionTokens: 10 }).extractionTokens, EXTRACTION_TOKENS_FLOOR);
		assert.equal(sanitizeGraphSettings({ enabled: false, graphTools: false }).graphTools, false);
		assert.equal(sanitizeGraphSettings({ enabled: "yes" }).enabled, true);
	});
});
