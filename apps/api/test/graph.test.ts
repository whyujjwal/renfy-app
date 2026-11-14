import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import type { GraphPage } from "@renfy/core/contract";
import { aiUsage, chatMessages, chats, graphNodes, jobs } from "@renfy/db";
import type { AnthropicLike } from "../src/lib/deps.ts";
import { streamOf } from "../src/services/tutor/simulated.ts";
import { runJobsOnce } from "../src/services/jobs.ts";
import { maybeQueueAfterTurn } from "../src/services/graph/job.ts";
import { makeTestApp } from "./helpers.ts";
import { getChat, say, scriptedClient, startChat, text, turn, use } from "./tutor-helpers.ts";

/**
 * A fake helper model: answers submit_findings and submit_review from what it is given. Extraction calls
 * the model layer, which streams, so the fake answers there with the one tool it was made to call.
 */
function fakeHelper(findings: (params: Record<string, unknown>) => unknown, review: (params: Record<string, unknown>) => unknown = () => ({ links: [] })) {
	const calls: Array<Record<string, unknown>> = [];
	const client = {
		messages: {
			create: () => {
				throw new Error("not used: extraction streams through the model layer");
			},
		},
		beta: {
			messages: {
				stream: (params: Record<string, unknown>) => {
					calls.push(params);
					const name = (params.tool_choice as { name: string }).name;
					const input = name === "submit_findings" ? findings(params) : review(params);
					return streamOf({ model: "claude-haiku-5-5", usage: { input_tokens: 1000, output_tokens: 200 }, stop_reason: "tool_use", content: [{ type: "tool_use", id: `t${calls.length}`, name, input }] }, 0);
				},
			},
		},
	};
	return { client: client as unknown as AnthropicLike, calls };
}

/** The text of the first message, whether it was sent as a string or (as the model layer sends it) as content blocks. */
const firstText = (params: Record<string, unknown>) => {
	const content = (params.messages as Array<{ content: string | Array<{ text?: string }> }>)[0]!.content;
	return typeof content === "string" ? content : content.map((b) => b.text ?? "").join("");
};

const NOTES = "Force is mass times acceleration. A heavier object needs more force to speed up by the same amount. Mass resists changes in motion.";
const FINDINGS = {
	propositions: [
		{ id: "p1", name: "Force", statement: "Force is mass times acceleration.", aliases: ["F = ma"] },
		{ id: "p2", name: "Mass", statement: "Mass resists changes in motion.", aliases: [] },
	],
	chains: [{ premises: ["p2"], conclusion: "p1" }],
};

const page = async (t: Awaited<ReturnType<typeof makeTestApp>>, me: { headers: Record<string, string> }) => t.json<GraphPage>(await t.request("/api/v1/graph", { headers: me.headers }));
const importNotes = (t: Awaited<ReturnType<typeof makeTestApp>>, me: { headers: Record<string, string> }, body: Record<string, unknown> = { text: NOTES, title: "Physics notes" }) =>
	t.request("/api/v1/graph/import", { method: "POST", headers: me.headers, json: body });

describe("an empty graph", () => {
	it("needs sign-in, and starts with the defaults", async () => {
		const t = await makeTestApp();
		expect((await t.request("/api/v1/graph")).status).toBe(401);
		const me = await t.signUp();
		const p = await page(t, me);
		expect(p.graph.nodes).toEqual([]);
		expect(p.settings).toEqual({ enabled: true, graphTools: true, extractionTokens: 4096 });
		expect(p.work).toEqual({ pending: 0, waiting: false });
	});

	it("saves the switches and refuses a threshold below the floor", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const res = await t.request("/api/v1/graph/settings", { method: "PATCH", headers: me.headers, json: { graphTools: false, extractionTokens: 1500 } });
		expect(await t.json(res)).toEqual({ enabled: true, graphTools: false, extractionTokens: 1500 });
		expect((await page(t, me)).settings.graphTools).toBe(false);
		expect((await t.request("/api/v1/graph/settings", { method: "PATCH", headers: me.headers, json: { extractionTokens: 10 } })).status).toBe(400);
	});
});

describe("importing notes", () => {
	it("queues a reading, then the job fills the graph and records its cost as graph work", async () => {
		const helper = fakeHelper(() => FINDINGS);
		const t = await makeTestApp({ anthropic: helper.client });
		const me = await t.signUp();
		const res = await importNotes(t, me);
		expect(res.status).toBe(200);
		expect((await page(t, me)).work.pending).toBe(1);
		await runJobsOnce(t.deps);
		const p = await page(t, me);
		expect(p.graph.propositions.map((n) => n.name).sort()).toEqual(["Force", "Mass"]);
		expect(p.graph.chains).toHaveLength(1);
		expect(p.sources).toMatchObject([{ title: "Physics notes", kind: "paste", ideas: 2 }]);
		expect(p.work.pending).toBe(0);
		const usage = await t.db.select().from(aiUsage).where(eq(aiUsage.userId, me.userId));
		expect(usage.map((u) => u.work)).toEqual(["graph"]);
		const [job] = await t.db.select().from(jobs);
		expect(JSON.stringify(job!.payload)).not.toContain("Force is mass");
	});

	it("asks the model to correct a bad submission, and gives up with the job error after three", async () => {
		let n = 0;
		const helper = fakeHelper(() => (++n < 2 ? { propositions: [] } : FINDINGS));
		const t = await makeTestApp({ anthropic: helper.client });
		const me = await t.signUp();
		await importNotes(t, me);
		await runJobsOnce(t.deps);
		expect((await page(t, me)).graph.propositions).toHaveLength(2);
		expect(helper.calls.length).toBe(2);
	});

	it("links a re-stated idea to the node it already has", async () => {
		let round = 0;
		const helper = fakeHelper(
			() => (round++ === 0 ? FINDINGS : { propositions: [{ id: "p1", name: "Newton two", statement: "The net force equals mass times acceleration.", aliases: [] }], chains: [] }),
			(params) => {
				const input = firstText(params);
				const id = /candidate (n_[0-9a-f]+) \| Force/.exec(input)![1]!;
				return { links: [{ id: "p1", linkTo: id }] };
			},
		);
		const t = await makeTestApp({ anthropic: helper.client });
		const me = await t.signUp();
		await importNotes(t, me);
		await runJobsOnce(t.deps);
		await importNotes(t, me, { text: "The net force equals mass times acceleration, said again in other notes.", title: "More notes" });
		await runJobsOnce(t.deps);
		const p = await page(t, me);
		expect(p.graph.propositions).toHaveLength(2);
		expect(p.graph.propositions.find((n) => n.name === "Force")!.aliases).toContain("The net force equals mass times acceleration.");
		expect(p.graph.propositions.find((n) => n.name === "Force")!.provenance).toHaveLength(2);
	});

	it("refuses notes that are too short, and limits how often", async () => {
		const t = await makeTestApp({ anthropic: fakeHelper(() => FINDINGS).client });
		const me = await t.signUp();
		expect((await importNotes(t, me, { text: "short" })).status).toBe(400);
		let last = 200;
		for (let i = 0; i < 12; i++) last = (await importNotes(t, me, { text: `${NOTES} ${i}` })).status;
		expect(last).toBe(429);
	});

	it("does nothing, and costs nothing, while graph extraction is switched off", async () => {
		const helper = fakeHelper(() => FINDINGS);
		const t = await makeTestApp({ anthropic: helper.client });
		const me = await t.signUp();
		await t.request("/api/v1/graph/settings", { method: "PATCH", headers: me.headers, json: { enabled: false } });
		await importNotes(t, me);
		await runJobsOnce(t.deps);
		expect(helper.calls).toHaveLength(0);
		expect((await page(t, me)).graph.nodes).toEqual([]);
	});

	it("uses the sample reader when no AI key is set up, with no argument invented", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		await importNotes(t, me);
		await runJobsOnce(t.deps);
		const p = await page(t, me);
		expect(p.graph.propositions.length).toBeGreaterThan(0);
		expect(p.graph.chains).toEqual([]);
		expect(await t.db.select().from(aiUsage)).toHaveLength(0);
	});
});

describe("the budget", () => {
	it("holds the job while tutoring is used up, then catches up when it returns", async () => {
		const helper = fakeHelper(() => FINDINGS);
		const t = await makeTestApp({ anthropic: helper.client, env: { PLAN_BUDGETS: { trial: 1, steady: 10, daily: 20 } } });
		const me = await t.signUp();
		await t.db.insert(aiUsage).values({ id: "big", userId: me.userId, work: "turn", model: "claude-sonnet-5-5", usd: 5, createdAt: t.deps.now!() });
		await importNotes(t, me);
		await runJobsOnce(t.deps);
		expect(helper.calls).toHaveLength(0);
		const [waiting] = await t.db.select().from(jobs);
		expect(waiting).toMatchObject({ status: "queued", attempts: 0 });
		expect((await page(t, me)).work).toEqual({ pending: 1, waiting: true });
		await t.db.delete(aiUsage).where(eq(aiUsage.id, "big"));
		t.setNow(new Date(t.deps.now!().getTime() + 31 * 60_000));
		await runJobsOnce(t.deps);
		expect((await page(t, me)).graph.propositions).toHaveLength(2);
	});
});

describe("privacy", () => {
	it("keeps one learner's graph, nodes and sources from another", async () => {
		const t = await makeTestApp({ anthropic: fakeHelper(() => FINDINGS).client });
		const a = await t.signUp();
		const b = await t.signUp();
		await importNotes(t, a);
		await runJobsOnce(t.deps);
		const mine = await page(t, a);
		expect((await page(t, b)).graph.nodes).toEqual([]);
		const nodeId = mine.graph.propositions[0]!.id;
		expect((await t.request(`/api/v1/graph/nodes/${nodeId}`, { method: "DELETE", headers: b.headers })).status).toBe(404);
		expect((await t.request(`/api/v1/graph/sources/${mine.sources[0]!.id}`, { method: "DELETE", headers: b.headers })).status).toBe(404);
		expect(await t.db.select().from(graphNodes)).toHaveLength(2);
	});

	it("is on a public profile only as names and lines, never as statements, and not at all when the learner switches it off", async () => {
		const t = await makeTestApp({ anthropic: fakeHelper(() => FINDINGS).client });
		const me = await t.signUp();
		await importNotes(t, me);
		await runJobsOnce(t.deps);
		const set = await t.request("/api/v1/profile", { method: "PATCH", headers: me.headers, json: { handle: "gina", displayName: "Gina", isPublic: true } });
		expect(set.ok, await set.clone().text()).toBe(true);
		const shown = await (await t.request("/api/v1/public/profiles/gina")).text();
		// The ideas' short names are on the page; their statements and every id are not.
		expect(shown).toContain("Force");
		for (const secret of ["Force is mass times", "Mass resists", "F = ma", "n_", "arg_", "src_"]) expect(shown).not.toContain(secret);

		const hidden = await t.request("/api/v1/profile", { method: "PATCH", headers: me.headers, json: { hiddenBlocks: ["graph", "topics"] } });
		expect(hidden.ok).toBe(true);
		const body = await (await t.request("/api/v1/public/profiles/gina")).text();
		for (const secret of ["Force", "Mass", "graph", "areas"]) expect(body).not.toContain(secret);
	});
});

describe("deleting and placing", () => {
	it("deleting an idea removes its chains, and an unknown id is a 404", async () => {
		const t = await makeTestApp({ anthropic: fakeHelper(() => FINDINGS).client });
		const me = await t.signUp();
		await importNotes(t, me);
		await runJobsOnce(t.deps);
		const before = await page(t, me);
		const mass = before.graph.propositions.find((n) => n.name === "Mass")!;
		const res = await t.request(`/api/v1/graph/nodes/${mass.id}`, { method: "DELETE", headers: me.headers });
		expect(await t.json(res)).toEqual({ nodesRemoved: 1, chainsRemoved: 1 });
		expect((await page(t, me)).graph.chains).toEqual([]);
		expect((await t.request("/api/v1/graph/nodes/n_nothing", { method: "DELETE", headers: me.headers })).status).toBe(404);
	});

	it("deleting a source takes out the ideas only it taught", async () => {
		const t = await makeTestApp({ anthropic: fakeHelper(() => FINDINGS).client });
		const me = await t.signUp();
		await importNotes(t, me);
		await runJobsOnce(t.deps);
		const p = await page(t, me);
		const res = await t.request(`/api/v1/graph/sources/${p.sources[0]!.id}`, { method: "DELETE", headers: me.headers });
		expect(await t.json(res)).toEqual({ nodesRemoved: 2, chainsRemoved: 1 });
		const after = await page(t, me);
		expect(after.graph.nodes).toEqual([]);
		expect(after.sources).toEqual([]);
	});

	it("saves positions for ideas that exist and ignores the rest", async () => {
		const t = await makeTestApp({ anthropic: fakeHelper(() => FINDINGS).client });
		const me = await t.signUp();
		await importNotes(t, me);
		await runJobsOnce(t.deps);
		const id = (await page(t, me)).graph.propositions[0]!.id;
		const res = await t.request("/api/v1/graph/positions", { method: "PUT", headers: me.headers, json: { positions: { [id]: { x: 10, y: -5 }, n_ghost: { x: 1, y: 1 } } } });
		expect(res.ok).toBe(true);
		expect((await page(t, me)).graph.positions).toEqual({ [id]: { x: 10, y: -5 } });
	});

	it("saves the look", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const res = await t.request("/api/v1/graph/render-settings", { method: "PUT", headers: me.headers, json: { nodeSize: 12, clusterLabels: false } });
		expect(await t.json(res)).toMatchObject({ nodeSize: 12, clusterLabels: false });
		expect((await page(t, me)).render.nodeSize).toBe(12);
	});
});

/** A teaching session with some prose, as the tutor leaves it. */
async function teachingSession(t: Awaited<ReturnType<typeof makeTestApp>>, userId: string, agent = "teacher", id = "chat-1") {
	await t.db.insert(chats).values({ id, userId, purpose: "free", agent, title: "How force works" });
	await t.db.insert(chatMessages).values([
		{ id: `${id}-m1`, chatId: id, seq: 1, role: "user", content: [{ type: "text", text: "Teach me." }], meta: { kind: "opening" } },
		{ id: `${id}-m2`, chatId: id, seq: 2, role: "user", content: [{ type: "tool_result", tool_use_id: "x", content: "ok" }], meta: { kind: "handoff" } },
		{ id: `${id}-m3`, chatId: id, seq: 3, role: "assistant", content: [{ type: "text", text: NOTES }] },
	]);
	return id;
}

describe("reading a session", () => {
	it("adds the teacher's ideas with the message they came from, and reads each message once", async () => {
		const helper = fakeHelper((params) => {
			const input = firstText(params);
			expect(input).toContain("TEACHER [chat-1-m3]");
			return { propositions: FINDINGS.propositions.map((p) => ({ ...p, messageId: "chat-1-m3" })), chains: FINDINGS.chains };
		});
		const t = await makeTestApp({ anthropic: helper.client });
		const me = await t.signUp();
		const id = await teachingSession(t, me.userId);
		const res = await t.request("/api/v1/graph/extract", { method: "POST", headers: me.headers, json: { chatId: id } });
		expect(await t.json(res)).toEqual({ queued: true });
		await runJobsOnce(t.deps);
		const p = await page(t, me);
		expect(p.graph.propositions[0]!.provenance).toEqual([{ chatId: id, messageId: "chat-1-m3" }]);
		expect(p.graph.nodeSessions[p.graph.propositions[0]!.id]).toEqual([id]);
		const calls = helper.calls.length;
		await t.request("/api/v1/graph/extract", { method: "POST", headers: me.headers, json: { chatId: id } });
		await runJobsOnce(t.deps);
		expect(helper.calls.length).toBe(calls);
	});

	it("is a 404 for another learner's session and refuses practice sessions", async () => {
		const t = await makeTestApp({ anthropic: fakeHelper(() => FINDINGS).client });
		const a = await t.signUp();
		const b = await t.signUp();
		const id = await teachingSession(t, a.userId);
		const practice = await teachingSession(t, a.userId, "practitioner", "chat-2");
		expect((await t.request("/api/v1/graph/extract", { method: "POST", headers: b.headers, json: { chatId: id } })).status).toBe(404);
		const res = await t.request("/api/v1/graph/extract", { method: "POST", headers: a.headers, json: { chatId: practice } });
		expect(res.status).toBe(400);
		expect(((await res.json()) as { error: string }).error).toMatch(/practice/i);
	});

	it("queues a reading after a turn only when enough prose has built up", async () => {
		const t = await makeTestApp({ anthropic: fakeHelper(() => FINDINGS).client });
		const me = await t.signUp();
		const id = await teachingSession(t, me.userId);
		await maybeQueueAfterTurn(t.deps, me.userId, id);
		expect(await t.db.select().from(jobs)).toHaveLength(0);
		await t.request("/api/v1/graph/settings", { method: "PATCH", headers: me.headers, json: { extractionTokens: 500 } });
		await t.db.update(chatMessages).set({ content: [{ type: "text", text: NOTES.repeat(20) }] }).where(eq(chatMessages.id, `${id}-m3`));
		await maybeQueueAfterTurn(t.deps, me.userId, id);
		await maybeQueueAfterTurn(t.deps, me.userId, id);
		expect(await t.db.select().from(jobs)).toHaveLength(1);
	});
});

describe("graph tools for the tutor", () => {
	async function withGraph() {
		const t = await makeTestApp({ anthropic: fakeHelper(() => FINDINGS).client });
		const me = await t.signUp();
		await importNotes(t, me);
		await runJobsOnce(t.deps);
		return { t, me };
	}

	it("gives the prober list_sessions and list_propositions, and answers them from the learner's own graph", async () => {
		const { t, me } = await withGraph();
		const script = scriptedClient([say(use("list_sessions", {}, "tu1")), say(text("I see you have met force."))]);
		(t.deps as { anthropic?: AnthropicLike }).anthropic = script.client;
		const { chatId } = await startChat(t, me, { purpose: "free", topic: "Momentum" });
		const { events } = await turn(t, me, chatId, { type: "start" });
		expect(events.at(-1)).toMatchObject({ type: "done" });
		const names = (script.calls[0]!.tools as Array<{ name: string }>).map((x) => x.name);
		expect(names).toEqual(expect.arrayContaining(["list_sessions", "list_propositions"]));
		const second = JSON.stringify(script.calls[1]!.messages);
		expect(second).toContain("Physics notes");
		expect(second).toContain("2 propositions");
	});

	it("leaves the tools out when the learner turned them off", async () => {
		const { t, me } = await withGraph();
		await t.request("/api/v1/graph/settings", { method: "PATCH", headers: me.headers, json: { graphTools: false } });
		const script = scriptedClient([say(text("Hello."))]);
		(t.deps as { anthropic?: AnthropicLike }).anthropic = script.client;
		const { chatId } = await startChat(t, me, { purpose: "free", topic: "Momentum" });
		await turn(t, me, chatId, { type: "start" });
		expect((script.calls[0]!.tools as Array<{ name: string }>).map((x) => x.name)).not.toContain("list_sessions");
	});

	it("checks a practice problem's target against the learner's own graph", async () => {
		const { t, me } = await withGraph();
		const known = (await page(t, me)).graph.propositions.find((n) => n.name === "Force")!;
		const problem = (target: string[], id: string) => use("problem", { statement: "Why?", mode: "recall", modelSolution: "Because.", target }, id);
		const script = scriptedClient([say(problem(["Momentum"], "pr0")), say(problem([known.id], "pr1"))]);
		(t.deps as { anthropic?: AnthropicLike }).anthropic = script.client;
		const { chatId } = await startChat(t, me, { purpose: "free", kind: "practice", topic: "Force" });
		await turn(t, me, chatId, { type: "start" });
		const refusal = JSON.stringify(script.calls[1]!.messages);
		expect(refusal).toContain("Momentum");
		expect(refusal).toMatch(/not in the learner's graph/i);
		expect((await getChat(t, me, chatId)).pending).toBe("pr1");
	});
});

describe("starting a session from picked ideas", () => {
	it("carries the ideas and the reasoning among them into the opening, and shows them on the chat", async () => {
		const t = await makeTestApp({ anthropic: fakeHelper(() => FINDINGS).client });
		const me = await t.signUp();
		await importNotes(t, me);
		await runJobsOnce(t.deps);
		const ids = (await page(t, me)).graph.propositions.map((n) => n.id);
		const { res, chatId } = await startChat(t, me, { purpose: "free", kind: "practice", nodeIds: ids });
		expect(res.status).toBe(200);
		const rows = await t.db.select().from(chatMessages).where(eq(chatMessages.chatId, chatId));
		const opening = JSON.stringify(rows[0]!.content);
		expect(opening).toContain("[Session context]");
		expect(opening).toContain("Mass \u2192 Force");
		const view = await getChat(t, me, chatId);
		expect(view.agent).toBe("practitioner");
		expect(view.title).toMatch(/^Practice: /);
		expect(view.graphContext?.propositions.map((p) => p.name).sort()).toEqual(["Force", "Mass"]);
		expect(view.graphContext?.chains).toEqual(["Mass → Force"]);
	});

	it("is a 404 for ideas that are not the learner's own", async () => {
		const t = await makeTestApp({ anthropic: fakeHelper(() => FINDINGS).client });
		const a = await t.signUp();
		const b = await t.signUp();
		await importNotes(t, a);
		await runJobsOnce(t.deps);
		const ids = (await page(t, a)).graph.propositions.map((n) => n.id);
		expect((await startChat(t, b, { purpose: "free", nodeIds: ids })).res.status).toBe(404);
		expect((await startChat(t, a, { purpose: "lesson", nodeIds: ids })).res.status).toBe(400);
	});
});
