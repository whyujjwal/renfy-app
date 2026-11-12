/**
 * Renfy Connect, server side: pairing, the Postgres relay between a requester and a
 * learner's computer, presence, scoping, limits, and the budget rule.
 *
 * A "fake companion" here is just HTTP calls with a device token, like the real program.
 */
import { createHash } from "node:crypto";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import type { ConnectDeviceView, ConnectEvent, ConnectModelRequest, CreatedConnectDevice } from "@renfy/core/connect";
import { aiUsage, connectDevices, connectEvents, connectJobs } from "@renfy/db";
import { cleanupConnect, runViaConnect } from "../src/services/connect.ts";
import { makeTestApp, type SignedUp, type TestApp } from "./helpers.ts";

const REPORT = [{ id: "chatgpt", label: "ChatGPT", models: [{ id: "gpt-5", name: "GPT-5" }] }];
const REQUEST: ConnectModelRequest = {
	provider: "chatgpt",
	model: "gpt-5",
	system: "You are a tutor.",
	messages: [{ role: "user", content: [{ type: "text", text: "Hello" }] }],
	tools: [],
	maxTokens: 500,
};

async function pair(t: TestApp, me: SignedUp, name = "Laptop") {
	const res = await t.request("/api/v1/connect/devices", { method: "POST", headers: me.headers, json: { name } });
	expect(res.status).toBe(201);
	return t.json<CreatedConnectDevice>(res);
}

const bearer = (token: string) => ({ authorization: `Bearer ${token}` });

function poll(t: TestApp, token: string, body: unknown = { providers: REPORT, waitSeconds: 0 }) {
	return t.request("/api/v1/connect/poll", { method: "POST", headers: bearer(token), json: body });
}

function post(t: TestApp, token: string, jobId: string, events: Array<{ seq: number; event: ConnectEvent }>) {
	return t.request(`/api/v1/connect/jobs/${jobId}/events`, { method: "POST", headers: bearer(token), json: { events } });
}

async function collect(gen: AsyncIterable<ConnectEvent>): Promise<ConnectEvent[]> {
	const out: ConnectEvent[] = [];
	for await (const ev of gen) out.push(ev);
	return out;
}

const FAST = { pollMs: 10 };

describe("pairing", () => {
	it("shows a token once and keeps only its hash", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const created = await pair(t, me);
		expect(created.token).toMatch(/^rcn_[A-Za-z0-9_-]{30,}$/);
		expect(created.device.name).toBe("Laptop");

		const rows = await t.db.select().from(connectDevices);
		expect(rows).toHaveLength(1);
		expect(rows[0]!.tokenHash).toBe(createHash("sha256").update(created.token).digest("hex"));
		expect(JSON.stringify(rows[0])).not.toContain(created.token);

		const list = await t.json<ConnectDeviceView[]>(await t.request("/api/v1/connect/devices", { headers: me.headers }));
		expect(list).toHaveLength(1);
		expect(JSON.stringify(list)).not.toContain(created.token);
		expect(JSON.stringify(list)).not.toContain(rows[0]!.tokenHash);
		expect(list[0]).toMatchObject({ name: "Laptop", online: false, lastUsedAt: null, providers: [] });
	});

	it("needs a signed-in learner and a name", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		expect((await t.request("/api/v1/connect/devices")).status).toBe(401);
		expect((await t.request("/api/v1/connect/devices", { method: "POST", json: { name: "x" } })).status).toBe(401);
		const empty = await t.request("/api/v1/connect/devices", { method: "POST", headers: me.headers, json: { name: "  " } });
		expect(empty.status).toBe(400);
	});

	it("allows a few computers, not unlimited", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		for (let i = 0; i < 5; i++) await pair(t, me, `Computer ${i}`);
		const sixth = await t.request("/api/v1/connect/devices", { method: "POST", headers: me.headers, json: { name: "One more" } });
		expect(sixth.status).toBe(409);
		expect((await t.json<{ error: string }>(sixth)).error).toMatch(/remove one/i);
	});

	it("revokes a computer: its token stops working at once", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const { device, token } = await pair(t, me);
		expect((await poll(t, token)).status).toBe(204);
		const res = await t.request(`/api/v1/connect/devices/${device.id}`, { method: "DELETE", headers: me.headers });
		expect(res.status).toBe(200);
		expect((await poll(t, token)).status).toBe(401);
		const list = await t.json<ConnectDeviceView[]>(await t.request("/api/v1/connect/devices", { headers: me.headers }));
		expect(list).toHaveLength(0);
	});

	it("never lets one learner revoke or see another learner's computer", async () => {
		const t = await makeTestApp();
		const a = await t.signUp();
		const b = await t.signUp();
		const { device } = await pair(t, a);
		expect((await t.request(`/api/v1/connect/devices/${device.id}`, { method: "DELETE", headers: b.headers })).status).toBe(404);
		expect(await t.json<ConnectDeviceView[]>(await t.request("/api/v1/connect/devices", { headers: b.headers }))).toHaveLength(0);
		expect(await t.db.select().from(connectDevices).where(eq(connectDevices.id, device.id))).toHaveLength(1);
	});
});

describe("the computer's side", () => {
	it("refuses a missing, wrong or learner-session credential", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		expect((await t.request("/api/v1/connect/poll", { method: "POST", json: { providers: [] } })).status).toBe(401);
		expect((await poll(t, "rcn_not-a-real-token")).status).toBe(401);
		// A learner's own browser session is not a device token.
		expect((await t.request("/api/v1/connect/poll", { method: "POST", headers: me.headers, json: { providers: [], waitSeconds: 0 } })).status).toBe(401);
	});

	it("refuses a malformed poll", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const { token } = await pair(t, me);
		expect((await poll(t, token, { providers: [{ id: "bash", label: "Bash", models: [] }] })).status).toBe(400);
		expect((await poll(t, token, { providers: [], waitSeconds: 99 })).status).toBe(400);
		expect((await poll(t, token, { providers: [], extra: 1 })).status).toBe(400);
	});

	it("stays online but is handed no work while it says it is busy", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const { token } = await pair(t, me);
		await poll(t, token);
		const run = collect(runViaConnect(t.deps, me.userId, REQUEST, { ...FAST, pickupTimeoutMs: 2000 }));
		await new Promise((r) => setTimeout(r, 50));
		expect((await poll(t, token, { providers: REPORT, busy: true })).status).toBe(204);
		const res = await poll(t, token);
		expect(res.status).toBe(200);
		const job = await t.json<{ jobId: string }>(res);
		await post(t, token, job.jobId, [{ seq: 0, event: { type: "stop", reason: "end_turn" } }]);
		await run;
	});

	it("is online for 60 seconds after a poll, and reports its providers", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const { token } = await pair(t, me);
		expect((await poll(t, token)).status).toBe(204);
		const view = async () => (await t.json<ConnectDeviceView[]>(await t.request("/api/v1/connect/devices", { headers: me.headers })))[0]!;
		let v = await view();
		expect(v.online).toBe(true);
		expect(v.providers).toEqual(REPORT);
		expect(v.lastUsedAt).toBe("2026-03-10T12:00:00.000Z");
		t.setNow(new Date("2026-03-10T12:00:59Z"));
		expect((await view()).online).toBe(true);
		t.setNow(new Date("2026-03-10T12:01:01Z"));
		v = await view();
		expect(v.online).toBe(false);
		expect(v.providers).toEqual(REPORT);
	});
});

describe("the relay", () => {
	it("carries a request to the computer and its events back, in order", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const { token } = await pair(t, me);
		await poll(t, token);

		const run = collect(runViaConnect(t.deps, me.userId, REQUEST, FAST));
		// The computer polls (a different "instance" would work the same: only the database is shared).
		let job: { jobId: string; request: ConnectModelRequest } | null = null;
		for (let i = 0; i < 100 && !job; i++) {
			const res = await poll(t, token, { providers: REPORT, waitSeconds: 0 });
			if (res.status === 200) job = await t.json(res);
			else await new Promise((r) => setTimeout(r, 10));
		}
		expect(job).not.toBeNull();
		expect(job!.request).toEqual(REQUEST);

		const first = await post(t, token, job!.jobId, [
			{ seq: 0, event: { type: "text", text: "Hel" } },
			{ seq: 1, event: { type: "text", text: "lo" } },
		]);
		expect(await t.json(first)).toEqual({ ok: true, cancel: false });
		// A retry of the same batch changes nothing.
		await post(t, token, job!.jobId, [{ seq: 1, event: { type: "text", text: "lo" } }]);
		await post(t, token, job!.jobId, [
			{ seq: 2, event: { type: "tool_call", id: "tc1", name: "ask", input: { q: "?" } } },
			{ seq: 3, event: { type: "usage", inputTokens: 12, outputTokens: 7 } },
			{ seq: 4, event: { type: "stop", reason: "tool_use" } },
		]);

		const events = await run;
		expect(events).toEqual([
			{ type: "text", text: "Hel" },
			{ type: "text", text: "lo" },
			{ type: "tool_call", id: "tc1", name: "ask", input: { q: "?" } },
			{ type: "usage", inputTokens: 12, outputTokens: 7 },
			{ type: "stop", reason: "tool_use" },
		]);
		const [row] = await t.db.select().from(connectJobs);
		expect(row!.status).toBe("done");
		expect(await t.db.select().from(connectEvents)).toHaveLength(5);
	});

	it("says so at once when no computer is online or none offers the model", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		let events = await collect(runViaConnect(t.deps, me.userId, REQUEST, FAST));
		expect(events).toEqual([{ type: "error", message: expect.stringMatching(/not connected/i) }]);

		const { token } = await pair(t, me);
		await poll(t, token); // online, offers gpt-5 on chatgpt
		events = await collect(runViaConnect(t.deps, me.userId, { ...REQUEST, model: "gpt-9" }, FAST));
		expect(events[0]).toMatchObject({ type: "error", message: expect.stringMatching(/does not offer/i) });
		events = await collect(runViaConnect(t.deps, me.userId, { ...REQUEST, provider: "grok" }, FAST));
		expect(events[0]).toMatchObject({ type: "error" });
		expect(await t.db.select().from(connectJobs)).toHaveLength(0);
	});

	it("refuses anything that is not a well-formed model request, before it is queued", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const { token } = await pair(t, me);
		await poll(t, token);
		for (const bad of [{ ...REQUEST, command: "ls" }, { ...REQUEST, messages: [] }, { ...REQUEST, provider: "shell" }, "hello", null]) {
			const events = await collect(runViaConnect(t.deps, me.userId, bad as never, FAST));
			expect(events).toHaveLength(1);
			expect(events[0]!.type).toBe("error");
		}
		const huge = { ...REQUEST, messages: Array.from({ length: 6 }, () => ({ role: "user" as const, content: [{ type: "text" as const, text: "x".repeat(399_000) }] })) };
		expect((await collect(runViaConnect(t.deps, me.userId, huge, FAST)))[0]).toMatchObject({ type: "error", message: expect.stringMatching(/too large/i) });
		expect(await t.db.select().from(connectJobs)).toHaveLength(0);
	});

	it("gives a learner's request only to that learner's computers", async () => {
		const t = await makeTestApp();
		const a = await t.signUp();
		const b = await t.signUp();
		const da = await pair(t, a);
		const db = await pair(t, b);
		await poll(t, da.token);
		await poll(t, db.token);

		const run = collect(runViaConnect(t.deps, a.userId, REQUEST, { ...FAST, pickupTimeoutMs: 400 }));
		// B's computer polls repeatedly and never receives A's request.
		const seen: number[] = [];
		for (let i = 0; i < 20; i++) {
			seen.push((await poll(t, db.token)).status);
			await new Promise((r) => setTimeout(r, 10));
		}
		expect(seen.every((s) => s === 204)).toBe(true);
		// Only A's computer can take it.
		const res = await poll(t, da.token);
		expect(res.status).toBe(200);
		const job = await t.json<{ jobId: string }>(res);
		// B's token cannot post to A's job either.
		expect((await post(t, db.token, job.jobId, [{ seq: 0, event: { type: "text", text: "evil" } }])).status).toBe(404);
		await post(t, da.token, job.jobId, [{ seq: 0, event: { type: "stop", reason: "end_turn" } }]);
		expect(await run).toEqual([{ type: "stop", reason: "end_turn" }]);
	});

	it("only offers a computer the jobs for providers it reported", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const one = await pair(t, me, "One");
		const two = await pair(t, me, "Two");
		await poll(t, one.token);
		await poll(t, two.token, { providers: [{ id: "local", label: "Local", models: [{ id: "llama3", name: "Llama 3" }] }], waitSeconds: 0 });

		const run = collect(runViaConnect(t.deps, me.userId, { ...REQUEST, provider: "local", model: "llama3" }, { ...FAST, pickupTimeoutMs: 2000 }));
		await new Promise((r) => setTimeout(r, 50));
		expect((await poll(t, one.token)).status).toBe(204);
		const res = await poll(t, two.token, { providers: [{ id: "local", label: "Local", models: [{ id: "llama3", name: "Llama 3" }] }], waitSeconds: 0 });
		expect(res.status).toBe(200);
		const job = await t.json<{ jobId: string }>(res);
		await post(t, two.token, job.jobId, [{ seq: 0, event: { type: "stop", reason: "end_turn" } }]);
		await run;
	});

	it("hands a job to exactly one of two polling computers", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const one = await pair(t, me, "One");
		const two = await pair(t, me, "Two");
		await poll(t, one.token);
		await poll(t, two.token);
		const run = collect(runViaConnect(t.deps, me.userId, REQUEST, { ...FAST, pickupTimeoutMs: 2000 }));
		await new Promise((r) => setTimeout(r, 50));
		const results = await Promise.all([poll(t, one.token), poll(t, two.token)]);
		expect(results.map((r) => r.status).sort()).toEqual([200, 204]);
		const winner = results.find((r) => r.status === 200)!;
		const job = await t.json<{ jobId: string }>(winner);
		await post(t, results[0]!.status === 200 ? one.token : two.token, job.jobId, [{ seq: 0, event: { type: "stop", reason: "end_turn" } }]);
		await run;
	});

	it("gives up when no computer picks the request up", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const { token } = await pair(t, me);
		await poll(t, token);
		const events = await collect(runViaConnect(t.deps, me.userId, REQUEST, { ...FAST, pickupTimeoutMs: 50 }));
		expect(events).toEqual([{ type: "error", message: expect.stringMatching(/did not pick/i) }]);
		const [job] = await t.db.select().from(connectJobs);
		expect(job!.status).toBe("cancelled");
	});

	it("gives up when a computer goes quiet, and when the whole call takes too long", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const { token } = await pair(t, me);
		await poll(t, token);

		let run = collect(runViaConnect(t.deps, me.userId, REQUEST, { ...FAST, idleTimeoutMs: 80, totalTimeoutMs: 10_000 }));
		await new Promise((r) => setTimeout(r, 30));
		expect((await poll(t, token)).status).toBe(200); // claimed, then silence
		expect(await run).toEqual([{ type: "error", message: expect.stringMatching(/stopped answering/i) }]);

		run = collect(runViaConnect(t.deps, me.userId, REQUEST, { ...FAST, idleTimeoutMs: 10_000, totalTimeoutMs: 80 }));
		await new Promise((r) => setTimeout(r, 30));
		expect((await poll(t, token)).status).toBe(200);
		expect(await run).toEqual([{ type: "error", message: expect.stringMatching(/took too long/i) }]);
	});

	it("tells the computer to stop when the requester goes away", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const { token } = await pair(t, me);
		await poll(t, token);
		const ac = new AbortController();
		const run = collect(runViaConnect(t.deps, me.userId, REQUEST, { ...FAST, signal: ac.signal }));
		await new Promise((r) => setTimeout(r, 30));
		const job = await t.json<{ jobId: string }>(await poll(t, token));
		ac.abort();
		await run;
		const reply = await post(t, token, job.jobId, [{ seq: 0, event: { type: "text", text: "late" } }]);
		expect(await t.json(reply)).toEqual({ ok: true, cancel: true });
		expect((await t.db.select().from(connectJobs))[0]!.status).toBe("cancelled");
		expect(await t.db.select().from(connectEvents)).toHaveLength(0);
	});

	it("limits a learner's waiting requests", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const { token } = await pair(t, me);
		await poll(t, token);
		const acs = Array.from({ length: 8 }, () => new AbortController());
		const runs = acs.map((ac) => collect(runViaConnect(t.deps, me.userId, REQUEST, { ...FAST, signal: ac.signal })));
		await new Promise((r) => setTimeout(r, 100));
		const ninth = await collect(runViaConnect(t.deps, me.userId, REQUEST, FAST));
		expect(ninth).toEqual([{ type: "error", message: expect.stringMatching(/too many/i) }]);
		acs.forEach((ac) => ac.abort());
		await Promise.all(runs);
	});
});

describe("limits on what a computer posts", () => {
	async function claimed(t: TestApp) {
		const me = await t.signUp();
		const { token } = await pair(t, me);
		await poll(t, token);
		const ac = new AbortController();
		const run = collect(runViaConnect(t.deps, me.userId, REQUEST, { ...FAST, signal: ac.signal }));
		await new Promise((r) => setTimeout(r, 30));
		const job = await t.json<{ jobId: string }>(await poll(t, token));
		return { me, token, job, finish: async () => { ac.abort(); await run; } };
	}

	it("refuses unknown event types and oversized batches", async () => {
		const t = await makeTestApp();
		const { token, job, finish } = await claimed(t);
		const bad = await t.request(`/api/v1/connect/jobs/${job.jobId}/events`, { method: "POST", headers: bearer(token), json: { events: [{ seq: 0, event: { type: "exec", cmd: "ls" } }] } });
		expect(bad.status).toBe(400);
		const many = Array.from({ length: 101 }, (_, i) => ({ seq: i, event: { type: "text" as const, text: "x" } }));
		expect((await post(t, token, job.jobId, many)).status).toBe(400);
		const big = [{ seq: 0, event: { type: "text" as const, text: "x".repeat(60_000) } }, { seq: 1, event: { type: "text" as const, text: "x".repeat(60_000) } }, { seq: 2, event: { type: "text" as const, text: "x".repeat(60_000) } }, { seq: 3, event: { type: "text" as const, text: "x".repeat(60_000) } }, { seq: 4, event: { type: "text" as const, text: "x".repeat(60_000) } }];
		expect((await post(t, token, job.jobId, big)).status).toBe(413);
		await finish();
	});

	it("refuses events for a job that is not this computer's, or does not exist", async () => {
		const t = await makeTestApp();
		const { job, finish } = await claimed(t);
		const other = await t.signUp();
		const { token: otherToken } = await pair(t, other);
		expect((await post(t, otherToken, job.jobId, [{ seq: 0, event: { type: "stop", reason: "end_turn" } }])).status).toBe(404);
		expect((await post(t, otherToken, "nope", [{ seq: 0, event: { type: "stop", reason: "end_turn" } }])).status).toBe(404);
		await finish();
	});

	it("stops a job that streams too much", async () => {
		const t = await makeTestApp();
		const { token, job, finish } = await claimed(t);
		await t.db.update(connectJobs).set({ status: "claimed" }).where(eq(connectJobs.id, job.jobId));
		let status = 200;
		for (let i = 0; i < 80 && status === 200; i++) {
			const res = await post(t, token, job.jobId, [{ seq: i, event: { type: "text", text: "y".repeat(60_000) } }]);
			status = res.status;
		}
		expect(status).toBe(413);
		await finish();
	});
});

describe("rate limits and clean-up", () => {
	it("limits how often a computer may poll", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const { token } = await pair(t, me);
		let last = 204;
		for (let i = 0; i < 40 && last !== 429; i++) last = (await poll(t, token)).status;
		expect(last).toBe(429);
	});

	it("limits how fast a learner can create tokens", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		let last = 201;
		for (let i = 0; i < 30 && last !== 429; i++) {
			const res = await t.request("/api/v1/connect/devices", { method: "POST", headers: me.headers, json: { name: `c${i}` } });
			last = res.status;
			if (last === 409) {
				const list = await t.json<ConnectDeviceView[]>(await t.request("/api/v1/connect/devices", { headers: me.headers }));
				await t.request(`/api/v1/connect/devices/${list[0]!.id}`, { method: "DELETE", headers: me.headers });
			}
		}
		expect(last).toBe(429);
	});

	it("deletes old jobs and their events", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const old = new Date("2026-03-10T09:00:00Z");
		await t.db.insert(connectJobs).values([
			{ id: "old", userId: me.userId, provider: "chatgpt", model: "m", request: {}, status: "done", createdAt: old },
			{ id: "new", userId: me.userId, provider: "chatgpt", model: "m", request: {}, status: "queued", createdAt: new Date("2026-03-10T11:50:00Z") },
		]);
		await t.db.insert(connectEvents).values({ jobId: "old", seq: 0, event: { type: "stop", reason: "end_turn" } });
		const removed = await cleanupConnect(t.db, new Date("2026-03-10T12:00:00Z"));
		expect(removed).toBe(1);
		expect((await t.db.select().from(connectJobs)).map((j) => j.id)).toEqual(["new"]);
		expect(await t.db.select().from(connectEvents)).toHaveLength(0);
	});
});

describe("budget", () => {
	it("records usage as the learner's own and does not count it against Renfy's budget", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const { token } = await pair(t, me);
		await poll(t, token);
		const before = (await t.json<{ budget: unknown }>(await t.request("/api/v1/me", { headers: me.headers }))).budget;

		const run = collect(runViaConnect(t.deps, me.userId, REQUEST, { ...FAST, chatId: "chat-1", work: "turn" }));
		await new Promise((r) => setTimeout(r, 30));
		const job = await t.json<{ jobId: string }>(await poll(t, token));
		await post(t, token, job.jobId, [
			{ seq: 0, event: { type: "usage", inputTokens: 1_000_000, outputTokens: 1_000_000 } },
			{ seq: 1, event: { type: "stop", reason: "end_turn" } },
		]);
		await run;

		const rows = await t.db.select().from(aiUsage).where(eq(aiUsage.userId, me.userId));
		expect(rows).toHaveLength(1);
		expect(rows[0]).toMatchObject({ ownKey: true, usd: 0, inputTokens: 1_000_000, outputTokens: 1_000_000, model: "connect:chatgpt/gpt-5", chatId: "chat-1", work: "turn" });
		const after = (await t.json<{ budget: unknown }>(await t.request("/api/v1/me", { headers: me.headers }))).budget;
		expect(after).toEqual(before);
	});
});
