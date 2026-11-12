import { and, eq } from "drizzle-orm";
import { describe, expect, it, vi } from "vitest";
import { endpoints, type Me } from "@renfy/core/contract";
import { aiUsage, chats, events, inviteRequests, learnerSettings, ownKeys, publicProfiles, sectionReviews, subscriptions, tracks, user } from "@renfy/db";
import { rateLimit } from "../src/lib/rate-limit.ts";
import { dayInZone, isValidTimeZone, learnerToday, wallClockIso } from "../src/lib/time.ts";
import { admit, entitlement } from "../src/services/budget.ts";
import { courseViewFor, loadLearner, saveSectionUpdate } from "../src/services/learner.ts";
import { costOf, recordUsage } from "../src/services/metering.ts";
import { makeTestApp, type TestApp } from "./helpers.ts";

const get = (t: TestApp, path: string, headers?: Record<string, string>) => t.request(path, { headers: headers ?? {} });

/** A small track the learner owns. */
async function addTrack(t: TestApp, userId: string, id = crypto.randomUUID(), code = "TT") {
	const definition = {
		id: "template",
		code,
		title: "Test track",
		origin: "library",
		materials: [],
		sections: [
			{ id: "1.1", chapter: 1, chapterTitle: "One", title: "First", isIntro: false, words: 400 },
			{ id: "1.2", chapter: 1, chapterTitle: "One", title: "Second", isIntro: false, words: 400 },
			{ id: "1.3", chapter: 1, chapterTitle: "One", title: "Third", isIntro: false, words: 400 },
		],
	};
	await t.db.insert(tracks).values({ id, userId, code, title: "Test track", origin: "library", libraryId: "template", definition });
	return id;
}

describe("app basics", () => {
	it("answers /healthz with the security headers", async () => {
		const t = await makeTestApp();
		const res = await get(t, "/healthz");
		expect(res.status).toBe(200);
		expect(await t.json(res)).toEqual({ ok: true });
		expect(res.headers.get("x-content-type-options")).toBe("nosniff");
		expect(res.headers.get("referrer-policy")).toBe("same-origin");
		expect(res.headers.get("x-frame-options")).toBe("DENY");
	});

	it("puts the security headers on auth and error responses too", async () => {
		const t = await makeTestApp();
		const res = await get(t, "/api/v1/nothing-here");
		expect(res.status).toBe(404);
		expect(res.headers.get("x-frame-options")).toBe("DENY");
		const unauth = await get(t, "/api/v1/me");
		expect(unauth.headers.get("x-content-type-options")).toBe("nosniff");
	});

	it("allows credentialed CORS for the web origin only", async () => {
		const t = await makeTestApp();
		const ok = await t.request("/api/v1/me", { method: "OPTIONS", headers: { origin: t.env.WEB_ORIGIN, "access-control-request-method": "GET" } });
		expect(ok.headers.get("access-control-allow-origin")).toBe(t.env.WEB_ORIGIN);
		expect(ok.headers.get("access-control-allow-credentials")).toBe("true");
		const other = await t.request("/api/v1/me", { method: "OPTIONS", headers: { origin: "https://evil.example", "access-control-request-method": "GET" } });
		expect(other.headers.get("access-control-allow-origin")).toBeNull();
	});

	it("refuses a write from an untrusted browser origin", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const res = await t.request("/api/v1/me/settings", { method: "PATCH", headers: { ...me.headers, origin: "https://evil.example" }, json: { theme: "dark" } });
		expect(res.status).toBe(403);
	});
});

describe("sign-up and /me", () => {
	it("creates the learner's rows and reads /me", async () => {
		const t = await makeTestApp();
		const me = await t.signUp("ada@example.com", "Ada");
		const res = await get(t, "/api/v1/me", me.headers);
		expect(res.status).toBe(200);
		const body = await t.json<Me>(res);
		expect(body.user).toMatchObject({ id: me.userId, name: "Ada", email: "ada@example.com", role: "learner", timeZone: "UTC" });
		expect(body.settings).toEqual({ workoutMinutes: 30, weeklyHours: 5, reviewsEnabled: true, focusTrackId: null, theme: "system" });
		expect(body.onboarded).toBe(false);
		expect(body.profile).toEqual({ handle: null, isPublic: false });
		expect(body.budget).toMatchObject({ state: "ok", plan: "trial", percentUsed: 0, comesBack: null, trialEnds: "17 March" });

		const [sub] = await t.db.select().from(subscriptions).where(eq(subscriptions.userId, me.userId));
		expect(sub).toMatchObject({ plan: "trial", status: "trialing" });
		expect(sub!.startedAt.toISOString()).toBe("2026-03-10T12:00:00.000Z");
		expect(await t.db.select().from(learnerSettings).where(eq(learnerSettings.userId, me.userId))).toHaveLength(1);
		expect(await t.db.select().from(publicProfiles).where(eq(publicProfiles.userId, me.userId))).toHaveLength(1);
		const ev = await t.db.select().from(events).where(eq(events.userId, me.userId));
		expect(ev.map((e) => e.name)).toEqual(["signed_up"]);
	});

	it("keeps the learner's time zone, and falls back to UTC for a bad one", async () => {
		const t = await makeTestApp();
		const a = await t.signUp(undefined, "A", { timeZone: "Asia/Kolkata" });
		const b = await t.signUp(undefined, "B", { timeZone: "Not/AZone" });
		expect((await t.json<Me>(await get(t, "/api/v1/me", a.headers))).user.timeZone).toBe("Asia/Kolkata");
		expect((await t.json<Me>(await get(t, "/api/v1/me", b.headers))).user.timeZone).toBe("UTC");
	});

	it("records the platform that signed up", async () => {
		const t = await makeTestApp();
		const me = await t.signUp(undefined, "Phone", { headers: { "x-renfy-platform": "ios" } });
		const [e] = await t.db.select().from(events).where(eq(events.userId, me.userId));
		expect(e?.platform).toBe("ios");
	});

	it("works with the bearer token the phone uses", async () => {
		const t = await makeTestApp();
		const email = "phone@example.com";
		const res = await t.request("/api/auth/sign-up/email", { method: "POST", json: { name: "Phone", email, password: "correct horse battery" } });
		const token = res.headers.get("set-auth-token");
		expect(token).toBeTruthy();
		const me = await t.request("/api/v1/me", { headers: { authorization: `Bearer ${token}` } });
		expect(me.status).toBe(200);
	});

	it("rejects a short password", async () => {
		const t = await makeTestApp();
		const res = await t.request("/api/auth/sign-up/email", { method: "POST", headers: { origin: t.env.WEB_ORIGIN }, json: { name: "X", email: "x@example.com", password: "short" } });
		expect(res.status).toBe(400);
	});

	it("is 401 when signed out", async () => {
		const t = await makeTestApp();
		const res = await get(t, "/api/v1/me");
		expect(res.status).toBe(401);
		expect(await t.json(res)).toEqual({ error: "Sign in to continue" });
	});

	it("makes ADMIN_EMAILS accounts admins", async () => {
		const t = await makeTestApp({ env: { ADMIN_EMAILS: ["boss@example.com"] } });
		const boss = await t.signUp("Boss@Example.com", "Boss");
		expect((await t.json<Me>(await get(t, "/api/v1/me", boss.headers))).user.role).toBe("admin");
		const other = await t.signUp("other@example.com");
		expect((await t.json<Me>(await get(t, "/api/v1/me", other.headers))).user.role).toBe("learner");
	});

	it("honours SIGNUPS=closed and SIGNUPS=invite", async () => {
		const closed = await makeTestApp({ env: { SIGNUPS: "closed", ADMIN_EMAILS: ["boss@example.com"] } });
		const attempt = await closed.request("/api/auth/sign-up/email", { method: "POST", headers: { origin: closed.env.WEB_ORIGIN }, json: { name: "N", email: "new@example.com", password: "correct horse battery" } });
		expect(attempt.status).toBe(403);
		await closed.signUp("boss@example.com"); // admins can always get in

		const invite = await makeTestApp({ env: { SIGNUPS: "invite" } });
		const no = await invite.request("/api/auth/sign-up/email", { method: "POST", headers: { origin: invite.env.WEB_ORIGIN }, json: { name: "N", email: "guest@example.com", password: "correct horse battery" } });
		expect(no.status).toBe(403);
		await invite.db.insert(inviteRequests).values({ id: crypto.randomUUID(), email: "guest@example.com", status: "invited" });
		await invite.signUp("guest@example.com");
	});
});

describe("password reset", () => {
	it("prints the reset link to the log when no email provider is set", async () => {
		const t = await makeTestApp();
		const me = await t.signUp("reset@example.com", "Reset");
		const log = vi.spyOn(console, "log").mockImplementation(() => {});
		const res = await t.request("/api/auth/request-password-reset", { method: "POST", headers: { origin: t.env.WEB_ORIGIN }, json: { email: me.email, redirectTo: `${t.env.WEB_ORIGIN}/reset-password` } });
		await new Promise((r) => setTimeout(r, 100));
		const printed = log.mock.calls.map((c) => String(c[0])).join("\n");
		log.mockRestore();
		expect(res.status).toBe(200);
		expect(printed).toContain("to reset@example.com");
		expect(printed).toMatch(/reset-password/);
	});
});

describe("settings", () => {
	it("updates study settings, name and time zone", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const res = await t.request("/api/v1/me/settings", {
			method: "PATCH",
			headers: me.headers,
			json: { name: "Grace", timeZone: "America/Los_Angeles", workoutMinutes: 45, weeklyHours: 7, reviewsEnabled: false, theme: "dark" },
		});
		expect(res.status).toBe(200);
		const body = await t.json<Me>(res);
		expect(body.user).toMatchObject({ name: "Grace", timeZone: "America/Los_Angeles" });
		expect(body.settings).toMatchObject({ workoutMinutes: 45, weeklyHours: 7, reviewsEnabled: false, theme: "dark" });
		const again = await t.json<Me>(await get(t, "/api/v1/me", me.headers));
		expect(again.settings.theme).toBe("dark");
	});

	it("answers 400 with a plain message for a bad body", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const bad = await t.request("/api/v1/me/settings", { method: "PATCH", headers: me.headers, json: { workoutMinutes: 20 } });
		expect(bad.status).toBe(400);
		expect(typeof (await t.json<{ error: string }>(bad)).error).toBe("string");
		const zone = await t.request("/api/v1/me/settings", { method: "PATCH", headers: me.headers, json: { timeZone: "Nowhere/Land" } });
		expect(zone.status).toBe(400);
		const malformed = await t.request("/api/v1/me/settings", { method: "PATCH", headers: { ...me.headers, "content-type": "application/json" }, body: "{not json" });
		expect(malformed.status).toBe(400);
	});

	it("will not point the focus track at someone else's track", async () => {
		const t = await makeTestApp();
		const a = await t.signUp();
		const b = await t.signUp();
		const trackA = await addTrack(t, a.userId);
		const mine = await t.request("/api/v1/me/settings", { method: "PATCH", headers: a.headers, json: { focusTrackId: trackA } });
		expect(mine.status).toBe(200);
		const theirs = await t.request("/api/v1/me/settings", { method: "PATCH", headers: b.headers, json: { focusTrackId: trackA } });
		expect(theirs.status).toBe(400);
	});
});

describe("delete and export", () => {
	it("exports the learner's data without secrets or usage", async () => {
		const t = await makeTestApp();
		const me = await t.signUp("ada@example.com", "Ada");
		await addTrack(t, me.userId);
		await t.db.insert(ownKeys).values({ userId: me.userId, ciphertext: "SECRET-CIPHER", iv: "iv", tag: "tag", last4: "1234" });
		await recordUsage(t.db, { userId: me.userId, work: "turn", model: "claude-sonnet-5-5", usage: { input_tokens: 10 }, ownKey: false });
		const res = await get(t, "/api/v1/me/export", me.headers);
		expect(res.status).toBe(200);
		const text = await res.text();
		expect(text).not.toContain("SECRET-CIPHER");
		expect(text).not.toContain("password");
		const body = JSON.parse(text) as Record<string, unknown>;
		expect(body.account).toMatchObject({ email: "ada@example.com" });
		expect(body.tracks).toHaveLength(1);
		expect(body).not.toHaveProperty("aiUsage");
	});

	it("deletes the account and everything with it, and keeps others", async () => {
		const t = await makeTestApp();
		const a = await t.signUp();
		const b = await t.signUp();
		await addTrack(t, a.userId);
		await addTrack(t, b.userId);
		const res = await t.request("/api/v1/me", { method: "DELETE", headers: a.headers });
		expect(res.status).toBe(200);
		expect(await t.db.select().from(user).where(eq(user.id, a.userId))).toHaveLength(0);
		expect(await t.db.select().from(tracks).where(eq(tracks.userId, a.userId))).toHaveLength(0);
		expect(await t.db.select().from(tracks).where(eq(tracks.userId, b.userId))).toHaveLength(1);
		expect((await get(t, "/api/v1/me", a.headers)).status).toBe(401);
		const gone = await t.db.select().from(events).where(eq(events.name, "account_deleted"));
		expect(gone).toHaveLength(1);
		expect(gone[0]!.userId).toBeNull();
	});
});

describe("the contract is mounted", () => {
	const built = new Set(["me", "updateSettings", "deleteAccount", "exportData"]);

	function concrete(path: string) {
		return path.replace(/:[a-zA-Z]+/g, "x");
	}

	it("answers 401 to every learner and admin endpoint when signed out", async () => {
		const t = await makeTestApp();
		for (const [name, def] of Object.entries(endpoints)) {
			if (def.auth === "public") continue;
			const res = await t.request(concrete(def.path), { method: def.method });
			expect(res.status, name).toBe(401);
		}
	});

	it("has built every endpoint in the contract (none answers 501)", async () => {
		const t = await makeTestApp({ env: { ADMIN_EMAILS: ["boss@example.com"] } });
		const boss = await t.signUp("boss@example.com");
		const learner = await t.signUp();
		expect(built.size).toBeGreaterThan(0);
		for (const [name, def] of Object.entries(endpoints)) {
			if (name === "deleteAccount") continue; // would sign the learner out for the rest of the loop
			const who = def.auth === "admin" ? boss : learner;
			const res = await t.request(concrete(def.path), { method: def.method, headers: who.headers });
			expect(res.status, name).not.toBe(501);
		}
	});

	it("keeps admin endpoints from learners", async () => {
		const t = await makeTestApp();
		const learner = await t.signUp();
		for (const [name, def] of Object.entries(endpoints)) {
			if (def.auth !== "admin") continue;
			const res = await t.request(concrete(def.path), { method: def.method, headers: learner.headers });
			expect(res.status, name).toBe(403);
		}
	});
});

describe("learner days", () => {
	it("works out the day in a zone", () => {
		const now = new Date("2026-03-10T20:30:00Z");
		expect(learnerToday("UTC", now)).toBe("2026-03-10");
		expect(learnerToday("Asia/Kolkata", now)).toBe("2026-03-11"); // 02:00 next morning
		expect(learnerToday("America/Los_Angeles", now)).toBe("2026-03-10"); // 13:30
		expect(dayInZone("2026-03-11T06:30:00Z", "America/Los_Angeles")).toBe("2026-03-10");
		expect(dayInZone(new Date("2026-03-11T06:30:00Z"), "Asia/Kolkata")).toBe("2026-03-11");
		expect(learnerToday("Garbage/Zone", now)).toBe("2026-03-10");
		expect(isValidTimeZone("Asia/Kolkata")).toBe(true);
		expect(isValidTimeZone("Nope")).toBe(false);
	});

	it("shifts a moment so core's localDay reads the learner's wall clock", () => {
		expect(wallClockIso("2026-03-11T06:30:00.000Z", "America/Los_Angeles")).toBe("2026-03-10T23:30:00.000Z");
		expect(wallClockIso("2026-03-10T19:00:00.000Z", "Asia/Kolkata")).toBe("2026-03-11T00:30:00.000Z");
	});

	it("keeps a set finished at 23:30 local on that local day, in two zones", async () => {
		const t = await makeTestApp();
		const la = await t.signUp(undefined, "LA", { timeZone: "America/Los_Angeles" });
		const kol = await t.signUp(undefined, "Kolkata", { timeZone: "Asia/Kolkata" });
		const laTrack = await addTrack(t, la.userId, undefined, "LA");
		const kolTrack = await addTrack(t, kol.userId, undefined, "KO");

		// 23:30 on 10 March in Los Angeles (PDT) is 06:30 UTC on the 11th.
		const laNow = new Date("2026-03-11T06:30:00Z");
		t.setNow(laNow);
		const laView = await saveSectionUpdate(t.db, la.userId, laTrack, "1.1", { done: true }, laNow);
		const laState = await loadLearner(t.db, la.userId, laNow);
		expect(laState.today).toBe("2026-03-10");
		const laSection = laView!.chapters[0]!.sections[0]!;
		expect(laSection.doneAt).toBe(laNow.toISOString()); // the real moment, not a shifted one
		expect(laSection.review!.dueOn).toBe("2026-03-11"); // first review is a day after the 10th

		// 00:30 on 11 March in Kolkata is 19:00 UTC on the 10th.
		const kolNow = new Date("2026-03-10T19:00:00Z");
		const kolView = await saveSectionUpdate(t.db, kol.userId, kolTrack, "1.1", { done: true }, kolNow);
		const kolState = await loadLearner(t.db, kol.userId, kolNow);
		expect(kolState.today).toBe("2026-03-11");
		expect(kolView!.chapters[0]!.sections[0]!.review!.dueOn).toBe("2026-03-12");
		expect(kolState.tracks[0]!.view.chapters[0]!.sections[0]!.review!.dueOn).toBe("2026-03-12");
	});
});

describe("progress", () => {
	it("round-trips a tick, a takeaway and an untick", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const trackId = await addTrack(t, me.userId);
		const now = new Date("2026-03-10T12:00:00Z");

		const fresh = await courseViewFor(t.db, me.userId, trackId, now);
		expect(fresh).toMatchObject({ id: trackId, code: "TT", total: 3, done: 0 });
		expect(fresh!.next!.id).toBe("1.1");

		const ticked = await saveSectionUpdate(t.db, me.userId, trackId, "1.1", { done: true, takeaway: "  Vectors add tip to tail  " }, now);
		expect(ticked!.done).toBe(1);
		expect(ticked!.next!.id).toBe("1.2");
		const section = ticked!.chapters[0]!.sections[0]!;
		expect(section).toMatchObject({ done: true, takeaway: "Vectors add tip to tail", doneAt: now.toISOString(), takeawayAt: now.toISOString() });

		// a later tick keeps the first tick's time
		const later = new Date("2026-03-12T09:00:00Z");
		const again = await saveSectionUpdate(t.db, me.userId, trackId, "1.1", { done: true }, later);
		expect(again!.chapters[0]!.sections[0]!.doneAt).toBe(now.toISOString());

		// a review exists, then unticking clears reviews but keeps the takeaway
		await t.db.insert(sectionReviews).values({ id: crypto.randomUUID(), userId: me.userId, trackId, sectionKey: "1.1", startedAt: later, sure: 2, verdict: "got" });
		const withReview = await courseViewFor(t.db, me.userId, trackId, later);
		expect(withReview!.chapters[0]!.sections[0]!.reviewResults).toEqual([{ sure: 2, verdict: "got" }]);
		expect(withReview!.chapters[0]!.sections[0]!.review!.step).toBe(1);

		const unticked = await saveSectionUpdate(t.db, me.userId, trackId, "1.1", { done: false }, later);
		expect(unticked!.done).toBe(0);
		expect(unticked!.next!.id).toBe("1.1");
		const gone = unticked!.chapters[0]!.sections[0]!;
		expect(gone).toMatchObject({ done: false, takeaway: "Vectors add tip to tail", reviewResults: [] });
		expect(gone.doneAt).toBeUndefined();
		expect(await t.db.select().from(sectionReviews).where(eq(sectionReviews.trackId, trackId))).toHaveLength(0);

		// an empty takeaway clears it; a long one is cut to 500
		const cleared = await saveSectionUpdate(t.db, me.userId, trackId, "1.1", { takeaway: "   " }, later);
		expect(cleared!.chapters[0]!.sections[0]!.takeaway).toBeUndefined();
		const long = await saveSectionUpdate(t.db, me.userId, trackId, "1.2", { takeaway: "x".repeat(900) }, later);
		expect(long!.chapters[0]!.sections[1]!.takeaway).toHaveLength(500);
	});

	it("rebuilds lesson chats, workouts and reviews into the view", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const trackId = await addTrack(t, me.userId);
		const now = new Date("2026-03-10T12:00:00Z");
		const chat = (id: string, purpose: string, title: string) =>
			t.db.insert(chats).values({ id, userId: me.userId, trackId, sectionKey: "1.2", purpose, agent: "teacher", title, createdAt: now, updatedAt: now });
		await chat("lesson-1", "lesson", "TT 1.2: Second");
		await chat("work-1", "workout", "Practice: TT 1.2: Second");
		await chat("review-1", "review", "Review of TT 1.2: Second");
		await saveSectionUpdate(t.db, me.userId, trackId, "1.2", { done: true }, now);
		const later = new Date("2026-03-11T12:00:00Z");
		const view = await saveSectionUpdate(t.db, me.userId, trackId, "1.2", { reviewChatId: "review-1", reviewSure: 3 }, later);
		const s = view!.chapters[0]!.sections[1]!;
		expect(s.sessions.map((c) => c.id)).toEqual(["lesson-1"]);
		expect(s.practiceSessions.map((c) => c.id)).toEqual(["work-1"]);
		expect(s.worked).toBe(true);
		expect(s.reviewResults).toEqual([{ sure: 3 }]);
		expect(s.reviewDates).toEqual(["2026-03-11"]);
		const state = await loadLearner(t.db, me.userId, later);
		expect(state.chats).toHaveLength(3);
		expect(state.tracks).toHaveLength(1);
	});

	it("returns nothing for a track or section that is not the learner's", async () => {
		const t = await makeTestApp();
		const a = await t.signUp();
		const b = await t.signUp();
		const trackA = await addTrack(t, a.userId);
		const now = new Date("2026-03-10T12:00:00Z");
		expect(await courseViewFor(t.db, b.userId, trackA, now)).toBeNull();
		expect(await saveSectionUpdate(t.db, b.userId, trackA, "1.1", { done: true }, now)).toBeNull();
		expect(await saveSectionUpdate(t.db, a.userId, trackA, "9.9", { done: true }, now)).toBeNull();
		const stateB = await loadLearner(t.db, b.userId, now);
		expect(stateB.tracks).toHaveLength(0);
		expect((await courseViewFor(t.db, a.userId, trackA, now))!.done).toBe(0);
	});
});

describe("metering and the budget", () => {
	it("prices calls", () => {
		const sonnet = costOf("claude-sonnet-5-5", { input_tokens: 1_000_000, output_tokens: 100_000, cache_read_input_tokens: 500_000, cache_creation_input_tokens: 200_000, server_tool_use: { web_search_requests: 3 } });
		expect(sonnet.estimated).toBe(false);
		expect(sonnet.usd).toBeCloseTo(2 + 1 + 0.1 + 0.5 + 0.03, 6);
		const haiku = costOf("claude-haiku-5-5", { input_tokens: 1_000_000, output_tokens: 1_000_000 });
		expect(haiku.usd).toBeCloseTo(0.6, 6);
		expect(costOf("claude-sonnet-5-5-20261101", { input_tokens: 1_000_000 }).usd).toBeCloseTo(2, 6);
		expect(costOf("mystery-model", { input_tokens: 5 })).toEqual({ usd: 0.1, estimated: true });
	});

	it("records usage and skips empty calls", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const usd = await recordUsage(t.db, { userId: me.userId, chatId: "c1", work: "turn", model: "claude-sonnet-5-5", usage: { input_tokens: 1000, output_tokens: 500 }, ownKey: false });
		expect(usd).toBeCloseTo(0.007, 6);
		expect(await recordUsage(t.db, { userId: me.userId, work: "turn", model: "claude-sonnet-5-5", usage: {}, ownKey: false })).toBe(0);
		const rows = await t.db.select().from(aiUsage).where(eq(aiUsage.userId, me.userId));
		expect(rows).toHaveLength(1);
		expect(rows[0]).toMatchObject({ work: "turn", inputTokens: 1000, outputTokens: 500, ownKey: false, estimated: false });
	});

	it("moves a trial from ok to used to stopped, and lets a session in progress finish", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const { db, env } = t;
		const now = new Date("2026-03-11T12:00:00Z");

		const spend = (usd: number, at = now) => db.insert(aiUsage).values({ id: crypto.randomUUID(), userId: me.userId, work: "turn", model: "claude-sonnet-5-5", usd, createdAt: at });

		let ent = await entitlement(db, env, me.userId, now);
		expect(ent).toMatchObject({ plan: "trial", budgetUsd: 3, spentUsd: 0, state: "ok" });
		expect(await admit(db, env, me.userId, "turn", {}, now)).toEqual({ ok: true });

		await spend(1.5);
		ent = await entitlement(db, env, me.userId, now);
		expect(ent.publicBudget.percentUsed).toBe(50);
		expect(JSON.stringify(ent.publicBudget)).not.toMatch(/\$|usd|claude/i);

		// a chat the learner has spoken in, active a few minutes ago
		await db.insert(chats).values({ id: "live", userId: me.userId, purpose: "lesson", agent: "teacher", title: "Live", lastLearnerAt: new Date(now.getTime() - 5 * 60_000), updatedAt: new Date(now.getTime() - 5 * 60_000) });
		await db.insert(chats).values({ id: "old", userId: me.userId, purpose: "lesson", agent: "teacher", title: "Old", lastLearnerAt: new Date(now.getTime() - 3 * 3600_000), updatedAt: new Date(now.getTime() - 3 * 3600_000) });
		await db.insert(chats).values({ id: "silent", userId: me.userId, purpose: "lesson", agent: "teacher", title: "Silent", updatedAt: now });

		await spend(1.6); // 3.1 of 3
		ent = await entitlement(db, env, me.userId, now);
		expect(ent.state).toBe("used");
		expect(ent.publicBudget.percentUsed).toBe(100);
		expect(ent.publicBudget.notice).toMatchObject({ title: "You've used your trial tutoring" });

		expect(await admit(db, env, me.userId, "turn", { chatId: "live" }, now)).toEqual({ ok: true });
		expect(await admit(db, env, me.userId, "judge", { chatId: "live" }, now)).toEqual({ ok: true });
		for (const refused of [
			await admit(db, env, me.userId, "turn", {}, now), // a new lesson
			await admit(db, env, me.userId, "turn", { chatId: "old" }, now),
			await admit(db, env, me.userId, "turn", { chatId: "silent" }, now),
			await admit(db, env, me.userId, "design", { chatId: "live" }, now),
		]) {
			expect(refused).toMatchObject({ ok: false, status: 402, code: "budget_used" });
			expect((refused as { notice: { title: string } }).notice.title).toBe("You've used your trial tutoring");
		}

		await spend(1); // past the $1 allowance
		ent = await entitlement(db, env, me.userId, now);
		expect(ent.state).toBe("stopped");
		expect(await admit(db, env, me.userId, "turn", { chatId: "live" }, now)).toMatchObject({ ok: false, code: "budget_used" });
	});

	it("ends a trial after seven days, and does not count an own-key learner's usage", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const { db, env } = t;
		const after = new Date("2026-03-18T12:00:01Z");
		const ent = await entitlement(db, env, me.userId, after);
		expect(ent.state).toBe("used");
		expect(ent.publicBudget.notice?.title).toBe("Your free trial has ended");
		expect(ent.publicBudget.trialEnds).toBeUndefined();

		await db.update(subscriptions).set({ plan: "own_key", interval: "month", status: "active" }).where(eq(subscriptions.userId, me.userId));
		await db.insert(aiUsage).values({ id: crypto.randomUUID(), userId: me.userId, work: "turn", model: "claude-sonnet-5-5", usd: 50, ownKey: true });
		const own = await entitlement(db, env, me.userId, after);
		expect(own).toMatchObject({ budgetUsd: null, state: "ok" });
		expect(own.publicBudget.percentUsed).toBeNull();
		expect(await admit(db, env, me.userId, "turn", {}, after)).toEqual({ ok: true });
	});

	it("refills a paid plan on its anniversary and counts only this period", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const { db, env } = t;
		await db.update(subscriptions).set({ plan: "steady", interval: "month", status: "active" }).where(eq(subscriptions.userId, me.userId));
		await db.insert(aiUsage).values({ id: crypto.randomUUID(), userId: me.userId, work: "turn", model: "claude-sonnet-5-5", usd: 9, createdAt: new Date("2026-03-15T00:00:00Z") });
		const inPeriod = await entitlement(db, env, me.userId, new Date("2026-04-09T12:00:00Z"));
		expect(inPeriod).toMatchObject({ budgetUsd: 10, spentUsd: 9, state: "ok" });
		expect(inPeriod.publicBudget.comesBack).toBe("10 April");
		const next = await entitlement(db, env, me.userId, new Date("2026-04-10T12:00:01Z"));
		expect(next.spentUsd).toBe(0);
		expect(next.publicBudget.comesBack).toBe("10 May");
	});
});

describe("rate limit", () => {
	it("allows `limit` calls per window, then refuses, then starts over", async () => {
		const t = await makeTestApp();
		const start = new Date("2026-03-10T12:00:00Z");
		const at = (s: number) => new Date(start.getTime() + s * 1000);
		expect(await rateLimit(t.db, "k", 2, 60, at(0))).toBe(true);
		expect(await rateLimit(t.db, "k", 2, 60, at(10))).toBe(true);
		expect(await rateLimit(t.db, "k", 2, 60, at(20))).toBe(false);
		expect(await rateLimit(t.db, "other", 2, 60, at(20))).toBe(true);
		expect(await rateLimit(t.db, "k", 2, 60, at(61))).toBe(true);
		expect(await rateLimit(t.db, "k", 2, 60, at(62))).toBe(true);
		expect(await rateLimit(t.db, "k", 2, 60, at(63))).toBe(false);
	});
});

describe("another learner's data", () => {
	it("is just not there for learner B", async () => {
		const t = await makeTestApp();
		const a = await t.signUp();
		const b = await t.signUp();
		const trackA = await addTrack(t, a.userId);
		await saveSectionUpdate(t.db, a.userId, trackA, "1.1", { done: true, takeaway: "mine" }, new Date());
		const stateB = await loadLearner(t.db, b.userId, new Date());
		expect(stateB.tracks).toHaveLength(0);
		expect(stateB.chats).toHaveLength(0);
		expect(await courseViewFor(t.db, b.userId, trackA, new Date())).toBeNull();
		const [still] = await t.db.select().from(tracks).where(and(eq(tracks.id, trackA)));
		expect(still?.userId).toBe(a.userId);
	});
});
