import { eq } from "drizzle-orm";
import { describe, expect, it, vi } from "vitest";
import type { BillingView } from "@renfy/core/contract";
import { events, ownKeys, subscriptions } from "@renfy/db";
import type { StripeLike } from "../src/lib/deps.ts";
import { decryptKey, encryptKey, ownKeyFor } from "../src/services/own-key.ts";
import { makeTestApp } from "./helpers.ts";

const PRICES = { "steady:month": "price_steady_m", "daily:year": "price_daily_y", "own_key:month": "price_own_m" };
const SECRET = "whsec_test";

interface FakeSub {
	id: string;
	customer: string;
	status: string;
	cancel_at_period_end: boolean;
	metadata: Record<string, string>;
	items: { data: Array<{ price: { id: string; metadata: Record<string, string>; recurring: { interval: string } }; current_period_start: number; current_period_end: number }> };
}

function fakeStripe() {
	const calls = { customers: [] as unknown[], sessions: [] as Record<string, unknown>[], portals: [] as Record<string, unknown>[] };
	const subs = new Map<string, FakeSub>();
	const stripe: StripeLike = {
		customers: {
			create: vi.fn(async (p: unknown) => {
				calls.customers.push(p);
				return { id: `cus_${calls.customers.length}` };
			}),
		},
		checkout: {
			sessions: {
				create: vi.fn(async (p: Record<string, unknown>) => {
					calls.sessions.push(p);
					return { id: "cs_1", url: "https://checkout.stripe.test/cs_1" };
				}),
			},
		},
		billingPortal: {
			sessions: {
				create: vi.fn(async (p: Record<string, unknown>) => {
					calls.portals.push(p);
					return { url: "https://billing.stripe.test/p_1" };
				}),
			},
		},
		subscriptions: { retrieve: vi.fn(async (id: string) => subs.get(id)) },
		webhooks: {
			constructEvent: vi.fn((payload: string, signature: string, secret: string) => {
				if (signature !== "good" || secret !== SECRET) throw new Error("No signatures found matching the expected signature");
				return JSON.parse(payload);
			}),
		},
	};
	return { stripe, calls, subs };
}

const DAY = 86_400;
function sub(id: string, customer: string, userId: string, price: string, opts: Partial<FakeSub> & { interval?: string } = {}): FakeSub {
	const start = Math.floor(new Date("2026-03-10T12:00:00Z").getTime() / 1000);
	const plan = price.split(":")[0];
	return {
		id,
		customer,
		status: "active",
		cancel_at_period_end: false,
		metadata: { userId },
		items: {
			data: [{ price: { id: (PRICES as Record<string, string>)[price] ?? "price_x", metadata: price === "unknown" ? {} : { plan: plan! }, recurring: { interval: opts.interval ?? (price.endsWith("year") ? "year" : "month") } }, current_period_start: start, current_period_end: start + 30 * DAY }],
		},
		...opts,
	};
}

async function post(t: Awaited<ReturnType<typeof makeTestApp>>, event: unknown, signature = "good") {
	return t.request("/api/v1/billing/webhook", { method: "POST", headers: { "stripe-signature": signature, "content-type": "application/json" }, body: JSON.stringify(event) });
}

const planOf = async (t: Awaited<ReturnType<typeof makeTestApp>>, userId: string) => (await t.db.select().from(subscriptions).where(eq(subscriptions.userId, userId)))[0]!;

describe("billing without Stripe", () => {
	it("shows the view, says payments are off, and starts nothing", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const view = await t.json<BillingView>(await t.request("/api/v1/billing", { headers: me.headers }));
		expect(view).toMatchObject({ plan: "trial", status: "trialing", stripeEnabled: false, ownKeyLast4: null, interval: null, periodEnd: null });
		expect(view.plans.map((p) => p.id)).toEqual(["trial", "steady", "daily", "own_key"]);
		for (const path of ["/api/v1/billing/checkout", "/api/v1/billing/portal"]) {
			const res = await t.request(path, { method: "POST", headers: me.headers, json: { plan: "steady", interval: "month" } });
			expect(res.status).toBe(409);
			expect(await t.json(res)).toEqual({ error: "Payments are not switched on yet." });
		}
		const hook = await post(t, {});
		expect(hook.status).toBe(404);
	});

	it("needs a signed-in learner", async () => {
		const t = await makeTestApp();
		for (const [method, path] of [["GET", "/api/v1/billing"], ["POST", "/api/v1/billing/checkout"], ["POST", "/api/v1/billing/portal"], ["PUT", "/api/v1/billing/own-key"], ["DELETE", "/api/v1/billing/own-key"]] as const) {
			expect((await t.request(path, { method })).status).toBe(401);
		}
	});

	it("rejects a bad checkout body", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const res = await t.request("/api/v1/billing/checkout", { method: "POST", headers: me.headers, json: { plan: "gold", interval: "month" } });
		expect(res.status).toBe(400);
	});
});

describe("checkout, portal and webhook", () => {
	async function setup() {
		const f = fakeStripe();
		const t = await makeTestApp({ stripe: f.stripe, env: { STRIPE_SECRET_KEY: "sk_test_x", STRIPE_WEBHOOK_SECRET: SECRET, STRIPE_PRICES: PRICES } });
		const me = await t.signUp();
		return { ...f, t, me };
	}

	it("creates a subscription Checkout Session for the right price and reuses the customer", async () => {
		const { t, me, calls } = await setup();
		const res = await t.request("/api/v1/billing/checkout", { method: "POST", headers: me.headers, json: { plan: "steady", interval: "month" } });
		expect(await t.json(res)).toEqual({ url: "https://checkout.stripe.test/cs_1" });
		expect(calls.sessions[0]).toMatchObject({
			mode: "subscription",
			customer: "cus_1",
			client_reference_id: me.userId,
			line_items: [{ price: "price_steady_m", quantity: 1 }],
			success_url: `${t.env.WEB_ORIGIN}/settings/billing?checkout=success`,
			cancel_url: `${t.env.WEB_ORIGIN}/settings/billing?checkout=cancelled`,
		});
		await t.request("/api/v1/billing/checkout", { method: "POST", headers: me.headers, json: { plan: "daily", interval: "year" } });
		expect(calls.customers).toHaveLength(1);
		expect(calls.sessions[1]).toMatchObject({ customer: "cus_1", line_items: [{ price: "price_daily_y", quantity: 1 }] });
		expect((await planOf(t, me.userId)).stripeCustomerId).toBe("cus_1");
	});

	it("says calmly when a plan has no price", async () => {
		const { t, me } = await setup();
		const res = await t.request("/api/v1/billing/checkout", { method: "POST", headers: me.headers, json: { plan: "steady", interval: "year" } });
		expect(res.status).toBe(409);
		expect((await t.json<{ error: string }>(res)).error).toBe("That plan cannot be bought yet.");
	});

	it("opens the portal only for someone with a billing record", async () => {
		const { t, me, calls } = await setup();
		let res = await t.request("/api/v1/billing/portal", { method: "POST", headers: me.headers });
		expect(res.status).toBe(409);
		await t.request("/api/v1/billing/checkout", { method: "POST", headers: me.headers, json: { plan: "steady", interval: "month" } });
		res = await t.request("/api/v1/billing/portal", { method: "POST", headers: me.headers });
		expect(await t.json(res)).toEqual({ url: "https://billing.stripe.test/p_1" });
		expect(calls.portals[0]).toMatchObject({ customer: "cus_1", return_url: `${t.env.WEB_ORIGIN}/settings/billing` });
	});

	it("sends someone who already pays to the portal instead of charging twice", async () => {
		const { t, me, subs, calls } = await setup();
		await t.request("/api/v1/billing/checkout", { method: "POST", headers: me.headers, json: { plan: "steady", interval: "month" } });
		subs.set("sub_1", sub("sub_1", "cus_1", me.userId, "steady:month"));
		await post(t, { type: "checkout.session.completed", data: { object: { id: "cs_1", client_reference_id: me.userId, customer: "cus_1", subscription: "sub_1" } } });
		const res = await t.request("/api/v1/billing/checkout", { method: "POST", headers: me.headers, json: { plan: "daily", interval: "year" } });
		expect(await t.json(res)).toEqual({ url: "https://billing.stripe.test/p_1" });
		expect(calls.sessions).toHaveLength(1);
	});

	it("refuses a bad or missing signature and changes nothing", async () => {
		const { t, me } = await setup();
		const event = { type: "customer.subscription.deleted", data: { object: sub("sub_1", "cus_1", me.userId, "steady:month") } };
		expect((await post(t, event, "forged")).status).toBe(400);
		expect((await t.request("/api/v1/billing/webhook", { method: "POST", body: JSON.stringify(event) })).status).toBe(400);
		expect((await planOf(t, me.userId)).plan).toBe("trial");
	});

	it("moves a learner onto the paid plan when checkout completes, from Stripe's own data", async () => {
		const { t, me, subs } = await setup();
		subs.set("sub_1", sub("sub_1", "cus_9", me.userId, "daily:year"));
		const event = { type: "checkout.session.completed", data: { object: { id: "cs_77", client_reference_id: me.userId, customer: "cus_9", subscription: "sub_1" } } };
		expect((await post(t, event)).status).toBe(200);
		const row = await planOf(t, me.userId);
		expect(row).toMatchObject({ plan: "daily", interval: "year", status: "active", stripeSubscriptionId: "sub_1", stripeCustomerId: "cus_9", cancelAtPeriodEnd: false });
		expect(row.currentPeriodEnd?.toISOString()).toBe("2026-04-09T12:00:00.000Z");

		await post(t, event); // Stripe retries: nothing doubles
		const names = (await t.db.select().from(events).where(eq(events.userId, me.userId))).map((e) => e.name);
		expect(names.filter((n) => n === "checkout_completed")).toHaveLength(1);
		expect(names.filter((n) => n === "plan_changed")).toHaveLength(1);

		const view = await t.json<BillingView>(await t.request("/api/v1/billing", { headers: me.headers }));
		expect(view).toMatchObject({ plan: "daily", interval: "year", status: "active", periodEnd: "2026-04-09T12:00:00.000Z", stripeEnabled: true });
		expect(view.budget.percentUsed).toBe(0);
	});

	it("takes the plan from the configured price when the price has no metadata", async () => {
		const { t, me, subs } = await setup();
		const s = sub("sub_2", "cus_2", me.userId, "steady:month");
		s.items.data[0]!.price.metadata = {};
		subs.set("sub_2", s);
		await post(t, { type: "checkout.session.completed", data: { object: { id: "cs_2", client_reference_id: me.userId, customer: "cus_2", subscription: "sub_2" } } });
		expect((await planOf(t, me.userId)).plan).toBe("steady");
	});

	it("follows plan changes, cancel-at-period-end and payment trouble", async () => {
		const { t, me, subs } = await setup();
		subs.set("sub_1", sub("sub_1", "cus_1", me.userId, "steady:month"));
		await post(t, { type: "checkout.session.completed", data: { object: { id: "cs_1", client_reference_id: me.userId, customer: "cus_1", subscription: "sub_1" } } });

		await post(t, { type: "customer.subscription.updated", data: { object: sub("sub_1", "cus_1", me.userId, "daily:year", { cancel_at_period_end: true }) } });
		expect(await planOf(t, me.userId)).toMatchObject({ plan: "daily", interval: "year", cancelAtPeriodEnd: true, status: "active" });

		await post(t, { type: "invoice.payment_failed", data: { object: { customer: "cus_1" } } });
		expect((await planOf(t, me.userId)).status).toBe("past_due");

		await post(t, { type: "customer.subscription.updated", data: { object: sub("sub_1", "cus_1", me.userId, "daily:year", { status: "unpaid" }) } });
		expect((await planOf(t, me.userId)).status).toBe("past_due");
		await post(t, { type: "customer.subscription.updated", data: { object: sub("sub_1", "cus_1", me.userId, "daily:year") } });
		expect((await planOf(t, me.userId)).status).toBe("active");

		const changed = (await t.db.select().from(events).where(eq(events.userId, me.userId))).filter((e) => e.name === "plan_changed");
		expect(changed.map((e) => (e.props as { to: string }).to)).toEqual(["steady", "daily"]);
	});

	it("ends the paid plan when the subscription is deleted, and ignores an old subscription ending", async () => {
		const { t, me, subs } = await setup();
		subs.set("sub_1", sub("sub_1", "cus_1", me.userId, "steady:month"));
		await post(t, { type: "checkout.session.completed", data: { object: { id: "cs_1", client_reference_id: me.userId, customer: "cus_1", subscription: "sub_1" } } });
		await post(t, { type: "customer.subscription.deleted", data: { object: sub("sub_OLD", "cus_1", me.userId, "steady:month") } });
		expect((await planOf(t, me.userId)).plan).toBe("steady");
		await post(t, { type: "customer.subscription.deleted", data: { object: sub("sub_1", "cus_1", me.userId, "steady:month", { status: "canceled" }) } });
		expect(await planOf(t, me.userId)).toMatchObject({ plan: "trial", status: "canceled", stripeSubscriptionId: null, currentPeriodEnd: null });
	});

	it("ignores events about people it does not know, and event kinds it does not use", async () => {
		const { t, me } = await setup();
		expect((await post(t, { type: "customer.subscription.updated", data: { object: sub("sub_z", "cus_z", "ghost", "daily:month") } })).status).toBe(200);
		expect((await post(t, { type: "charge.refunded", data: { object: {} } })).status).toBe(200);
		expect((await planOf(t, me.userId)).plan).toBe("trial");
	});

	it("keeps the date when moving between Steady and Daily, and restarts it when leaving the trial", async () => {
		const { t, me, subs } = await setup();
		subs.set("sub_1", sub("sub_1", "cus_1", me.userId, "steady:month"));
		await post(t, { type: "checkout.session.completed", data: { object: { id: "cs_1", client_reference_id: me.userId, customer: "cus_1", subscription: "sub_1" } } });
		const steadyStart = (await planOf(t, me.userId)).startedAt;
		expect(steadyStart.getTime()).toBe(new Date("2026-03-10T12:00:00Z").getTime());
		t.setNow(new Date("2026-03-20T12:00:00Z"));
		await post(t, { type: "customer.subscription.updated", data: { object: sub("sub_1", "cus_1", me.userId, "daily:month") } });
		expect((await planOf(t, me.userId)).startedAt.getTime()).toBe(steadyStart.getTime());
	});
});

describe("own key", () => {
	const KEY = "sk-ant-api03-abcdefghijklmnopqrstuvwxyz-WXYZ";

	it("encrypts with AES-256-GCM and round-trips", () => {
		const env = { ENCRYPTION_KEY: Buffer.alloc(32, 9).toString("base64") };
		const enc = encryptKey(env, KEY);
		expect(enc.ciphertext).not.toContain("sk-ant");
		expect(decryptKey(env, enc)).toBe(KEY);
		expect(() => decryptKey({ ENCRYPTION_KEY: Buffer.alloc(32, 1).toString("base64") }, enc)).toThrow();
		expect(() => decryptKey(env, { ...enc, tag: encryptKey(env, "other").tag })).toThrow();
		expect(encryptKey(env, KEY).iv).not.toBe(enc.iv);
	});

	it("checks the key with one tiny call, stores only the last four, and never returns it", async () => {
		const create = vi.fn(async (_params: unknown) => ({ id: "msg" }));
		const make = vi.fn(() => ({ messages: { create, stream: vi.fn() } }));
		const t = await makeTestApp({ makeAnthropic: make });
		const me = await t.signUp();
		const res = await t.request("/api/v1/billing/own-key", { method: "PUT", headers: me.headers, json: { key: `  ${KEY}  ` } });
		expect(res.status).toBe(200);
		const text = await res.text();
		expect(text).not.toContain(KEY);
		expect(JSON.parse(text)).toMatchObject({ ownKeyLast4: "WXYZ" });
		expect(make).toHaveBeenCalledWith(KEY);
		expect(create).toHaveBeenCalledTimes(1);
		expect(create.mock.calls[0]![0]).toMatchObject({ model: t.env.HELPER_MODEL, max_tokens: 1 });
		const [row] = await t.db.select().from(ownKeys).where(eq(ownKeys.userId, me.userId));
		expect(JSON.stringify(row)).not.toContain(KEY);
		expect(row!.last4).toBe("WXYZ");
		// A replaced key replaces the row.
		await t.request("/api/v1/billing/own-key", { method: "PUT", headers: me.headers, json: { key: KEY.replace("WXYZ", "ABCD") } });
		expect(await t.db.select().from(ownKeys)).toHaveLength(1);
		expect((await t.json<BillingView>(await t.request("/api/v1/billing", { headers: me.headers }))).ownKeyLast4).toBe("ABCD");
	});

	it("refuses a key the provider rejects, keeps the old one, and does not echo it", async () => {
		const create = vi.fn(async () => {
			throw Object.assign(new Error(`invalid x-api-key ${KEY}`), { status: 401 });
		});
		const t = await makeTestApp({ makeAnthropic: () => ({ messages: { create, stream: vi.fn() } }) });
		const me = await t.signUp();
		const res = await t.request("/api/v1/billing/own-key", { method: "PUT", headers: me.headers, json: { key: KEY } });
		expect(res.status).toBe(422);
		const text = await res.text();
		expect(text).not.toContain(KEY);
		expect(JSON.parse(text).error).toBe("That key was not accepted. Check it and try again.");
		expect(await t.db.select().from(ownKeys)).toHaveLength(0);
	});

	it("says calmly when the check itself fails, and rejects things that are not keys", async () => {
		const t = await makeTestApp({ makeAnthropic: () => ({ messages: { create: async () => Promise.reject(Object.assign(new Error("down"), { status: 500 })), stream: vi.fn() } }) });
		const me = await t.signUp();
		const down = await t.request("/api/v1/billing/own-key", { method: "PUT", headers: me.headers, json: { key: KEY } });
		expect(down.status).toBe(422);
		const bad = await t.request("/api/v1/billing/own-key", { method: "PUT", headers: me.headers, json: { key: "password-password-password" } });
		expect(bad.status).toBe(422);
		const short = await t.request("/api/v1/billing/own-key", { method: "PUT", headers: me.headers, json: { key: "short" } });
		expect(short.status).toBe(400);
	});

	it("keeps one learner's key away from another, and ownKeyFor needs the Own key plan", async () => {
		const t = await makeTestApp({ makeAnthropic: () => ({ messages: { create: async () => ({}), stream: vi.fn() } }) });
		const a = await t.signUp();
		const b = await t.signUp();
		await t.request("/api/v1/billing/own-key", { method: "PUT", headers: a.headers, json: { key: KEY } });
		expect((await t.json<BillingView>(await t.request("/api/v1/billing", { headers: b.headers }))).ownKeyLast4).toBeNull();
		await t.request("/api/v1/billing/own-key", { method: "DELETE", headers: b.headers });
		expect((await t.json<BillingView>(await t.request("/api/v1/billing", { headers: a.headers }))).ownKeyLast4).toBe("WXYZ");

		expect(await ownKeyFor(t.db, t.env, a.userId)).toBeNull(); // still on the trial
		await t.db.update(subscriptions).set({ plan: "own_key" }).where(eq(subscriptions.userId, a.userId));
		expect(await ownKeyFor(t.db, t.env, a.userId)).toBe(KEY);
		expect(await ownKeyFor(t.db, t.env, b.userId)).toBeNull();

		const gone = await t.request("/api/v1/billing/own-key", { method: "DELETE", headers: a.headers });
		expect((await t.json<BillingView>(gone)).ownKeyLast4).toBeNull();
		expect(await ownKeyFor(t.db, t.env, a.userId)).toBeNull();
	});

	it("treats a key that cannot be decrypted as absent", async () => {
		const t = await makeTestApp({ makeAnthropic: () => ({ messages: { create: async () => ({}), stream: vi.fn() } }) });
		const a = await t.signUp();
		await t.request("/api/v1/billing/own-key", { method: "PUT", headers: a.headers, json: { key: KEY } });
		await t.db.update(subscriptions).set({ plan: "own_key" }).where(eq(subscriptions.userId, a.userId));
		const err = vi.spyOn(console, "error").mockImplementation(() => {});
		expect(await ownKeyFor(t.db, { ...t.env, ENCRYPTION_KEY: Buffer.alloc(32, 3).toString("base64") }, a.userId)).toBeNull();
		err.mockRestore();
	});
});
