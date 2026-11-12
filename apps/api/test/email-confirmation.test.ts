import { and, eq } from "drizzle-orm";
import { describe, expect, it, vi } from "vitest";
import { aiUsage, events, subscriptions, user } from "@renfy/db";
import { loadEnv } from "../src/env.ts";
import { overview } from "../src/services/analytics.ts";
import { makeTestApp, TEST_PASSWORD, type TestApp } from "./helpers.ts";

/** Run something and return what the server "emailed" meanwhile (with no email provider, emails are printed to the log). */
async function emailsDuring(run: () => Promise<void>): Promise<string> {
	const log = vi.spyOn(console, "log").mockImplementation(() => {});
	try {
		await run();
		await new Promise((r) => setTimeout(r, 100)); // emails go out in the background
		return log.mock.calls.map((c) => String(c[0])).join("\n");
	} finally {
		log.mockRestore();
	}
}

/** The confirmation link in an email, as a path this test app can open. */
function confirmLink(printed: string): string {
	const found = printed.match(/https?:\/\/\S+\/api\/auth\/verify-email\?\S+/);
	if (!found) throw new Error(`No confirmation link in:\n${printed}`);
	const url = new URL(found[0]);
	return url.pathname + url.search;
}

const post = (t: TestApp, path: string, json: unknown) => t.request(path, { method: "POST", headers: { origin: t.env.WEB_ORIGIN }, json });
const join = (t: TestApp, email: string) => post(t, "/api/auth/sign-up/email", { name: "New Learner", email, password: TEST_PASSWORD, callbackURL: "/welcome" });
const signIn = (t: TestApp, email: string) => post(t, "/api/auth/sign-in/email", { email, password: TEST_PASSWORD });
const cookiesOf = (res: Response) =>
	res.headers
		.getSetCookie()
		.map((c) => c.split(";")[0]!)
		.join("; ");
/** Whether the cookies a response set are a working sign-in. */
const signedIn = async (t: TestApp, res: Response) => (await t.request("/api/v1/me", { headers: { cookie: cookiesOf(res), origin: t.env.WEB_ORIGIN } })).status === 200;

/** A fresh app with confirmation on, and one account that has signed up but not confirmed. */
async function unconfirmed(email: string, now?: Date) {
	const t = await makeTestApp({ env: { CONFIRM_EMAIL: true }, ...(now ? { now } : {}) });
	let res!: Response;
	const printed = await emailsDuring(async () => {
		res = await join(t, email);
	});
	return { t, res, printed };
}

describe("confirming an email at sign-up", () => {
	it("does not sign a new account in, and emails it a link instead", async () => {
		const { t, res, printed } = await unconfirmed("new@example.com");
		expect(res.status).toBe(200);
		expect(await signedIn(t, res)).toBe(false);
		expect(printed).toContain("to new@example.com");
		expect(printed).toMatch(/\/api\/auth\/verify-email\?token=/);
		await t.close();
	});

	it("refuses the password until the email is confirmed", async () => {
		const { t } = await unconfirmed("early@example.com");
		const tried = await signIn(t, "early@example.com");
		expect(tried.status).toBe(403);
		expect(((await tried.json()) as { code?: string }).code).toBe("EMAIL_NOT_VERIFIED");
		expect(await signedIn(t, tried)).toBe(false);
		await t.close();
	});

	it("signs the learner in when they open the link, and sends them on to the welcome page", async () => {
		const { t, printed } = await unconfirmed("opens@example.com");
		const opened = await t.request(confirmLink(printed));
		expect(opened.status).toBe(302);
		expect(opened.headers.get("location")).toBe("/welcome");
		expect(await signedIn(t, opened)).toBe(true);
		// From now on the password works too.
		const later = await signIn(t, "opens@example.com");
		expect(later.status).toBe(200);
		expect(await signedIn(t, later)).toBe(true);
		await t.close();
	});

	it("emails a fresh link when someone tries to sign in before confirming", async () => {
		const { t } = await unconfirmed("lost-the-email@example.com");
		const again = await emailsDuring(async () => {
			await signIn(t, "lost-the-email@example.com");
		});
		expect(again).toContain("to lost-the-email@example.com");
		expect(await signedIn(t, await t.request(confirmLink(again)))).toBe(true);
		await t.close();
	});

	it("does not confirm with a link that was changed", async () => {
		const { t, printed } = await unconfirmed("tampered@example.com");
		const broken = confirmLink(printed).replace(/token=([^&]{6})/, "token=AAAAAA");
		expect(await signedIn(t, await t.request(broken))).toBe(false);
		expect((await signIn(t, "tampered@example.com")).status).toBe(403);
		await t.close();
	});

	it("starts the free trial when the email is confirmed, not when the form was sent", async () => {
		const { t, printed } = await unconfirmed("slow@example.com", new Date("2026-03-10T12:00:00Z"));
		t.setNow(new Date("2026-03-12T09:00:00Z")); // two days pass before they open the email
		await t.request(confirmLink(printed));
		const [u] = await t.db.select().from(user).where(eq(user.email, "slow@example.com"));
		const [sub] = await t.db.select().from(subscriptions).where(eq(subscriptions.userId, u!.id));
		expect(sub!.plan).toBe("trial");
		expect(sub!.startedAt.toISOString()).toBe("2026-03-12T09:00:00.000Z");
		await t.close();
	});

	it("leaves a plan an admin already set alone when the email is confirmed", async () => {
		const { t, printed } = await unconfirmed("gifted@example.com", new Date("2026-03-10T12:00:00Z"));
		const [u] = await t.db.select().from(user).where(eq(user.email, "gifted@example.com"));
		const given = new Date("2026-03-11T08:00:00Z");
		await t.db.update(subscriptions).set({ plan: "steady", status: "active", startedAt: given }).where(eq(subscriptions.userId, u!.id));
		t.setNow(new Date("2026-03-12T09:00:00Z"));
		await t.request(confirmLink(printed));
		const [sub] = await t.db.select().from(subscriptions).where(eq(subscriptions.userId, u!.id));
		expect(sub!.plan).toBe("steady");
		expect(sub!.startedAt.toISOString()).toBe(given.toISOString());
		await t.close();
	});

	it("does not hand out a second trial to someone who already used tutoring", async () => {
		// Confirmation is off here, so this learner is signed in and learning from the start.
		const t = await makeTestApp({ now: new Date("2026-03-10T12:00:00Z") });
		const me = await t.signUp("second-helping@example.com");
		await t.db.insert(aiUsage).values({ id: crypto.randomUUID(), userId: me.userId, work: "turn", model: "claude-sonnet-5-5", usd: 2.5 });
		t.setNow(new Date("2026-03-16T12:00:00Z")); // day six of seven
		const printed = await emailsDuring(async () => {
			await t.request("/api/auth/send-verification-email", { method: "POST", headers: me.headers, json: { email: me.email, callbackURL: "/today" } });
		});
		await t.request(confirmLink(printed), { headers: me.headers });
		const [sub] = await t.db.select().from(subscriptions).where(eq(subscriptions.userId, me.userId));
		expect(sub!.startedAt.toISOString()).toBe("2026-03-10T12:00:00.000Z");
		await t.close();
	});

	it("does not count opening the link as a day of learning", async () => {
		const { t, printed } = await unconfirmed("just-confirmed@example.com");
		await t.request(confirmLink(printed));
		// Accounts and events are stamped by the real clock, so the admin numbers are read "now".
		const o = await overview(t.db, false, 30, new Date());
		expect(o.totals.newLearners).toBe(1);
		expect(o.totals.activeToday).toBe(0);
		await t.close();
	});

	it("records the confirmation once, so the admin app can count it", async () => {
		const { t, printed } = await unconfirmed("counted@example.com");
		await t.request(confirmLink(printed));
		const [u] = await t.db.select().from(user).where(eq(user.email, "counted@example.com"));
		const rows = await t.db
			.select()
			.from(events)
			.where(and(eq(events.userId, u!.id), eq(events.name, "email_confirmed")));
		expect(rows).toHaveLength(1);
		await t.close();
	});
});

describe("whether confirmation is on", () => {
	const settings = (source: Record<string, string>) => loadEnv({}, { NODE_ENV: "test", ...source });

	it("is off until real email is set up, so a link that only reaches the server log locks nobody out", () => {
		expect(settings({}).CONFIRM_EMAIL).toBe(false);
	});

	it("turns on by itself once an email provider is set", () => {
		expect(settings({ RESEND_API_KEY: "re_test_key" }).CONFIRM_EMAIL).toBe(true);
	});

	it("can be forced either way", () => {
		expect(settings({ RESEND_API_KEY: "re_test_key", CONFIRM_EMAIL: "off" }).CONFIRM_EMAIL).toBe(false);
		expect(settings({ CONFIRM_EMAIL: "on" }).CONFIRM_EMAIL).toBe(true);
	});

	it("signs a new account in straight away while it is off", async () => {
		const t = await makeTestApp();
		const res = await join(t, "open-door@example.com");
		expect(await signedIn(t, res)).toBe(true);
		await t.close();
	});
});
