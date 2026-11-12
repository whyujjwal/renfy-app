import { and, eq } from "drizzle-orm";
import { afterEach, describe, expect, it } from "vitest";
import type { DesignView } from "@renfy/core/contract";
import { aiUsage, chats, jobs, sectionProgress, sectionReviews, trackDesigns, tracks } from "@renfy/db";
import type { AnthropicLike } from "../src/lib/deps.ts";
import { recordUsage } from "../src/services/metering.ts";
import { runJobsOnce, stopJobRunner } from "../src/services/jobs.ts";
import { courseViewFor } from "../src/services/learner.ts";
import { simulatedPlan } from "../src/services/designs.ts";
import { makeTestApp, type SignedUp, type TestApp } from "./helpers.ts";

afterEach(() => stopJobRunner());

const FAST = { simulatedDelayMs: 0 };
const BODY = { goal: "Linear algebra for machine learning", hoursPerWeek: 5 };

const post = (t: TestApp, path: string, me: SignedUp, json?: unknown) => t.request(path, { method: "POST", headers: me.headers, ...(json !== undefined ? { json } : {}) });
const get = (t: TestApp, path: string, me?: SignedUp) => t.request(path, { headers: me?.headers ?? {} });
const view = async (t: TestApp, me: SignedUp, id: string) => t.json<DesignView>(await get(t, `/api/v1/designs/${id}`, me));

// ----- a scripted fake of the Anthropic client

type Script = (params: Record<string, any>, call: number) => { content: any[]; stop_reason: string; usage?: Record<string, number> } | Error;

function fakeClient(script: Script) {
	const calls: Array<Record<string, any>> = [];
	const client: AnthropicLike = {
		messages: {
			create: async () => {
				throw new Error("not used");
			},
			stream(params: any) {
				// Keep a copy: the runner keeps appending to the same messages array.
				calls.push(JSON.parse(JSON.stringify(params)));
				const handlers: Array<(b: any) => void> = [];
				return {
					on(event: string, cb: (b: any) => void) {
						if (event === "contentBlock") handlers.push(cb);
					},
					async finalMessage() {
						const out = script(params, calls.length - 1);
						if (out instanceof Error) throw out;
						for (const b of out.content) handlers.forEach((h) => h(b));
						return { model: "claude-sonnet-5-5", usage: { input_tokens: 1000, output_tokens: 500 }, ...out };
					},
				};
			},
		},
	};
	return { client, calls };
}

const searched = (url: string) => [
	{ type: "server_tool_use", id: "srv1", name: "web_search", input: { query: "linear algebra open textbook" } },
	{ type: "web_search_tool_result", tool_use_id: "srv1", content: [{ type: "web_search_result", url, title: "Book" }] },
	{ type: "server_tool_use", id: "srv2", name: "web_fetch", input: { url } },
	{ type: "web_fetch_tool_result", tool_use_id: "srv2", content: { type: "web_fetch_result", url } },
];

function plan(url = "https://ocw.example.edu/la", titles = ["Vectors", "Matrices"]) {
	return {
		title: "Linear algebra",
		code: "LA",
		summary: "A short track on the core ideas.",
		materials: [{ id: "m1", title: "Open book", url, kind: "book", free: true, why: "It is free and clear." }],
		units: [
			{
				title: "Basics",
				sections: titles.map((title) => ({ title, minutes: 40, objectives: [`Explain ${title.toLowerCase()}`], materialId: "m1", where: "Chapter 1" })),
			},
		],
	};
}

const submit = (input: unknown, id = "tu1") => ({ type: "tool_use", id, name: "submit_course_plan", input });

async function waitingDesign(t: TestApp, me: SignedUp, body: unknown = BODY) {
	const res = await post(t, "/api/v1/designs", me, body);
	expect(res.status).toBe(200);
	return t.json<DesignView>(res);
}

describe("designs without an AI key (simulated)", () => {
	it("starts running, then becomes a readable plan, then an accepted track", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const started = await waitingDesign(t, me);
		expect(started.status).toBe("running");
		expect(started.plan).toBeNull();
		expect(started.input.goal).toBe(BODY.goal);

		expect(await runJobsOnce(t.deps, FAST)).toBe(1);
		const ready = await view(t, me, started.id);
		expect(ready.status).toBe("ready");
		expect(ready.plan?.chapters.length).toBe(2);
		expect(ready.minutes).toBeGreaterThan(0);
		expect(ready.weeks).toBe(1);
		expect(ready.activity.length).toBeGreaterThanOrEqual(3);
		expect(ready.activity[0]!.text).toMatch(/Reading/);
		expect(ready.error).toBeNull();

		const acc = await post(t, `/api/v1/designs/${started.id}/accept`, me);
		expect(acc.status).toBe(200);
		const { trackId } = await t.json<{ trackId: string }>(acc);
		const [row] = await t.db.select().from(tracks).where(eq(tracks.id, trackId));
		expect(row?.origin).toBe("designed");
		expect(row?.userId).toBe(me.userId);
		const open = await courseViewFor(t.db, me.userId, trackId, t.deps.now!());
		expect(open?.chapters.flatMap((c) => c.sections)).toHaveLength(6);

		const again = await t.json<{ trackId: string }>(await post(t, `/api/v1/designs/${started.id}/accept`, me));
		expect(again.trackId).toBe(trackId);
		expect(await t.db.select().from(tracks).where(eq(tracks.userId, me.userId))).toHaveLength(1);
		expect((await view(t, me, started.id)).status).toBe("accepted");
	});

	it("builds a valid plan from any goal text", () => {
		for (const goal of ["Go", "Learn the Rust programming language, step by step, from nothing at all to a small real project", "!!! ???"]) {
			const p = simulatedPlan({ goal });
			expect(p.title.length).toBeGreaterThanOrEqual(3);
			expect(p.code).toMatch(/^[A-Za-z0-9]{2,8}$/);
		}
	});

	it("will not accept a plan that is still being made", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const d = await waitingDesign(t, me);
		expect((await post(t, `/api/v1/designs/${d.id}/accept`, me)).status).toBe(409);
		expect((await post(t, `/api/v1/designs/${d.id}/revise`, me, { feedback: "More practice" })).status).toBe(409);
	});

	it("allows one plan at a time", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		await waitingDesign(t, me);
		expect((await post(t, "/api/v1/designs", me, BODY)).status).toBe(409);
	});

	it("revising starts a new run with the feedback and keeps the old plan until the new one is ready", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const d = await waitingDesign(t, me);
		await runJobsOnce(t.deps, FAST);
		const res = await post(t, `/api/v1/designs/${d.id}/revise`, me, { feedback: "More practice please" });
		const running = await t.json<DesignView>(res);
		expect(running.status).toBe("running");
		expect(running.activity).toEqual([]);
		expect((await t.db.select().from(trackDesigns).where(eq(trackDesigns.id, d.id)))[0]!.feedback).toBe("More practice please");
		await runJobsOnce(t.deps, FAST);
		expect((await view(t, me, d.id)).status).toBe("ready");
	});
});

describe("designs with a model", () => {
	it("researches, checks links, meters the calls and saves the plan", async () => {
		const url = "https://ocw.example.edu/la";
		const { client, calls } = fakeClient(() => ({ stop_reason: "tool_use", content: [...searched(url), submit(plan(url))] }));
		const t = await makeTestApp({ anthropic: client });
		const me = await t.signUp();
		const d = await waitingDesign(t, me);
		await runJobsOnce(t.deps);
		const v = await view(t, me, d.id);
		expect(v.status).toBe("ready");
		expect(v.plan?.title).toBe("Linear algebra");
		expect(v.activity.map((a) => a.text)).toEqual(
			expect.arrayContaining(["Searching for linear algebra open textbook", "Reading ocw.example.edu", "The plan is ready to read"]),
		);

		expect(calls).toHaveLength(1);
		const tools = calls[0]!.tools as Array<{ type?: string; name: string; eager_input_streaming?: boolean }>;
		expect(tools.map((x) => x.type ?? x.name)).toEqual(["web_search_20260209", "web_fetch_20260209", "submit_course_plan"]);
		expect(tools[2]!.eager_input_streaming).toBe(true);
		expect(calls[0]!.model).toBe(t.env.TUTOR_MODEL);

		const usage = await t.db.select().from(aiUsage).where(eq(aiUsage.userId, me.userId));
		expect(usage).toHaveLength(1);
		expect(usage[0]!.work).toBe("design");
		expect(usage[0]!.usd).toBeGreaterThan(0);
	});

	it("sends a plan with a link nobody opened back to the model, once, then accepts the fix", async () => {
		const seenUrl = "https://ocw.example.edu/la";
		const { client, calls } = fakeClient((_p, call) => {
			if (call === 0) return { stop_reason: "tool_use", content: [...searched(seenUrl), submit(plan("https://made-up.example.com/book"))] };
			return { stop_reason: "tool_use", content: [submit(plan(seenUrl), "tu2")] };
		});
		const t = await makeTestApp({ anthropic: client });
		const me = await t.signUp();
		const d = await waitingDesign(t, me);
		await runJobsOnce(t.deps);
		expect((await view(t, me, d.id)).status).toBe("ready");
		expect(calls).toHaveLength(2);
		const last = calls[1]!.messages.at(-1);
		expect(last.role).toBe("user");
		expect(last.content[0].is_error).toBe(true);
		expect(last.content[0].content).toMatch(/never returned by web_search/);
		expect((await t.db.select().from(aiUsage).where(eq(aiUsage.userId, me.userId)))).toHaveLength(2);
	});

	it("gives a calm error when the model never submits, after at most 24 calls", async () => {
		const { client, calls } = fakeClient(() => ({ stop_reason: "end_turn", content: [{ type: "text", text: "Here you go." }] }));
		const t = await makeTestApp({ anthropic: client });
		const me = await t.signUp();
		const d = await waitingDesign(t, me);
		await runJobsOnce(t.deps); // attempt 1 fails, job goes back to the queue
		expect((await view(t, me, d.id)).status).toBe("running");
		await runJobsOnce(t.deps); // attempt 2 is the last
		const v = await view(t, me, d.id);
		expect(v.status).toBe("error");
		expect(v.error).toMatch(/couldn't build a plan/);
		expect(calls.length).toBe(48);
		const [job] = await t.db.select().from(jobs);
		expect(job!.status).toBe("error");
		expect(job!.attempts).toBe(2);
	});

	it("retries once when a call fails, and then succeeds", async () => {
		const url = "https://ocw.example.edu/la";
		const { client } = fakeClient((_p, call) => (call === 0 ? new Error("fetch failed") : { stop_reason: "tool_use", content: [...searched(url), submit(plan(url))] }));
		const t = await makeTestApp({ anthropic: client });
		const me = await t.signUp();
		const d = await waitingDesign(t, me);
		await runJobsOnce(t.deps);
		expect((await view(t, me, d.id)).status).toBe("running");
		await runJobsOnce(t.deps);
		expect((await view(t, me, d.id)).status).toBe("ready");
	});

	it("does not bring a cancelled plan back", async () => {
		const url = "https://ocw.example.edu/la";
		let t!: TestApp;
		let me!: SignedUp;
		let id = "";
		const { client } = fakeClient(() => ({ stop_reason: "tool_use", content: [...searched(url), submit(plan(url))] }));
		// Cancel from inside the call, as a learner tapping Cancel while the model works.
		const original = client.messages.stream.bind(client.messages);
		client.messages.stream = (params: any) => {
			const s = original(params);
			const finalMessage = s.finalMessage.bind(s);
			s.finalMessage = async () => {
				const r = await finalMessage();
				await t.request(`/api/v1/designs/${id}`, { method: "DELETE", headers: me.headers });
				return r;
			};
			return s;
		};
		t = await makeTestApp({ anthropic: client });
		me = await t.signUp();
		id = (await waitingDesign(t, me)).id;
		await runJobsOnce(t.deps);
		const v = await view(t, me, id);
		expect(v.status).toBe("cancelled");
		expect(v.plan).toBeNull();
	});

	it("refuses to start with the calm notice when the budget is used, before any model call", async () => {
		const { client, calls } = fakeClient(() => ({ stop_reason: "end_turn", content: [] }));
		const t = await makeTestApp({ anthropic: client });
		const me = await t.signUp();
		await recordUsage(t.db, { userId: me.userId, work: "turn", model: "claude-sonnet-5-5", usage: { output_tokens: 10_000_000 }, ownKey: false, now: t.deps.now!() });
		const res = await post(t, "/api/v1/designs", me, BODY);
		expect(res.status).toBe(402);
		const body = await t.json<{ error: string; notice: { title: string } }>(res);
		expect(body.notice.title).toBeTruthy();
		expect(body.error).toBe(body.notice.title);
		expect(calls).toHaveLength(0);
		expect(await t.db.select().from(trackDesigns)).toHaveLength(0);
	});

	it("replaces a track's plan in place and carries progress to the sections that stayed", async () => {
		const url = "https://ocw.example.edu/la";
		const { client, calls } = fakeClient(() => ({
			stop_reason: "tool_use",
			content: [...searched(url), submit(plan(url, ["Vectors", "Eigenvalues"]))],
		}));
		const t = await makeTestApp({ anthropic: client });
		const me = await t.signUp();
		const trackId = "la-1234";
		const old = {
			id: "x",
			code: "LA",
			title: "Linear algebra",
			origin: "designed",
			materials: [{ id: "m1", title: "Open book", url, kind: "book", free: true }],
			sections: ["Vectors", "Matrices"].map((title, i) => ({ id: `1.${i + 1}`, chapter: 1, chapterTitle: "Basics", title, isIntro: false, words: 0, minutes: 40, materialId: "m1" })),
		};
		await t.db.insert(tracks).values({ id: trackId, userId: me.userId, code: "LA", title: "Linear algebra", origin: "designed", definition: old });
		await t.db.insert(sectionProgress).values([
			{ userId: me.userId, trackId, sectionKey: "1.1", done: true, doneAt: new Date(), takeaway: "Vectors have direction" },
			{ userId: me.userId, trackId, sectionKey: "1.2", done: true, doneAt: new Date() },
		]);
		await t.db.insert(sectionReviews).values({ id: "r1", userId: me.userId, trackId, sectionKey: "1.2" });
		await t.db.insert(chats).values([
			{ id: "c1", userId: me.userId, trackId, sectionKey: "1.1", purpose: "lesson", agent: "teacher", title: "Lesson" },
			{ id: "c2", userId: me.userId, trackId, sectionKey: "1.2", purpose: "lesson", agent: "teacher", title: "Lesson 2" },
		]);

		const d = await waitingDesign(t, me, { goal: "Add eigenvalues instead of matrices", reviseTrackId: trackId });
		await runJobsOnce(t.deps);
		expect(calls[0]!.messages[0].content).toMatch(/Here is the plan you made earlier/);
		expect(calls[0]!.messages[0].content).toMatch(/Add eigenvalues instead of matrices/);
		expect((await view(t, me, d.id)).status).toBe("ready");

		const { trackId: got } = await t.json<{ trackId: string }>(await post(t, `/api/v1/designs/${d.id}/accept`, me));
		expect(got).toBe(trackId);
		expect(await t.db.select().from(tracks).where(eq(tracks.userId, me.userId))).toHaveLength(1);
		const prog = await t.db.select().from(sectionProgress).where(eq(sectionProgress.trackId, trackId));
		expect(prog.map((p) => p.sectionKey)).toEqual(["1.1"]);
		expect(prog[0]!.takeaway).toBe("Vectors have direction");
		expect(await t.db.select().from(sectionReviews).where(eq(sectionReviews.trackId, trackId))).toHaveLength(0);
		const [c2] = await t.db.select().from(chats).where(eq(chats.id, "c2"));
		expect(c2!.trackId).toBeNull();
		const [c1] = await t.db.select().from(chats).where(and(eq(chats.id, "c1")));
		expect(c1!.trackId).toBe(trackId);
	});
});

describe("designs: access and validation", () => {
	it("answers 401 when signed out", async () => {
		const t = await makeTestApp();
		expect((await get(t, "/api/v1/designs/abc")).status).toBe(401);
		expect((await t.request("/api/v1/designs", { method: "POST", json: BODY })).status).toBe(401);
	});

	it("answers 400 for a bad body", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		expect((await post(t, "/api/v1/designs", me, { goal: "x" })).status).toBe(400);
		expect((await post(t, "/api/v1/designs", me, {})).status).toBe(400);
		const d = await waitingDesign(t, me);
		await runJobsOnce(t.deps, FAST);
		expect((await post(t, `/api/v1/designs/${d.id}/revise`, me, { feedback: "" })).status).toBe(400);
	});

	it("shows another learner's design as not found, for every endpoint", async () => {
		const t = await makeTestApp();
		const a = await t.signUp();
		const b = await t.signUp();
		const d = await waitingDesign(t, a);
		await runJobsOnce(t.deps, FAST);
		expect((await get(t, `/api/v1/designs/${d.id}`, b)).status).toBe(404);
		expect((await post(t, `/api/v1/designs/${d.id}/revise`, b, { feedback: "Change it" })).status).toBe(404);
		expect((await post(t, `/api/v1/designs/${d.id}/accept`, b)).status).toBe(404);
		expect((await t.request(`/api/v1/designs/${d.id}`, { method: "DELETE", headers: b.headers })).status).toBe(404);
		expect((await view(t, a, d.id)).status).toBe("ready");
		expect(await t.db.select().from(tracks).where(eq(tracks.userId, b.userId))).toHaveLength(0);
	});

	it("will not revise someone else's track", async () => {
		const t = await makeTestApp();
		const a = await t.signUp();
		const b = await t.signUp();
		await t.db.insert(tracks).values({ id: "t-a", userId: a.userId, code: "AA", title: "A", origin: "designed", definition: {} });
		expect((await post(t, "/api/v1/designs", b, { ...BODY, reviseTrackId: "t-a" })).status).toBe(404);
	});

	it("cancel works on a running or ready plan and is quiet when repeated", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const d = await waitingDesign(t, me);
		const del = await t.request(`/api/v1/designs/${d.id}`, { method: "DELETE", headers: me.headers });
		expect(await t.json(del)).toEqual({ ok: true });
		expect((await view(t, me, d.id)).status).toBe("cancelled");
		expect(await runJobsOnce(t.deps, FAST)).toBe(0);
		expect((await t.request(`/api/v1/designs/${d.id}`, { method: "DELETE", headers: me.headers })).status).toBe(200);
		expect((await post(t, "/api/v1/designs", me, BODY)).status).toBe(200);
	});
});
