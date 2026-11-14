import assert from "node:assert/strict";
import { test } from "node:test";
import * as tracks from "../components/tracks/logic.ts";
import * as profile from "../components/profile/logic.ts";
import * as settings from "../components/settings/logic.ts";

test("web links become phone routes", () => {
	assert.equal(tracks.mobileRoute("/tracks/abc"), "/track/abc");
	assert.equal(tracks.mobileRoute("/tracks/abc/"), "/track/abc");
	assert.equal(tracks.mobileRoute("/tracks/new"), "/tracks/add");
	assert.equal(tracks.mobileRoute("/graph"), "/graph");
});

test("links to Tracks and to the pages the phone no longer has land on Tracks", () => {
	for (const href of ["/tracks", "/tracks/", "/today", "/notebook", "/progress", "/recall", "/cards", "/week", "/week?of=2026-11-02"]) assert.equal(tracks.mobileRoute(href), "/", href);
});

test("design link points at the web app", () => {
	assert.equal(tracks.designUrl("https://example.test/"), "https://example.test/tracks/new");
	assert.equal(tracks.designUrl(""), "https://renfy.app/tracks/new");
});

test("track lines use the right words", () => {
	assert.equal(tracks.progressLine({ done: 1, total: 1, unit: "problem" }), "1 of 1 problem");
	assert.equal(tracks.progressLine({ done: 3, total: 12, unit: "section" }), "3 of 12 sections");
	assert.equal(tracks.nextLine({ nextTitle: null, done: 3, total: 3 }), "All done");
	assert.equal(tracks.nextLine({ nextTitle: null, done: 0, total: 0 }), "No sections yet");
	assert.equal(tracks.nextLine({ nextTitle: "Vectors", done: 0, total: 3 }), "Next: Vectors");
});

test("a track keeps one colour and a matching picture", () => {
	const a = tracks.trackLook("d2l", "light");
	assert.equal(a.name, "cobalt");
	assert.equal(a.picture, "book-closed-cobalt");
	assert.equal(tracks.trackLook("x1", "dark").name, tracks.trackLook("x1", "light").name);
});

test("section buttons say start or continue, solve or read", () => {
	assert.equal(tracks.sectionActions({ kind: "problem", sessions: [], done: false }).primary, "Start solving");
	assert.equal(tracks.sectionActions({ kind: undefined, sessions: [{ id: "c", title: "t", updatedAt: "x" }], done: false }).primary, "Continue lesson");
	assert.equal(tracks.sectionActions({ kind: "problem", sessions: [], done: true }).untick, "Mark as not solved");
});

test("the chapter with the next section opens first", () => {
	const sec = (id: string) => ({ id }) as never;
	const view = {
		chapters: [
			{ chapter: 1, title: "a", sections: [sec("1.1")], done: 1, total: 1 },
			{ chapter: 2, title: "b", sections: [sec("2.1"), sec("2.2")], done: 0, total: 2 },
		],
		next: sec("2.1"),
	};
	assert.equal(tracks.defaultOpenChapter(view as never), 2);
	assert.equal(tracks.defaultOpenChapter({ chapters: [], next: null }), null);
	assert.equal(tracks.defaultOpenChapter({ ...view, next: null } as never), 1);
});

test("profile patch only holds what changed", () => {
	const before = profile.formFrom({ name: "Asha", bio: "", public: false, hide: [], hiddenTracks: [], sharedTakeaways: [], handle: null });
	assert.deepEqual(profile.profilePatch(before, before), {});
	const after = { ...before, handle: "Asha-K", isPublic: true, hide: profile.toggleBlock(before.hide, "map", false) };
	assert.deepEqual(profile.profilePatch(before, after), { handle: "asha-k", isPublic: true, hiddenBlocks: ["map"] });
	assert.deepEqual(profile.profilePatch({ ...before, handle: "x-y" }, { ...before, handle: "" }), { handle: null });
	assert.deepEqual(profile.toggleBlock(["map", "topics"], "map", true), ["topics"]);
});

test("profile handle rules", () => {
	assert.equal(profile.handleError(""), null);
	assert.equal(profile.handleError("asha-k"), null);
	assert.notEqual(profile.handleError("a"), null);
	assert.notEqual(profile.handleError("-bad-"), null);
	assert.equal(profile.sinceLine("2026-11"), "Learning since November 2026");
	assert.equal(profile.sinceLine(null), "");
});

test("plan sentences never talk about money used", () => {
	const now = new Date("2026-11-12T00:00:00Z");
	assert.equal(settings.planSentence({ plan: "trial", status: "trialing", periodEnd: "2026-11-17T00:00:00Z", cancelAtPeriodEnd: false }, now), "Free trial, until 17 November.");
	assert.equal(settings.planSentence({ plan: "trial", status: "trialing", periodEnd: "2026-11-01T00:00:00Z", cancelAtPeriodEnd: false }, now), "Your free trial has ended.");
	assert.equal(settings.planSentence({ plan: "trial", status: "trialing", periodEnd: null, cancelAtPeriodEnd: false }, now), "Free trial.");
	assert.equal(settings.planSentence({ plan: "steady", status: "active", periodEnd: "2026-12-12T00:00:00Z", cancelAtPeriodEnd: true }, now), "Steady. Ends on 12 December.");
	assert.equal(settings.planSentence({ plan: "daily", status: "past_due", periodEnd: null, cancelAtPeriodEnd: false }, now).startsWith("Daily."), true);
	assert.equal(settings.planSentence({ plan: "unlimited", status: "active", periodEnd: null, cancelAtPeriodEnd: false }, now), "Unlimited.");
});

test("plan buttons", () => {
	const b = { plan: "steady", stripeEnabled: true } as const;
	assert.equal(settings.showPlanButton(b, "daily"), true);
	assert.equal(settings.showPlanButton(b, "steady"), false);
	assert.equal(settings.showPlanButton(b, "trial"), false);
	assert.equal(settings.showPlanButton({ plan: "steady", stripeEnabled: false }, "daily"), false);
	assert.equal(settings.priceLine({ monthly: 19, yearly: 180 }, "year"), "$180 a year");
	assert.equal(settings.priceLine({ monthly: 19, yearly: null }, "year"), "$19 a month");
});

test("settings helpers", () => {
	assert.equal(settings.keyError("short"), "That key looks too short. Paste the whole key.");
	assert.equal(settings.keyError("x".repeat(40)), null);
	assert.equal(settings.deleteReady(" Delete "), true);
	assert.equal(settings.deleteReady("del"), false);
	assert.equal(settings.settingsPatch({ workoutMinutes: 30 } as never, "workoutMinutes", 30), null);
	assert.deepEqual(settings.settingsPatch({ workoutMinutes: 30 } as never, "workoutMinutes", 45), { workoutMinutes: 45 });
});

test("settings logic in free mode has no plans, prices or trial", () => {
	assert.equal(settings.billingVisible(false), false);
	assert.equal(settings.billingVisible(true), true);
	// A plan button never shows while Renfy is free, even with Stripe on.
	assert.equal(settings.showPlanButton({ plan: "free", stripeEnabled: true }, "steady", false), false);
	assert.equal(settings.showPlanButton({ plan: "free", stripeEnabled: true }, "steady", true), true);
	assert.equal(settings.showPlanButton({ plan: "trial", stripeEnabled: true }, "steady"), true);
	assert.equal(settings.planName("free"), "Free");
	assert.equal(settings.planSentence({ plan: "free", status: "active", periodEnd: null, cancelAtPeriodEnd: false }), "Renfy is free for you.");
	const free = { state: "ok", plan: "free", locked: false, percentUsed: 42, comesBack: "12 December", ownerName: "Renfy" } as const;
	assert.deepEqual(settings.meterWords(free), { title: "This month's free tutoring", sentence: "42% used. Comes back 12 December." });
	assert.deepEqual(settings.meterWords({ ...free, plan: "trial", comesBack: null, trialEnds: "17 November" }), { title: "Tutoring in your trial", sentence: "42% used. Your trial ends 17 November." });
	assert.deepEqual(settings.meterWords({ ...free, plan: "steady" }), { title: "Tutoring this month", sentence: "42% used. Comes back 12 December." });
	assert.equal(settings.meterWords({ ...free, percentUsed: null }), null);
});

test("a section's time in a row reads in hours and says a long one takes several sittings", () => {
	assert.equal(tracks.sectionTimeLine(35), "about 35 min");
	assert.equal(tracks.sectionTimeLine(60), "1 hour, over several sittings");
	assert.equal(tracks.sectionTimeLine(116), "1 hour 56 min, over several sittings");
	assert.equal(tracks.sectionTimeLine(120), "2 hours, over several sittings");
	assert.equal(tracks.sectionTimeLine(0), "");
});
