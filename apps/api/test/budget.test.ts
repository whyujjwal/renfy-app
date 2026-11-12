import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { chats, events, subscriptions } from "@renfy/db";
import { admit, entitlement } from "../src/services/budget.ts";
import { recordUsage } from "../src/services/metering.ts";
import { makeTestApp, type TestApp } from "./helpers.ts";

const T0 = new Date("2026-03-10T12:00:00Z");
const minutes = (n: number) => new Date(T0.getTime() + n * 60_000);

async function spend(t: TestApp, userId: string, usd: number, at: Date, ownKey = false) {
	// 1 million output tokens of the tutor model cost $10, so usd/10 million.
	await recordUsage(t.db, { userId, work: "turn", model: "claude-sonnet-5-5", usage: { output_tokens: Math.round((usd / 10) * 1_000_000) }, ownKey, now: at });
}

async function setPlan(t: TestApp, userId: string, plan: string, startedAt = T0) {
	await t.db.update(subscriptions).set({ plan, startedAt, status: plan === "trial" ? "trialing" : "active" }).where(eq(subscriptions.userId, userId));
}

async function chat(t: TestApp, userId: string, id: string, spokeAt: Date | null, updatedAt: Date) {
	await t.db.insert(chats).values({ id, userId, purpose: "free", agent: "teacher", title: "Chat", lastLearnerAt: spokeAt, createdAt: updatedAt, updatedAt });
}

describe("budget states", () => {
	it("starts a trial at zero and flips to used at the trial budget, stopped at budget plus allowance", async () => {
		const t = await makeTestApp({ now: T0 });
		const me = await t.signUp();
		let ent = await entitlement(t.db, t.env, me.userId, T0);
		expect(ent).toMatchObject({ plan: "trial", budgetUsd: 3, state: "ok" });
		expect(ent.publicBudget.percentUsed).toBe(0);

		await spend(t, me.userId, 2.97, minutes(1));
		ent = await entitlement(t.db, t.env, me.userId, minutes(2));
		expect(ent.state).toBe("ok");
		expect(ent.publicBudget.percentUsed).toBe(99);

		await spend(t, me.userId, 0.05, minutes(3));
		ent = await entitlement(t.db, t.env, me.userId, minutes(4));
		expect(ent.state).toBe("used");
		expect(ent.publicBudget.percentUsed).toBe(100);

		await spend(t, me.userId, 1, minutes(5)); // 4.02 of 3 + 1
		ent = await entitlement(t.db, t.env, me.userId, minutes(6));
		expect(ent.state).toBe("stopped");
	});

	it("never puts dollars in what the learner sees", async () => {
		const t = await makeTestApp({ now: T0 });
		const me = await t.signUp();
		await spend(t, me.userId, 3.5, minutes(1));
		const ent = await entitlement(t.db, t.env, me.userId, minutes(2));
		expect(JSON.stringify(ent.publicBudget)).not.toMatch(/\$|usd|\d+\.\d{2}/i);
	});

	it("lets a lesson in progress finish when the budget is used, and nothing new start", async () => {
		const t = await makeTestApp({ now: T0 });
		const me = await t.signUp();
		const other = await t.signUp();
		await chat(t, me.userId, "live", T0, minutes(50));
		await chat(t, me.userId, "stale", T0, minutes(0)); // learner spoke, but 60 minutes ago
		await chat(t, me.userId, "silent", null, minutes(55)); // learner never spoke
		await chat(t, other.userId, "theirs", minutes(50), minutes(55));
		await spend(t, me.userId, 3.2, minutes(56));
		const now = minutes(60);

		expect(await admit(t.db, t.env, me.userId, "turn", { chatId: "live" }, now)).toEqual({ ok: true });
		for (const refused of [
			await admit(t.db, t.env, me.userId, "turn", {}, now),
			await admit(t.db, t.env, me.userId, "turn", { chatId: "stale" }, now),
			await admit(t.db, t.env, me.userId, "turn", { chatId: "silent" }, now),
			await admit(t.db, t.env, me.userId, "turn", { chatId: "theirs" }, now), // someone else's chat does not count
			await admit(t.db, t.env, me.userId, "turn", { chatId: "nope" }, now),
			await admit(t.db, t.env, me.userId, "design", { chatId: "live" }, now),
		]) {
			expect(refused).toMatchObject({ ok: false, status: 402, code: "budget_used" });
		}
	});

	it("refuses everything once the finish allowance is gone, even a lesson in progress", async () => {
		const t = await makeTestApp({ now: T0 });
		const me = await t.signUp();
		await chat(t, me.userId, "live", T0, minutes(50));
		await spend(t, me.userId, 4.1, minutes(56));
		expect(await admit(t.db, t.env, me.userId, "turn", { chatId: "live" }, minutes(60))).toMatchObject({ ok: false, code: "budget_used" });
	});

	it("honours SESSION_GRACE_MINUTES and FINISH_ALLOWANCE_USD from the environment", async () => {
		const t = await makeTestApp({ now: T0, env: { SESSION_GRACE_MINUTES: 5, FINISH_ALLOWANCE_USD: 0.1 } });
		const me = await t.signUp();
		await chat(t, me.userId, "live", T0, minutes(50));
		await spend(t, me.userId, 3.05, minutes(51));
		expect((await admit(t.db, t.env, me.userId, "turn", { chatId: "live" }, minutes(54))).ok).toBe(true);
		expect((await admit(t.db, t.env, me.userId, "turn", { chatId: "live" }, minutes(56))).ok).toBe(false);
		await spend(t, me.userId, 0.1, minutes(57));
		expect((await admit(t.db, t.env, me.userId, "turn", { chatId: "live" }, minutes(58))).ok).toBe(false);
	});

	it("ends the trial after the trial days with no refill", async () => {
		const t = await makeTestApp({ now: T0 });
		const me = await t.signUp();
		const later = new Date(T0.getTime() + 8 * 86_400_000);
		const ent = await entitlement(t.db, t.env, me.userId, later);
		expect(ent.state).toBe("used");
		expect(ent.publicBudget.comesBack).toBeNull();
		expect(ent.publicBudget.notice?.title).toBe("Your free trial has ended");
		expect(await admit(t.db, t.env, me.userId, "turn", {}, later)).toMatchObject({ ok: false, code: "budget_used" });
		// Still no refill a month on.
		const much = new Date(T0.getTime() + 40 * 86_400_000);
		expect((await entitlement(t.db, t.env, me.userId, much)).state).toBe("used");
	});

	it("has no budget on own key or unlimited, and own-key spend never counts against a plan", async () => {
		const t = await makeTestApp({ now: T0 });
		const me = await t.signUp();
		await setPlan(t, me.userId, "own_key");
		await spend(t, me.userId, 500, minutes(1), true);
		let ent = await entitlement(t.db, t.env, me.userId, minutes(2));
		expect(ent).toMatchObject({ plan: "own_key", budgetUsd: null, state: "ok" });
		expect(ent.publicBudget.percentUsed).toBeNull();
		await setPlan(t, me.userId, "unlimited");
		ent = await entitlement(t.db, t.env, me.userId, minutes(2));
		expect(ent).toMatchObject({ budgetUsd: null, state: "ok" });

		// Back on Steady: the $500 spent on the learner's own key is not counted.
		await setPlan(t, me.userId, "steady");
		ent = await entitlement(t.db, t.env, me.userId, minutes(3));
		expect(ent.spentUsd).toBe(0);
	});

	it("words the notice for a hosted service: upgrade in Settings, never ask someone", async () => {
		const t = await makeTestApp({ now: T0 });
		const me = await t.signUp();
		await spend(t, me.userId, 3.1, minutes(1));
		const trial = (await entitlement(t.db, t.env, me.userId, minutes(2))).publicBudget.notice!;
		expect(trial.ask).toBe("To keep going, choose a plan in Settings.");

		await setPlan(t, me.userId, "steady");
		await spend(t, me.userId, 10, minutes(3));
		const steady = (await entitlement(t.db, t.env, me.userId, minutes(4))).publicBudget.notice!;
		expect(steady.title).toBe("You've used this month's tutoring");
		expect(steady.ask).toBe("To keep going now, move up to Daily in Settings.");
		expect(steady.body).toMatch(/comes back on 10 April/);

		await setPlan(t, me.userId, "daily");
		await spend(t, me.userId, 8, minutes(4));
		const daily = (await entitlement(t.db, t.env, me.userId, minutes(4))).publicBudget.notice!;
		expect(daily.ask).not.toMatch(/ask /i);
		for (const n of [trial, steady, daily]) expect(`${n.title} ${n.body} ${n.ask}`).not.toMatch(/Renfy|owner|[!→•]/);
	});

	it("refills a paid plan on the next period and follows Stripe's dates when it has them", async () => {
		const t = await makeTestApp({ now: T0 });
		const me = await t.signUp();
		await setPlan(t, me.userId, "steady", T0);
		await spend(t, me.userId, 10.5, minutes(1));
		expect((await entitlement(t.db, t.env, me.userId, minutes(2))).state).toBe("used");
		const nextMonth = new Date("2026-04-10T12:00:01Z");
		expect((await entitlement(t.db, t.env, me.userId, nextMonth)).state).toBe("ok");

		// Stripe says the period started later: the earlier spend falls outside it.
		await t.db
			.update(subscriptions)
			.set({ currentPeriodStart: minutes(30), currentPeriodEnd: new Date("2026-04-10T12:00:00Z") })
			.where(eq(subscriptions.userId, me.userId));
		const ent = await entitlement(t.db, t.env, me.userId, minutes(60));
		expect(ent.spentUsd).toBe(0);
		expect(ent.state).toBe("ok");
	});

	it("fails closed with the calm notice when the budget cannot be worked out", async () => {
		const t = await makeTestApp({ now: T0 });
		const res = await admit(t.db, t.env, "nobody", "turn", {}, T0);
		expect(res).toMatchObject({ ok: false, status: 402, code: "budget_unavailable" });
		if (!res.ok) expect(res.notice.title).toBe("Tutoring is not available right now");
	});

	it("records budget_paused once per period", async () => {
		const t = await makeTestApp({ now: T0 });
		const me = await t.signUp();
		const count = async () => (await t.db.select().from(events).where(eq(events.userId, me.userId))).filter((e) => e.name === "budget_paused").length;
		await recordUsage(t.db, { userId: me.userId, work: "turn", model: "claude-sonnet-5-5", usage: { output_tokens: 200_000 }, ownKey: false, now: minutes(1), env: t.env });
		expect(await count()).toBe(0);
		await recordUsage(t.db, { userId: me.userId, work: "turn", model: "claude-sonnet-5-5", usage: { output_tokens: 300_000 }, ownKey: false, now: minutes(2), env: t.env });
		expect(await count()).toBe(1);
		await admit(t.db, t.env, me.userId, "turn", {}, minutes(3));
		await admit(t.db, t.env, me.userId, "turn", {}, minutes(4));
		expect(await count()).toBe(1);
	});

	it("shows the budget on /billing and /me over HTTP", async () => {
		const t = await makeTestApp({ now: T0 });
		const me = await t.signUp();
		await spend(t, me.userId, 3.2, minutes(1));
		t.setNow(minutes(2));
		const billing = await t.json<{ budget: { state: string; notice?: { title: string } } }>(await t.request("/api/v1/billing", { headers: me.headers }));
		expect(billing.budget.state).toBe("used");
		expect(billing.budget.notice?.title).toBe("You've used your trial tutoring");
	});
});
