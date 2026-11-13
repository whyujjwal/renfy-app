import assert from "node:assert/strict";
import { test } from "node:test";
import type { NotebookItem } from "@renfy/core/notebook";
import type { RecallCard } from "@renfy/core/recall";
import * as tracks from "../components/tracks/logic.ts";
import { notebookRows } from "../components/notebook/logic.ts";
import * as recall from "../components/recall/logic.ts";
import * as progress from "../components/progress/logic.ts";
import * as week from "../components/week/logic.ts";
import * as profile from "../components/profile/logic.ts";
import * as settings from "../components/settings/logic.ts";

test("web links become phone routes", () => {
	assert.equal(tracks.mobileRoute("/tracks/abc"), "/track/abc");
	assert.equal(tracks.mobileRoute("/tracks/abc/"), "/track/abc");
	assert.equal(tracks.mobileRoute("/recall"), "/recall");
	assert.equal(tracks.mobileRoute("/tracks/new"), "/tracks/add");
	assert.equal(tracks.mobileRoute("/week?of=2026-11-02"), "/week?of=2026-11-02");
});

test("design link points at the web app", () => {
	assert.equal(tracks.designUrl("https://example.test/"), "https://example.test/tracks/new");
	assert.equal(tracks.designUrl(""), "https://renfy.app/tracks/new");
});

test("track lines use the right words", () => {
	assert.equal(tracks.progressLine({ done: 1, total: 1, unit: "problem" }), "1 of 1 problem");
	assert.equal(tracks.progressLine({ done: 3, total: 12, unit: "section" }), "3 of 12 sections");
	assert.equal(tracks.dueLine(0), "");
	assert.equal(tracks.dueLine(1), "1 review due");
	assert.equal(tracks.dueLine(4), "4 reviews due");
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

const item = (id: string, text: string, at: string | null, trackId: string | null = "t1"): NotebookItem => ({
	id, text, at, trackId, trackTitle: trackId ? "Linear algebra" : null, unit: "section", source: "Section 1.1: Vectors", kind: "section", href: null,
});

test("notebook rows have month headings and respect search and track", () => {
	const items = [item("a", "A vector has a direction", "2026-11-05T10:00:00Z"), item("b", "Matrices move vectors", "2026-10-02T10:00:00Z", "t2"), item("c", "Old note", null)];
	const all = notebookRows(items, {});
	assert.deepEqual(all.map((r) => r.type), ["month", "item", "month", "item", "month", "item"]);
	const found = notebookRows(items, { query: "DIRECTION" });
	assert.equal(found.filter((r) => r.type === "item").length, 1);
	assert.equal(notebookRows(items, { trackId: "t2" }).filter((r) => r.type === "item").length, 1);
	assert.deepEqual(notebookRows([], {}), []);
});

const card = (key: string): RecallCard => ({ key, trackId: "t", trackTitle: "T", source: "s", text: key, step: 0, due: "2026-11-12", overdue: 0 });

test("recall: a not yet card comes back once and is only saved the first time", () => {
	let d = recall.begin([card("a:1"), card("b:1")]);
	let s = recall.answer(d, "not-yet");
	assert.deepEqual(s.save, { key: "a:1", answer: "not-yet" });
	d = s.drill;
	s = recall.answer(d, "had");
	assert.deepEqual(s.save, { key: "b:1", answer: "had" });
	d = s.drill;
	assert.equal(recall.finished(d), false);
	s = recall.answer(d, "not-yet");
	assert.equal(s.save, null);
	assert.equal(recall.finished(s.drill), true);
	assert.equal(recall.summaryLine(s.drill), "You had 1 of 2. The rest come back tomorrow.");
	assert.equal(recall.fraction(s.drill), 1);
});

test("recall: empty set", () => {
	const d = recall.begin([]);
	assert.equal(recall.finished(d), true);
	assert.equal(recall.fraction(d), 0);
	assert.equal(recall.summaryLine(d), "");
});

test("calendar colours and grid", () => {
	assert.equal(progress.levelColor(0, "#2f5bff", "#eee"), "#eee");
	assert.equal(progress.levelColor(4, "#2f5bff", "#eee"), "rgba(47, 91, 255, 1)");
	assert.equal(progress.withAlpha("nothex", 0.5), "nothex");
	const grid = progress.gridFromDays([{ day: "2026-11-12", level: 2 }], "2026-11-12", 26);
	assert.equal(grid.length, 26);
	assert.ok(grid.every((c) => c.length === 7));
	// 2026-11-12 is a Thursday: Monday-first, so the last column has 4 days then nothing.
	const last = grid[25]!;
	assert.deepEqual(last.map((c) => c !== null), [true, true, true, true, false, false, false]);
	assert.equal(last[3]?.day, "2026-11-12");
	assert.equal(last[3]?.level, 2);
	assert.equal(grid[0]![0]?.day, "2026-05-18");
});

test("progress sentences", () => {
	assert.equal(progress.streakLine({ current: 0, studiedToday: false }), "Study today to start a run of days.");
	assert.equal(progress.streakLine({ current: 1, studiedToday: true }), "You have studied 1 day in a row.");
	assert.match(progress.streakLine({ current: 3, studiedToday: false }), /up to yesterday/);
	assert.equal(progress.weekLine({ days: 2, minutes: 90, goalMinutes: 180 }), "2 days studied, 1.5 h of 3 h planned.");
});

test("log entry validation", () => {
	assert.deepEqual(progress.logBody({ kind: "read", what: " ", minutes: "", takeaway: "" }), { ok: false, error: "Say what you did." });
	const bad = progress.logBody({ kind: "read", what: "A chapter", minutes: "1.5", takeaway: "" });
	assert.equal(bad.ok, false);
	const ok = progress.logBody({ kind: "weird", what: "A chapter", minutes: "25", takeaway: " idea " });
	assert.deepEqual(ok, { ok: true, body: { kind: "other", what: "A chapter", minutes: 25, takeaway: "idea" } });
});

test("timeline can show takeaways only", () => {
	const days = [
		{ day: "2026-11-12", label: "Thu", items: [{ id: "1", takeaway: "x" }, { id: "2" }] },
		{ day: "2026-11-11", label: "Wed", items: [{ id: "3" }] },
	] as never;
	const only = progress.visibleTimeline(days, true);
	assert.equal(only.length, 1);
	assert.equal(only[0]!.items.length, 1);
	assert.equal(progress.visibleTimeline(days, false).length, 2);
});

test("week links", () => {
	assert.equal(week.weekOf("/week?of=2026-11-02"), "2026-11-02");
	assert.equal(week.weekOf(null), undefined);
	assert.equal(week.weekOf("/week"), undefined);
	assert.equal(week.reflectionChanged("a ", "a"), false);
	assert.equal(week.reflectionChanged("a", "b"), true);
	const text = week.weekAsText({ range: "9 to 15 Nov 2026", summary: "Good.", groups: [{ trackTitle: null, items: [{ label: "Lesson", title: "Vectors" }] }], takeaways: [{ text: "t" }], reflection: "" });
	assert.match(text, /Other\n- Lesson: Vectors/);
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

test("sentences are joined with full stops", () => {
	assert.equal(progress.sentences(["2 sections in the last 4 weeks", null, "About 18 weeks to go at this pace."]), "2 sections in the last 4 weeks. About 18 weeks to go at this pace.");
	assert.equal(progress.sentences([null, ""]), "");
});

test("recall says days in words", () => {
	assert.equal(recall.dayWords("2026-11-13"), "13 November");
	assert.equal(recall.comesBackLine("2026-12-02"), "The next takeaway comes back on 2 December.");
	assert.match(recall.comesBackLine(null), /Write a takeaway/);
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
