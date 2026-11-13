import { and, eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import type { AdminCosts, AdminInviteRequest, AdminLearning, AdminOverview, AdminRetention, AdminUserDetail, AdminUserRow } from "@renfy/core/contract";
import { aiUsage, chatMessages, chats, events, inviteRequests, publicProfiles, sectionProgress, sectionReviews, session, subscriptions, tracks, user } from "@renfy/db";
import { makeTestApp, type TestApp } from "./helpers.ts";
import { LIBRARY_ID } from "./ids.ts";

const NOW = new Date("2026-03-10T12:00:00Z"); // a Tuesday
const at = (s: string) => new Date(s.length === 10 ? `${s}T10:00:00Z` : s);

async function makeAdmin(t: TestApp) {
	const admin = await t.signUp("boss@example.com", "Boss");
	await t.db.update(user).set({ role: "admin", createdAt: at("2025-01-01") }).where(eq(user.id, admin.userId));
	await t.db.delete(events); // the sign-up event is not part of any scenario
	return admin;
}

async function seedUser(t: TestApp, id: string, createdAt: Date, plan = "trial", status = "trialing", interval: string | null = null) {
	await t.db.insert(user).values({ id, name: `Name ${id}`, email: `${id}@example.com`, createdAt, updatedAt: createdAt });
	await t.db.insert(subscriptions).values({ userId: id, plan, status, interval, startedAt: createdAt });
}

const ev = (t: TestApp, userId: string, name: string, when: string, platform = "web") =>
	t.db.insert(events).values({ userId, name: name, platform, createdAt: at(when) });

/** Three learners: A steady, B own key, C trial. */
async function seedScenario(t: TestApp) {
	await seedUser(t, "A", at("2026-03-02"), "steady", "active", "month");
	await seedUser(t, "B", at("2026-03-02T15:00:00Z"), "own_key", "active", "year");
	await seedUser(t, "C", at("2026-02-26"));

	await ev(t, "A", "signed_up", "2026-03-02");
	await ev(t, "B", "signed_up", "2026-03-02T15:00:00Z", "ios");
	await ev(t, "C", "signed_up", "2026-02-26");
	await ev(t, "A", "section_finished", "2026-03-04"); // inside A's 7 days
	await ev(t, "C", "section_finished", "2026-03-08"); // 10 days after C signed up
	await ev(t, "A", "review_answered", "2026-03-04");
	await ev(t, "A", "review_answered", "2026-03-04");
	await ev(t, "A", "recall_completed", "2026-03-06");
	await ev(t, "A", "section_finished", "2026-03-05");

	// B is active today only through a chat message
	await t.db.insert(chats).values({ id: "chat-b", userId: "B", purpose: "free", agent: "teacher", title: "Chat" });
	await t.db.insert(chatMessages).values({ id: "m1", chatId: "chat-b", seq: 0, role: "user", content: [], createdAt: at("2026-03-10T09:00:00Z") });

	// A is active on 5 March only through a progress update
	await t.db.insert(tracks).values({ id: "tr-a", userId: "A", code: "PY", title: "Python", origin: "library", libraryId: LIBRARY_ID, definition: { sections: [{ id: "1.1" }, { id: "1.2" }, { id: "1.3" }] } });
	await t.db.insert(sectionProgress).values([
		{ userId: "A", trackId: "tr-a", sectionKey: "1.1", done: true, doneAt: at("2026-03-04"), updatedAt: at("2026-03-04") },
		{ userId: "A", trackId: "tr-a", sectionKey: "1.2", done: true, doneAt: at("2026-03-05"), updatedAt: at("2026-03-05") },
	]);
	await t.db.insert(sectionReviews).values([
		{ id: "r1", userId: "A", trackId: "tr-a", sectionKey: "1.1", startedAt: at("2026-03-04"), verdict: "got" },
		{ id: "r2", userId: "A", trackId: "tr-a", sectionKey: "1.2", startedAt: at("2026-03-04"), verdict: "shaky" },
		{ id: "r3", userId: "A", trackId: "tr-a", sectionKey: "1.3", startedAt: at("2026-03-04"), verdict: null },
	]);

	const usage = (id: string, userId: string, work: string, usd: number, when: string, ownKey = false) =>
		({ id, userId, work, model: "m", usd, ownKey, createdAt: at(when) }) as const;
	await t.db.insert(aiUsage).values([
		usage("u1", "A", "turn", 1, "2026-03-04"),
		usage("u2", "A", "judge", 0.5, "2026-03-05"),
		usage("u3", "B", "turn", 2, "2026-03-05", true),
		usage("u4", "C", "design", 0.25, "2026-03-08"),
	]);
}

const value = (s: Array<{ day: string; value: number }>, day: string) => s.find((p) => p.day === day)?.value;

describe("admin access", () => {
	it("refuses signed-out visitors and learners", async () => {
		const t = await makeTestApp({ now: NOW });
		const learner = await t.signUp();
		for (const path of ["overview", "retention", "learning", "costs", "users", "invite-requests"]) {
			expect((await t.request(`/api/v1/admin/${path}`)).status).toBe(401);
			expect((await t.request(`/api/v1/admin/${path}`, { headers: learner.headers })).status).toBe(403);
		}
		const patch = await t.request(`/api/v1/admin/users/${learner.userId}`, { method: "PATCH", headers: learner.headers, json: { role: "admin" } });
		expect(patch.status).toBe(403);
		const [row] = await t.db.select().from(user).where(eq(user.id, learner.userId));
		expect(row?.role).toBe("learner");
	});
});

describe("overview", () => {
	it("is calm and complete for a brand-new database", async () => {
		const t = await makeTestApp({ now: NOW });
		const admin = await makeAdmin(t);
		const res = await t.request("/api/v1/admin/overview", { headers: admin.headers });
		expect(res.status).toBe(200);
		const o = await t.json<AdminOverview>(res);
		expect(o.signups).toHaveLength(30);
		expect(o.totals.newLearners).toBe(0);
		expect(o.totals.payingLearners).toBe(0);
		expect(o.totals.aiCostUsd).toBe(0);
		expect(o.totals.revenueUsd).toBeNull();
		expect(o.activationRate).toBe(0);
		expect(o.range).toEqual({ from: "2026-02-09", to: "2026-03-10" });
		const r = await t.json<AdminRetention>(await t.request("/api/v1/admin/retention", { headers: admin.headers }));
		expect(r.cohorts).toEqual([]);
		const c = await t.json<AdminCosts>(await t.request("/api/v1/admin/costs", { headers: admin.headers }));
		expect(c.topLearners).toEqual([]);
		const l = await t.json<AdminLearning>(await t.request("/api/v1/admin/learning", { headers: admin.headers }));
		expect(l.topTracks).toEqual([]);
		expect(l.funnel[0]).toEqual({ step: "Signed up", learners: 0 });
	});

	it("groups sign-ups by where they came from, with how many stayed and pay", async () => {
		const t = await makeTestApp({ now: NOW });
		const admin = await makeAdmin(t);
		await seedScenario(t); // A pays and finished sections, B pays and finished none, C is on the trial and finished one
		const fromSearch = { source: "google.com", medium: "search", campaign: "", landing: "/learn/javascript" };
		for (const id of ["A", "C"]) await t.db.update(events).set({ props: fromSearch }).where(and(eq(events.name, "signed_up"), eq(events.userId, id)));

		const o = await t.json<AdminOverview>(await t.request("/api/v1/admin/overview?days=14", { headers: admin.headers }));
		expect(o.signupSources).toEqual([
			{ source: "google.com", medium: "search", signups: 2, activated: 2, paying: 1 },
			{ source: "unknown", medium: "unknown", signups: 1, activated: 0, paying: 1 },
		]);

		const empty = await makeTestApp({ now: NOW });
		const boss = await makeAdmin(empty);
		expect((await empty.json<AdminOverview>(await empty.request("/api/v1/admin/overview", { headers: boss.headers }))).signupSources).toEqual([]);
	});

	it("clamps days to 7..365 and defaults to 30", async () => {
		const t = await makeTestApp({ now: NOW });
		const admin = await makeAdmin(t);
		const len = async (q: string) => (await t.json<AdminOverview>(await t.request(`/api/v1/admin/overview${q}`, { headers: admin.headers }))).signups.length;
		expect(await len("")).toBe(30);
		expect(await len("?days=1")).toBe(7);
		expect(await len("?days=9999")).toBe(365);
		expect(await len("?days=abc")).toBe(30);
		expect(await len("?days=14")).toBe(14);
	});

	it("counts sign-ups, active learners, activation, costs, plans and platforms", async () => {
		const t = await makeTestApp({ now: NOW });
		const admin = await makeAdmin(t);
		await seedScenario(t);
		const o = await t.json<AdminOverview>(await t.request("/api/v1/admin/overview?days=14", { headers: admin.headers }));

		expect(o.range).toEqual({ from: "2026-02-25", to: "2026-03-10" });
		expect(o.signups).toHaveLength(14);
		expect(value(o.signups, "2026-02-26")).toBe(1);
		expect(value(o.signups, "2026-03-02")).toBe(2);
		expect(o.totals.newLearners).toBe(3);
		expect(o.totals.learners).toBe(4); // plus the admin

		// learning events, messages to the tutor and progress updates make a learner active; signing up alone does not
		expect(value(o.dailyActive, "2026-02-26")).toBe(0);
		expect(value(o.dailyActive, "2026-03-02")).toBe(0);
		expect(value(o.dailyActive, "2026-03-04")).toBe(1);
		expect(value(o.dailyActive, "2026-03-05")).toBe(1); // A, through events and progress, counted once
		expect(value(o.dailyActive, "2026-03-08")).toBe(1);
		expect(value(o.dailyActive, "2026-03-10")).toBe(1); // B, chat message only
		expect(value(o.dailyActive, "2026-03-09")).toBe(0);
		expect(o.totals.activeToday).toBe(1);
		expect(o.totals.activeThisWeek).toBe(3); // 4 to 10 March: A, B, C

		expect(o.activationRate).toBeCloseTo(1 / 3, 3); // only A finished a section within 7 days
		expect(value(o.setsCompleted, "2026-03-05")).toBe(1);

		expect(o.totals.aiCostUsd).toBe(1.75); // B's own-key spend is left out
		expect(value(o.aiCostUsd, "2026-03-04")).toBe(1);
		expect(value(o.aiCostUsd, "2026-03-05")).toBe(0.5);
		expect(value(o.aiCostUsd, "2026-03-08")).toBe(0.25);

		expect(o.planMix).toEqual({ trial: 2, steady: 1, own_key: 1 });
		expect(o.totals.payingLearners).toBe(2);
		expect(o.platforms).toEqual({ web: 2, ios: 1 });
		expect(o.totals.revenueUsd).toBeNull();
	});

	it("works out revenue from active plans only when Stripe is on", async () => {
		const t = await makeTestApp({ now: NOW, env: { STRIPE_SECRET_KEY: "sk_test_x" } });
		const admin = await makeAdmin(t);
		await seedScenario(t);
		await seedUser(t, "D", at("2026-03-03"), "daily", "past_due", "month"); // not active: no revenue
		const o = await t.json<AdminOverview>(await t.request("/api/v1/admin/overview", { headers: admin.headers }));
		expect(o.totals.revenueUsd).toBe(24); // steady monthly 19 + own key yearly 60 / 12
	});

	it("uses UTC days at the edge of midnight", async () => {
		const t = await makeTestApp({ now: NOW });
		const admin = await makeAdmin(t);
		await seedUser(t, "E", at("2026-03-04T23:59:59Z"));
		await seedUser(t, "F", at("2026-03-05T00:00:00Z"));
		const o = await t.json<AdminOverview>(await t.request("/api/v1/admin/overview?days=14", { headers: admin.headers }));
		expect(value(o.signups, "2026-03-04")).toBe(1);
		expect(value(o.signups, "2026-03-05")).toBe(1);
	});
});

describe("retention", () => {
	it("groups learners by sign-up week and shows the share active in each week after", async () => {
		const t = await makeTestApp({ now: NOW });
		const admin = await makeAdmin(t);
		await seedScenario(t);
		const r = await t.json<AdminRetention>(await t.request("/api/v1/admin/retention?days=30", { headers: admin.headers }));
		expect(r.cohorts).toEqual([
			{ week: "2026-03-02", size: 2, retained: [0.5, 0.5] }, // A learns in week 0; B first does something on 10 March
			{ week: "2026-02-23", size: 1, retained: [0, 1, 0] }, // C only signs up in week 0 and learns on 8 March
		]);
	});

	it("never goes past eight weeks", async () => {
		const t = await makeTestApp({ now: new Date("2026-06-30T12:00:00Z") });
		const admin = await makeAdmin(t);
		await seedUser(t, "G", at("2026-03-02"));
		await ev(t, "G", "signed_up", "2026-03-02");
		const r = await t.json<AdminRetention>(await t.request("/api/v1/admin/retention?days=365", { headers: admin.headers }));
		expect(r.cohorts[0]?.retained).toHaveLength(9);
	});
});

describe("learning", () => {
	it("reports sections, reviews, pass rate, recall, tracks and the funnel", async () => {
		const t = await makeTestApp({ now: NOW });
		const admin = await makeAdmin(t);
		await seedScenario(t);
		await ev(t, "A", "onboarding_completed", "2026-03-02");
		await ev(t, "A", "track_added", "2026-03-02");
		const l = await t.json<AdminLearning>(await t.request("/api/v1/admin/learning?days=14", { headers: admin.headers }));
		expect(value(l.sectionsFinished, "2026-03-04")).toBe(1);
		expect(value(l.sectionsFinished, "2026-03-08")).toBe(1);
		expect(value(l.reviewsAnswered, "2026-03-04")).toBe(2);
		expect(value(l.reviewPassRate, "2026-03-04")).toBe(0.5); // one got, one shaky, the unjudged one ignored
		expect(value(l.reviewPassRate, "2026-03-05")).toBe(0);
		expect(value(l.recallDrills, "2026-03-06")).toBe(1);
		expect(l.topTracks).toEqual([{ libraryId: LIBRARY_ID, title: "Python", learners: 1, sectionsFinished: 2 }]);
		expect(l.funnel).toEqual([
			{ step: "Signed up", learners: 3 },
			{ step: "Finished setting up", learners: 1 },
			{ step: "Added a track", learners: 1 },
			{ step: "Started a lesson", learners: 0 },
			{ step: "Finished a section", learners: 2 },
			{ step: "Answered a review", learners: 1 },
		]);
	});
});

describe("costs", () => {
	it("leaves own-key spend out of totals but shows it by kind of work", async () => {
		const t = await makeTestApp({ now: NOW });
		const admin = await makeAdmin(t);
		await seedScenario(t);
		const c = await t.json<AdminCosts>(await t.request("/api/v1/admin/costs?days=14", { headers: admin.headers }));
		expect(value(c.byDay, "2026-03-05")).toBe(0.5);
		expect(c.byDay.reduce((s, p) => s + p.value, 0)).toBe(1.75);
		expect(c.byPlan).toEqual({ steady: 1.5, trial: 0.25 });
		expect(c.byWork).toEqual({ turn: 3, judge: 0.5, design: 0.25 });
		expect(c.topLearners).toEqual([
			{ userId: "A", email: "A@example.com", plan: "steady", usd: 1.5 },
			{ userId: "C", email: "C@example.com", plan: "trial", usd: 0.25 },
		]);
	});
});

describe("learners", () => {
	it("lists newest first, 50 at a time, with a cursor", async () => {
		const t = await makeTestApp({ now: NOW });
		const admin = await makeAdmin(t);
		const many = Array.from({ length: 55 }, (_, i) => ({
			id: `L${String(i).padStart(2, "0")}`,
			name: `Learner ${i}`,
			email: `l${i}@example.com`,
			createdAt: new Date(Date.UTC(2026, 0, 1, 0, i)),
			updatedAt: NOW,
		}));
		await t.db.insert(user).values(many);
		const first = await t.json<{ items: AdminUserRow[]; nextCursor: string | null }>(await t.request("/api/v1/admin/users", { headers: admin.headers }));
		expect(first.items).toHaveLength(50);
		expect(first.items[0]?.id).toBe("L54");
		expect(first.nextCursor).not.toBeNull();
		const second = await t.json<{ items: AdminUserRow[]; nextCursor: string | null }>(
			await t.request(`/api/v1/admin/users?cursor=${encodeURIComponent(first.nextCursor!)}`, { headers: admin.headers }),
		);
		expect(second.items.map((r) => r.id)).toEqual(["L04", "L03", "L02", "L01", "L00", admin.userId]);
		expect(second.nextCursor).toBeNull();
		const seen = new Set([...first.items, ...second.items].map((r) => r.id));
		expect(seen.size).toBe(56);
	});

	it("searches by email or name, filters by plan, and treats % literally", async () => {
		const t = await makeTestApp({ now: NOW });
		const admin = await makeAdmin(t);
		await seedScenario(t);
		const list = async (q: string) => (await t.json<{ items: AdminUserRow[] }>(await t.request(`/api/v1/admin/users${q}`, { headers: admin.headers }))).items;
		expect((await list("?q=b@exam")).map((r) => r.id)).toEqual(["B"]);
		expect((await list("?q=name%20c")).map((r) => r.id)).toEqual(["C"]);
		expect((await list("?plan=steady")).map((r) => r.id)).toEqual(["A"]);
		expect((await list("?plan=trial")).map((r) => r.id).sort()).toEqual([admin.userId, "C"].sort());
		expect(await list("?q=%25")).toEqual([]);
	});

	it("shows last activity and this period's spend on each row", async () => {
		const t = await makeTestApp({ now: NOW });
		const admin = await makeAdmin(t);
		await seedScenario(t);
		const { items } = await t.json<{ items: AdminUserRow[] }>(await t.request("/api/v1/admin/users", { headers: admin.headers }));
		const a = items.find((r) => r.id === "A")!;
		expect(a.plan).toBe("steady");
		expect(a.status).toBe("active");
		expect(a.lastActiveAt).toBe("2026-03-06T10:00:00.000Z");
		expect(a.usdThisPeriod).toBe(1.5);
		expect(items.find((r) => r.id === "B")?.usdThisPeriod).toBe(0);
		expect(items.find((r) => r.id === "B")?.lastActiveAt).toBe("2026-03-10T09:00:00.000Z");
	});

	it("shows a learner's detail, and 404 for an unknown id", async () => {
		const t = await makeTestApp({ now: NOW });
		const admin = await makeAdmin(t);
		await seedScenario(t);
		const d = await t.json<AdminUserDetail>(await t.request("/api/v1/admin/users/A", { headers: admin.headers }));
		expect(d.email).toBe("A@example.com");
		expect(d.tracks).toEqual([{ id: "tr-a", title: "Python", done: 2, total: 3 }]);
		expect(d.events[0]?.name).toBe("recall_completed");
		expect(d.events.map((e) => e.at)).toEqual([...d.events.map((e) => e.at)].sort().reverse());
		expect(d.budgetUsd).toBe(10);
		expect(d.budget.plan).toBe("steady");
		expect((await t.request("/api/v1/admin/users/nobody", { headers: admin.headers })).status).toBe(404);
		expect((await t.request("/api/v1/admin/users/nobody", { method: "PATCH", headers: admin.headers, json: { plan: "daily" } })).status).toBe(404);
	});

	it("changes a plan by hand and records plan_changed", async () => {
		const t = await makeTestApp({ now: NOW });
		const admin = await makeAdmin(t);
		await seedScenario(t);
		const res = await t.request("/api/v1/admin/users/C", { method: "PATCH", headers: admin.headers, json: { plan: "daily" } });
		expect(res.status).toBe(200);
		const d = await t.json<AdminUserDetail>(res);
		expect(d.plan).toBe("daily");
		expect(d.status).toBe("active");
		expect(d.budgetUsd).toBe(20);
		const [sub] = await t.db.select().from(subscriptions).where(eq(subscriptions.userId, "C"));
		expect(sub?.startedAt.toISOString()).toBe(NOW.toISOString());
		const [change] = (await t.db.select().from(events).where(eq(events.userId, "C"))).filter((e) => e.name === "plan_changed");
		expect(change?.props).toMatchObject({ from: "trial", to: "daily", by: "admin" });
		expect((await t.request("/api/v1/admin/users/C", { method: "PATCH", headers: admin.headers, json: { plan: "gold" } })).status).toBe(400);
	});

	it("creates a plan row for a learner who has none", async () => {
		const t = await makeTestApp({ now: NOW });
		const admin = await makeAdmin(t);
		await t.db.insert(user).values({ id: "N", name: "N", email: "n@example.com" });
		const res = await t.request("/api/v1/admin/users/N", { method: "PATCH", headers: admin.headers, json: { plan: "unlimited" } });
		expect((await t.json<AdminUserDetail>(res)).plan).toBe("unlimited");
	});

	it("promotes to admin and blocks a public profile", async () => {
		const t = await makeTestApp({ now: NOW });
		const admin = await makeAdmin(t);
		const other = await t.signUp();
		const res = await t.request(`/api/v1/admin/users/${other.userId}`, { method: "PATCH", headers: admin.headers, json: { role: "admin", profileBlocked: true } });
		expect((await t.json<AdminUserDetail>(res)).role).toBe("admin");
		const [profile] = await t.db.select().from(publicProfiles).where(eq(publicProfiles.userId, other.userId));
		expect(profile?.blocked).toBe(true);
		// and the new admin can now reach the admin area
		expect((await t.request("/api/v1/admin/overview", { headers: other.headers })).status).toBe(200);
		await t.request(`/api/v1/admin/users/${other.userId}`, { method: "PATCH", headers: admin.headers, json: { role: "learner", profileBlocked: false } });
		expect((await t.request("/api/v1/admin/overview", { headers: other.headers })).status).toBe(403);
		const [after] = await t.db.select().from(publicProfiles).where(eq(publicProfiles.userId, other.userId));
		expect(after?.blocked).toBe(false);
	});

	it("bans a learner, signs them out everywhere, and lets them back in when unbanned", async () => {
		const t = await makeTestApp({ now: NOW });
		const admin = await makeAdmin(t);
		const learner = await t.signUp();
		expect((await t.request("/api/v1/me", { headers: learner.headers })).status).toBe(200);
		const banned = await t.request(`/api/v1/admin/users/${learner.userId}`, { method: "PATCH", headers: admin.headers, json: { banned: true } });
		expect((await t.json<AdminUserDetail>(banned)).banned).toBe(true);
		expect(await t.db.select().from(session).where(eq(session.userId, learner.userId))).toHaveLength(0);
		expect((await t.request("/api/v1/me", { headers: learner.headers })).status).toBe(401);
		const back = await t.request(`/api/v1/admin/users/${learner.userId}`, { method: "PATCH", headers: admin.headers, json: { banned: false } });
		expect((await t.json<AdminUserDetail>(back)).banned).toBe(false);
	});

	it("will not let an admin ban or demote themselves", async () => {
		const t = await makeTestApp({ now: NOW });
		const admin = await makeAdmin(t);
		for (const json of [{ banned: true }, { role: "learner" }]) {
			const res = await t.request(`/api/v1/admin/users/${admin.userId}`, { method: "PATCH", headers: admin.headers, json });
			expect(res.status).toBe(400);
		}
		expect((await t.request("/api/v1/admin/overview", { headers: admin.headers })).status).toBe(200);
	});
});

describe("invite requests", () => {
	it("lists newest first and marks a request invited or dismissed", async () => {
		const t = await makeTestApp({ now: NOW });
		const admin = await makeAdmin(t);
		expect(await t.json(await t.request("/api/v1/admin/invite-requests", { headers: admin.headers }))).toEqual([]);
		await t.db.insert(inviteRequests).values([
			{ id: "i1", email: "old@example.com", createdAt: at("2026-03-01") },
			{ id: "i2", email: "new@example.com", note: "Hello", createdAt: at("2026-03-05") },
		]);
		const list = await t.json<AdminInviteRequest[]>(await t.request("/api/v1/admin/invite-requests", { headers: admin.headers }));
		expect(list.map((r) => r.id)).toEqual(["i2", "i1"]);
		expect(list[0]).toMatchObject({ email: "new@example.com", note: "Hello", status: "open" });
		const done = await t.request("/api/v1/admin/invite-requests/i2", { method: "PATCH", headers: admin.headers, json: { status: "invited" } });
		expect((await t.json<AdminInviteRequest>(done)).status).toBe("invited");
		const [row] = await t.db.select().from(inviteRequests).where(eq(inviteRequests.id, "i2"));
		expect(row?.handledAt).not.toBeNull();
		expect((await t.request("/api/v1/admin/invite-requests/nope", { method: "PATCH", headers: admin.headers, json: { status: "dismissed" } })).status).toBe(404);
		expect((await t.request("/api/v1/admin/invite-requests/i1", { method: "PATCH", headers: admin.headers, json: { status: "open" } })).status).toBe(400);
	});
});
