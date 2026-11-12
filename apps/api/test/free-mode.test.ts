import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import type { AdminOverview, AdminUserRow } from "@renfy/core/contract";
import type { ChatModelView, ConnectionsView, ConnectionView } from "@renfy/core/connections";
import { chats, subscriptions, user } from "@renfy/db";
import { loadEnv } from "../src/env.ts";
import { admit, entitlement } from "../src/services/budget.ts";
import { recordUsage } from "../src/services/metering.ts";
import { makeTestApp, type TestApp } from "./helpers.ts";

const T0 = new Date("2026-03-10T12:00:00Z");
const minutes = (n: number) => new Date(T0.getTime() + n * 60_000);
const FREE = { PRICING: false } as const;

async function spend(t: TestApp, userId: string, usd: number, at: Date, ownKey = false) {
	await recordUsage(t.db, { userId, work: "turn", model: "claude-sonnet-5-5", usage: { output_tokens: Math.round((usd / 10) * 1_000_000) }, ownKey, now: at });
}

describe("the pricing switch", () => {
	it("defaults to free mode, and PRICING=on turns subscriptions back on", () => {
		expect(loadEnv({}, { NODE_ENV: "test" }).PRICING).toBe(false);
		expect(loadEnv({}, { NODE_ENV: "test", PRICING: "on" }).PRICING).toBe(true);
		expect(loadEnv({}, { NODE_ENV: "test", PRICING: "off" }).PRICING).toBe(false);
	});

	it("takes free= in PLAN_BUDGETS", () => {
		expect(loadEnv({}, { NODE_ENV: "test", PLAN_BUDGETS: "free=4" }).PLAN_BUDGETS.free).toBe(4);
		expect(loadEnv({}, { NODE_ENV: "test" }).PLAN_BUDGETS.free).toBe(10);
		expect(() => loadEnv({}, { NODE_ENV: "test", PLAN_BUDGETS: "free=x" })).toThrow(/PLAN_BUDGETS/);
	});

	it("is what the public config reports", async () => {
		const off = await makeTestApp({ env: FREE });
		expect((await off.json<{ pricing: boolean }>(await off.request("/api/v1/public/config"))).pricing).toBe(false);
		const on = await makeTestApp();
		expect((await on.json<{ pricing: boolean }>(await on.request("/api/v1/public/config"))).pricing).toBe(true);
	});
});

describe("entitlement and admit in free mode", () => {
	it("puts a new learner on free with a monthly budget that comes back, and no trial", async () => {
		const t = await makeTestApp({ now: T0, env: FREE });
		const me = await t.signUp();
		const ent = await entitlement(t.db, t.env, me.userId, T0);
		expect(ent).toMatchObject({ plan: "free", budgetUsd: 10, state: "ok" });
		expect(ent.publicBudget.comesBack).toBe("10 April");
		expect(ent.publicBudget.locked).toBe(false);
		expect(ent.publicBudget).not.toHaveProperty("trialEnds");
		// the month turns over and the budget is full again
		await spend(t, me.userId, 10.5, minutes(1));
		expect((await entitlement(t.db, t.env, me.userId, minutes(2))).state).toBe("used");
		const later = new Date("2026-04-11T00:00:00Z");
		expect((await entitlement(t.db, t.env, me.userId, later)).state).toBe("ok");
	});

	it("never ends, however long ago the learner signed up", async () => {
		const t = await makeTestApp({ now: T0, env: FREE });
		const me = await t.signUp();
		const later = new Date("2027-09-01T00:00:00Z");
		expect(await entitlement(t.db, t.env, me.userId, later)).toMatchObject({ plan: "free", budgetUsd: 10, state: "ok" });
	});

	it("takes the budget from PLAN_BUDGETS", async () => {
		const t = await makeTestApp({ now: T0, env: { ...FREE, PLAN_BUDGETS: { trial: 3, steady: 10, daily: 20, free: 2 } } });
		const me = await t.signUp();
		await spend(t, me.userId, 2.01, minutes(1));
		expect(await entitlement(t.db, t.env, me.userId, minutes(2))).toMatchObject({ budgetUsd: 2, state: "used" });
	});

	it("keeps an existing paid or own key learner on their plan", async () => {
		const t = await makeTestApp({ now: T0, env: FREE });
		const paid = await t.signUp();
		const own = await t.signUp();
		await t.db.update(subscriptions).set({ plan: "daily", status: "active" }).where(eq(subscriptions.userId, paid.userId));
		await t.db.update(subscriptions).set({ plan: "own_key", status: "active" }).where(eq(subscriptions.userId, own.userId));
		expect(await entitlement(t.db, t.env, paid.userId, T0)).toMatchObject({ plan: "daily", budgetUsd: 20 });
		expect(await entitlement(t.db, t.env, own.userId, T0)).toMatchObject({ plan: "own_key", budgetUsd: null });
	});

	it("says the free tutoring is used, calmly, with no mention of plans", async () => {
		const t = await makeTestApp({ now: T0, env: FREE });
		const me = await t.signUp();
		await spend(t, me.userId, 10.2, minutes(1));
		const refused = await admit(t.db, t.env, me.userId, "design", {}, minutes(2));
		expect(refused).toMatchObject({ ok: false, status: 402, code: "budget_used" });
		if (refused.ok) throw new Error("expected a refusal");
		expect(refused.notice.title).toBe("You've used this month's free tutoring");
		expect(refused.notice.body).toContain("comes back on 10 April");
		expect(refused.notice.ask).toBe("To keep going now, add your own AI in Settings, Connections, or use My computer.");
		expect(JSON.stringify(refused.notice)).not.toMatch(/plan|move up|trial|billing|daily/i);
	});

	it("lets a lesson already in progress finish", async () => {
		const t = await makeTestApp({ now: T0, env: FREE });
		const me = await t.signUp();
		await t.db.insert(chats).values({ id: "live", userId: me.userId, purpose: "free", agent: "teacher", title: "Chat", lastLearnerAt: T0, createdAt: minutes(50), updatedAt: minutes(50) });
		await spend(t, me.userId, 10.2, minutes(1));
		expect(await admit(t.db, t.env, me.userId, "turn", { chatId: "live" }, minutes(55))).toEqual({ ok: true });
	});

	it("does not count the learner's own AI against the free budget", async () => {
		const t = await makeTestApp({ now: T0, env: FREE });
		const me = await t.signUp();
		await spend(t, me.userId, 50, minutes(1), true);
		const ent = await entitlement(t.db, t.env, me.userId, minutes(2));
		expect(ent.spentUsd).toBe(0);
		expect(ent.state).toBe("ok");
	});

	it("keeps today's behaviour with PRICING on", async () => {
		const t = await makeTestApp({ now: T0 });
		const me = await t.signUp();
		const ent = await entitlement(t.db, t.env, me.userId, T0);
		expect(ent).toMatchObject({ plan: "trial", budgetUsd: 3 });
		expect(ent.publicBudget.locked).toBe(true);
		expect(ent.publicBudget.trialEnds).toBeDefined();
	});
});

describe("your own AI for every learner in free mode", () => {
	const fake = (t: TestApp) => {
		t.deps.outbound = { lookup: async () => ["93.184.216.34"] };
	};

	it("lets a free learner save a connection, and shows the section as on", async () => {
		const t = await makeTestApp({ env: FREE });
		fake(t);
		const me = await t.signUp();
		const before = await t.json<ConnectionsView>(await t.request("/api/v1/connections", { headers: me.headers }));
		expect(before.enabled).toBe(true);
		const res = await t.request("/api/v1/connections", { method: "POST", headers: me.headers, json: { provider: "openai", apiKey: "sk-live-abcdef-1234" } });
		expect(res.status).toBe(200);
		const made = await t.json<ConnectionView>(res);
		const after = await t.json<ConnectionsView>(await t.request("/api/v1/connections", { headers: me.headers }));
		expect(after.connections.map((c) => c.id)).toEqual([made.id]);
	});

	it("gives a free learner their own model in a chat", async () => {
		const t = await makeTestApp({ env: FREE });
		fake(t);
		const me = await t.signUp();
		const made = await t.json<ConnectionView>(await t.request("/api/v1/connections", { method: "POST", headers: me.headers, json: { provider: "openai", apiKey: "sk-live-abcdef-1234" } }));
		await t.db.insert(chats).values({ id: "c1", userId: me.userId, purpose: "free", agent: "teacher", title: "Chat", createdAt: T0, updatedAt: T0 });
		const view = await t.json<ChatModelView>(await t.request("/api/v1/chats/c1/model", { headers: me.headers }));
		expect(view.own).toBe(true);
		expect(view.connectionId).toBe(made.id);
	});

	it("still says Your own AI is a separate plan when pricing is on", async () => {
		const t = await makeTestApp();
		fake(t);
		const me = await t.signUp();
		expect((await t.json<ConnectionsView>(await t.request("/api/v1/connections", { headers: me.headers }))).enabled).toBe(false);
		expect((await t.request("/api/v1/connections", { method: "POST", headers: me.headers, json: { provider: "openai", apiKey: "sk-live-abcdef-1234" } })).status).toBe(403);
	});
});

describe("the admin app in free mode", () => {
	async function setup() {
		const t = await makeTestApp({ now: T0, env: FREE });
		const admin = await t.signUp("boss@example.com", "Boss");
		await t.db.update(user).set({ role: "admin" }).where(eq(user.id, admin.userId));
		const a = await t.signUp();
		const b = await t.signUp();
		await t.db.update(subscriptions).set({ plan: "daily", status: "active" }).where(eq(subscriptions.userId, b.userId));
		return { t, admin, a, b };
	}

	it("names learners without a paid plan 'free' in lists, details and counts", async () => {
		const { t, admin, a, b } = await setup();
		const rows = (await t.json<{ items: AdminUserRow[] }>(await t.request("/api/v1/admin/users", { headers: admin.headers }))).items;
		expect(rows.find((r) => r.id === a.userId)?.plan).toBe("free");
		expect(rows.find((r) => r.id === b.userId)?.plan).toBe("daily");
		const free = (await t.json<{ items: AdminUserRow[] }>(await t.request("/api/v1/admin/users?plan=free", { headers: admin.headers }))).items;
		expect(free.map((r) => r.id)).toContain(a.userId);
		expect(free.map((r) => r.id)).not.toContain(b.userId);
		const detail = await t.json<{ plan: string; budget: { plan: string } }>(await t.request(`/api/v1/admin/users/${a.userId}`, { headers: admin.headers }));
		expect(detail.plan).toBe("free");
		expect(detail.budget.plan).toBe("free");
		const o = await t.json<AdminOverview>(await t.request("/api/v1/admin/overview", { headers: admin.headers }));
		expect(o.planMix).toEqual({ free: 2, daily: 1 });
	});

	it("lets staff move a learner onto the free plan", async () => {
		const { t, admin, b } = await setup();
		const res = await t.request(`/api/v1/admin/users/${b.userId}`, { method: "PATCH", headers: admin.headers, json: { plan: "free" } });
		expect(res.status).toBe(200);
		const [sub] = await t.db.select().from(subscriptions).where(eq(subscriptions.userId, b.userId));
		expect(sub!.plan).toBe("free");
	});
});
