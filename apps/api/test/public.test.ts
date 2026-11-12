import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import type { PublicConfig } from "@renfy/core/contract";
import { inviteRequests, publicProfiles } from "@renfy/db";
import { makeTestApp } from "./helpers.ts";

const ask = (t: Awaited<ReturnType<typeof makeTestApp>>, json: unknown, ip = "9.9.9.9") =>
	t.request("/api/v1/public/invite-requests", { method: "POST", headers: { "x-forwarded-for": ip }, json });

describe("public config", () => {
	it("needs no sign-in and tells the apps what is switched on", async () => {
		const t = await makeTestApp({ env: { SIGNUPS: "invite", PRICING: true, SOURCE_URL: "https://example.org/src", GOOGLE_CLIENT_ID: "g", GOOGLE_CLIENT_SECRET: "s" } });
		const res = await t.request("/api/v1/public/config");
		expect(res.status).toBe(200);
		const body = await t.json<PublicConfig>(res);
		expect(body).toMatchObject({ signups: "invite", pricing: true, stripeEnabled: false, googleSignIn: true, sourceUrl: "https://example.org/src" });
		expect(body.plans.map((p) => p.id)).toEqual(["trial", "steady", "daily", "own_key"]);
		expect(JSON.stringify(body)).not.toMatch(/sk_|whsec|secret/i);
	});

	it("reports Stripe on only when a client exists, and no Google without both settings", async () => {
		const stripe = { customers: {}, checkout: {}, billingPortal: {}, subscriptions: {}, webhooks: {} } as never;
		const t = await makeTestApp({ stripe, env: { GOOGLE_CLIENT_ID: "g" } });
		expect(await t.json<PublicConfig>(await t.request("/api/v1/public/config"))).toMatchObject({ stripeEnabled: true, googleSignIn: false, sourceUrl: null });
	});
});

describe("public profile", () => {
	it("answers 404 No profile here for handles that do not exist or are not valid", async () => {
		const t = await makeTestApp();
		for (const h of ["nobody", "x", "-bad-", "a".repeat(40)]) {
			const res = await t.request(`/api/v1/public/profiles/${h}`);
			expect(res.status).toBe(404);
			expect(await t.json(res)).toEqual({ error: "No profile here" });
		}
	});

	it("serves a public profile with a five minute cache, and hides private and blocked ones", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const set = (v: Partial<typeof publicProfiles.$inferInsert>) => t.db.update(publicProfiles).set(v).where(eq(publicProfiles.userId, me.userId));
		await set({ handle: "maya-r", displayName: "Maya", isPublic: false });
		expect((await t.request("/api/v1/public/profiles/maya-r")).status).toBe(404);
		await set({ isPublic: true });
		const res = await t.request("/api/v1/public/profiles/maya-r");
		expect(res.status).toBe(200);
		expect(res.headers.get("cache-control")).toBe("public, max-age=300");
		expect(JSON.stringify(await t.json(res))).not.toContain(me.email);
		await set({ blocked: true });
		const gone = await t.request("/api/v1/public/profiles/maya-r");
		expect(gone.status).toBe(404);
		expect(gone.headers.get("cache-control") ?? "").not.toContain("max-age=300");
	});

	it("rate limits to 60 a minute per address and lets another address in", async () => {
		const t = await makeTestApp();
		const hit = (ip: string) => t.request("/api/v1/public/profiles/nobody", { headers: { "x-forwarded-for": ip } });
		for (let i = 0; i < 60; i++) expect((await hit("1.1.1.1")).status).toBe(404);
		const blocked = await hit("1.1.1.1");
		expect(blocked.status).toBe(429);
		expect((await hit("2.2.2.2")).status).toBe(404);
		t.setNow(new Date(Date.now() + 120_000));
	});
});

describe("invite requests", () => {
	it("saves one open request per email and always says ok", async () => {
		const t = await makeTestApp();
		for (let i = 0; i < 3; i++) {
			const res = await ask(t, { email: "Maya@Example.com", note: i === 0 ? "I would like to try it" : "again" });
			expect(res.status).toBe(200);
			expect(await t.json(res)).toEqual({ ok: true });
		}
		const rows = await t.db.select().from(inviteRequests);
		expect(rows).toHaveLength(1);
		expect(rows[0]).toMatchObject({ email: "maya@example.com", note: "I would like to try it", status: "open" });
	});

	it("does not reopen or reveal a handled request, and says the same to members", async () => {
		const t = await makeTestApp();
		const member = await t.signUp("member@example.com");
		void member;
		await ask(t, { email: "later@example.com" });
		await t.db.update(inviteRequests).set({ status: "dismissed" }).where(eq(inviteRequests.email, "later@example.com"));
		const again = await ask(t, { email: "later@example.com" });
		expect(await t.json(again)).toEqual({ ok: true });
		expect((await t.db.select().from(inviteRequests).where(eq(inviteRequests.email, "later@example.com")))[0]!.status).toBe("dismissed");
		const res = await ask(t, { email: "member@example.com" });
		expect(await t.json(res)).toEqual({ ok: true });
	});

	it("tells a bot that filled the hidden field it worked, and saves nothing", async () => {
		const t = await makeTestApp();
		const res = await ask(t, { email: "bot@example.com", website: "http://spam.example" });
		expect(await t.json(res)).toEqual({ ok: true });
		expect(await t.db.select().from(inviteRequests)).toHaveLength(0);
	});

	it("rejects an address that is not an email", async () => {
		const t = await makeTestApp();
		expect((await ask(t, { email: "not-an-email" })).status).toBe(400);
		expect((await t.request("/api/v1/public/invite-requests", { method: "POST", body: "nope" })).status).toBe(400);
	});

	it("takes 5 an hour per address, quietly dropping the rest, then again after the hour", async () => {
		const t = await makeTestApp();
		for (let i = 0; i < 8; i++) expect(await t.json(await ask(t, { email: `p${i}@example.com` }, "3.3.3.3"))).toEqual({ ok: true });
		expect(await t.db.select().from(inviteRequests)).toHaveLength(5);
		await ask(t, { email: "other@example.com" }, "4.4.4.4");
		expect(await t.db.select().from(inviteRequests)).toHaveLength(6);
		t.setNow(new Date("2026-03-10T13:30:00Z"));
		await ask(t, { email: "later2@example.com" }, "3.3.3.3");
		expect(await t.db.select().from(inviteRequests)).toHaveLength(7);
	});

	it("stops saving at 500 open requests", async () => {
		const t = await makeTestApp();
		await t.db.insert(inviteRequests).values(Array.from({ length: 500 }, (_, i) => ({ id: `r${i}`, email: `r${i}@example.com` })));
		expect(await t.json(await ask(t, { email: "extra@example.com" }))).toEqual({ ok: true });
		expect(await t.db.select().from(inviteRequests)).toHaveLength(500);
	});
});
