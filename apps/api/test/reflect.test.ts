import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import type { RecallView } from "@renfy/core/contract";
import type { LogEntry } from "@renfy/core/learning-log";
import type { NotebookView } from "@renfy/core/notebook";
import type { ProgressView } from "@renfy/core/progress";
import type { WeekReview } from "@renfy/core/week-review";
import { chatMessages, chats, events, learningLog, recallCards, tracks } from "@renfy/db";
import { saveSectionUpdate } from "../src/services/learner.ts";
import { makeTestApp, type SignedUp, type TestApp } from "./helpers.ts";

const get = (t: TestApp, path: string, me?: SignedUp) => t.request(path, { headers: me?.headers ?? {} });
const send = (t: TestApp, method: string, path: string, me: SignedUp | undefined, json?: unknown) =>
	t.request(path, { method, headers: me?.headers ?? {}, ...(json !== undefined && method !== "GET" && method !== "DELETE" ? { json } : {}) });

async function addTrack(t: TestApp, userId: string, id: string = crypto.randomUUID(), code = "TT") {
	const definition = {
		id: "template",
		code,
		title: "Test track",
		origin: "library",
		materials: [],
		sections: [
			{ id: "1.1", chapter: 1, chapterTitle: "One", title: "First", isIntro: false, words: 400 },
			{ id: "1.2", chapter: 1, chapterTitle: "One", title: "Second", isIntro: false, words: 400 },
		],
	};
	await t.db.insert(tracks).values({ id, userId, code, title: "Test track", origin: "library", libraryId: "template", definition });
	return id;
}

/** Finish a section with a takeaway at the test clock's current moment. */
async function finish(t: TestApp, userId: string, trackId: string, key: string, takeaway?: string) {
	const now = t.deps.now!();
	await saveSectionUpdate(t.db, userId, trackId, key, { done: true, ...(takeaway ? { takeaway } : {}) }, now);
}

describe("sign-in", () => {
	it("answers 401 to every endpoint when signed out", async () => {
		const t = await makeTestApp();
		const calls: Array<[string, string]> = [
			["GET", "/api/v1/recall"],
			["POST", "/api/v1/recall/answers"],
			["POST", "/api/v1/recall/finish"],
			["GET", "/api/v1/notebook"],
			["GET", "/api/v1/notebook/markdown"],
			["GET", "/api/v1/progress"],
			["GET", "/api/v1/week"],
			["PUT", "/api/v1/week/reflection"],
			["POST", "/api/v1/log"],
			["PATCH", "/api/v1/log/x"],
			["DELETE", "/api/v1/log/x"],
			["GET", "/api/v1/profile"],
			["PATCH", "/api/v1/profile"],
		];
		for (const [method, path] of calls) expect((await send(t, method, path, undefined, {})).status, `${method} ${path}`).toBe(401);
	});
});

describe("empty states", () => {
	it("a brand-new learner gets empty but well-formed views", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const recall = await t.json<RecallView>(await get(t, "/api/v1/recall", me));
		expect(recall).toEqual({ cards: [], dueCount: 0, nextDue: null });
		const nb = await t.json<NotebookView>(await get(t, "/api/v1/notebook", me));
		expect(nb).toEqual({ items: [], tracks: [] });
		const md = await get(t, "/api/v1/notebook/markdown", me);
		expect(md.headers.get("content-type")).toContain("text/markdown");
		expect(await md.text()).toContain("Nothing written yet");
		const progress = await t.json<ProgressView>(await get(t, "/api/v1/progress", me));
		expect(progress.empty).toBe(true);
		expect(progress.tracks).toEqual([]);
		expect(progress.timeline).toEqual([]);
		const week = await t.json<WeekReview>(await get(t, "/api/v1/week", me));
		expect(week.empty).toBe(true);
		expect(week.reflection).toBe("");
	});
});

describe("recall", () => {
	it("makes a card from a takeaway, due the next day, and moves it up the ladder", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const trackId = await addTrack(t, me.userId);
		await finish(t, me.userId, trackId, "1.1", "Gradients point uphill");

		// Written today: nothing is due yet, but the card waits for tomorrow.
		let view = await t.json<RecallView>(await get(t, "/api/v1/recall", me));
		expect(view.dueCount).toBe(0);
		expect(view.nextDue).toBe("2026-03-11");

		t.setNow(new Date("2026-03-11T12:00:00Z"));
		view = await t.json<RecallView>(await get(t, "/api/v1/recall", me));
		expect(view.dueCount).toBe(1);
		expect(view.cards[0]).toMatchObject({ key: `${trackId}:1.1`, text: "Gradients point uphill", step: 0, overdue: 0 });

		const ok = await send(t, "POST", "/api/v1/recall/answers", me, { key: `${trackId}:1.1`, answer: "had" });
		expect(ok.status).toBe(200);
		const [row] = await t.db.select().from(recallCards).where(eq(recallCards.userId, me.userId));
		expect(row).toMatchObject({ cardKey: `${trackId}:1.1`, step: 1, due: "2026-03-14" });
		view = await t.json<RecallView>(await get(t, "/api/v1/recall", me));
		expect(view.dueCount).toBe(0);
		expect(view.nextDue).toBe("2026-03-14");

		// "Not yet" sends it back to tomorrow.
		t.setNow(new Date("2026-03-14T12:00:00Z"));
		await send(t, "POST", "/api/v1/recall/answers", me, { key: `${trackId}:1.1`, answer: "not-yet" });
		const [again] = await t.db.select().from(recallCards).where(eq(recallCards.userId, me.userId));
		expect(again).toMatchObject({ step: 0, due: "2026-03-15" });
	});

	it("refuses a bad body, an unknown card and another learner's card", async () => {
		const t = await makeTestApp();
		const a = await t.signUp();
		const b = await t.signUp();
		const trackId = await addTrack(t, a.userId);
		await finish(t, a.userId, trackId, "1.1", "A takeaway");
		t.setNow(new Date("2026-03-11T12:00:00Z"));
		const key = `${trackId}:1.1`;

		expect((await send(t, "POST", "/api/v1/recall/answers", a, { key, answer: "maybe" })).status).toBe(400);
		expect((await send(t, "POST", "/api/v1/recall/answers", a, { key: "nope:1.1", answer: "had" })).status).toBe(404);
		// B guesses A's card key.
		expect((await send(t, "POST", "/api/v1/recall/answers", b, { key, answer: "had" })).status).toBe(404);
		expect(await t.db.select().from(recallCards)).toHaveLength(0);
		const bView = await t.json<RecallView>(await get(t, "/api/v1/recall", b));
		expect(bView.cards).toEqual([]);
	});

	it("counts a finished drill as two minutes of study today", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		expect((await send(t, "POST", "/api/v1/recall/finish", me, { answered: 0 })).status).toBe(400);
		expect((await send(t, "POST", "/api/v1/recall/finish", me, { answered: 4 })).status).toBe(200);
		const [entry] = await t.db.select().from(learningLog).where(eq(learningLog.userId, me.userId));
		expect(entry).toMatchObject({ kind: "practice", what: "Recalled 4 takeaways", minutes: 2, day: "2026-03-10" });
		const ev = await t.db.select().from(events).where(eq(events.name, "recall_completed"));
		expect(ev).toHaveLength(1);
		const progress = await t.json<ProgressView>(await get(t, "/api/v1/progress", me));
		expect(progress.empty).toBe(false);
		expect(progress.streak.current).toBe(1);
	});
});

describe("notebook", () => {
	it("lists takeaways, filters by search and track, and exports markdown", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const one = await addTrack(t, me.userId, "track-one", "ONE");
		const two = await addTrack(t, me.userId, "track-two", "TWO");
		await finish(t, me.userId, one, "1.1", "Eigenvalues scale vectors");
		t.setNow(new Date("2026-03-10T13:00:00Z"));
		await finish(t, me.userId, two, "1.2", "A closure remembers its scope");
		t.setNow(new Date("2026-03-10T14:00:00Z"));
		await send(t, "POST", "/api/v1/log", me, { kind: "read", what: "Read a paper", takeaway: "Loose note" });

		const all = await t.json<NotebookView>(await get(t, "/api/v1/notebook", me));
		expect(all.items.map((i) => i.text)).toEqual(["Loose note", "A closure remembers its scope", "Eigenvalues scale vectors"]);
		expect(all.items[2]!.at).toBe("2026-03-10T12:00:00.000Z");
		expect(all.tracks.map((x) => x.id).sort()).toEqual(["track-one", "track-two"]);

		const q = await t.json<NotebookView>(await get(t, "/api/v1/notebook?q=closure", me));
		expect(q.items.map((i) => i.text)).toEqual(["A closure remembers its scope"]);
		expect(q.tracks).toHaveLength(2);
		const byTrack = await t.json<NotebookView>(await get(t, "/api/v1/notebook?track=track-one", me));
		expect(byTrack.items.map((i) => i.text)).toEqual(["Eigenvalues scale vectors"]);

		const md = await get(t, "/api/v1/notebook/markdown", me);
		expect(md.headers.get("content-disposition")).toContain("renfy-notebook-2026-03-10.md");
		const text = await md.text();
		expect(text).toContain("## Test track");
		expect(text).toContain("- Eigenvalues scale vectors");
		expect(text).toContain("## Other study");
	});

	it("never shows another learner's takeaways", async () => {
		const t = await makeTestApp();
		const a = await t.signUp();
		const b = await t.signUp();
		const trackId = await addTrack(t, a.userId);
		await finish(t, a.userId, trackId, "1.1", "Private to A");
		const asB = await t.json<NotebookView>(await get(t, `/api/v1/notebook?track=${trackId}`, b));
		expect(asB.items).toEqual([]);
		expect(await (await get(t, "/api/v1/notebook/markdown", b)).text()).not.toContain("Private to A");
	});
});

describe("learning log", () => {
	it("adds, edits and deletes an entry", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const trackId = await addTrack(t, me.userId);
		const bad = await send(t, "POST", "/api/v1/log", me, { kind: "read", what: "   " });
		expect(bad.status).toBe(400);
		expect((await send(t, "POST", "/api/v1/log", me, { kind: "nope", what: "x" })).status).toBe(400);

		const made = await send(t, "POST", "/api/v1/log", me, { kind: "watch", what: "A lecture", minutes: 40, trackId, takeaway: "Rank matters" });
		expect(made.status).toBe(201);
		const entry = await t.json<LogEntry>(made);
		expect(entry).toMatchObject({ kind: "watch", what: "A lecture", minutes: 40, trackId, takeaway: "Rank matters", day: "2026-03-10" });

		const edited = await send(t, "PATCH", `/api/v1/log/${entry.id}`, me, { minutes: 50, takeaway: "" });
		expect(edited.status).toBe(200);
		const after = await t.json<LogEntry>(edited);
		expect(after.minutes).toBe(50);
		expect(after.takeaway).toBeUndefined();
		expect(after.what).toBe("A lecture");

		expect((await send(t, "DELETE", `/api/v1/log/${entry.id}`, me)).status).toBe(200);
		expect(await t.db.select().from(learningLog)).toHaveLength(0);
		expect((await send(t, "DELETE", `/api/v1/log/${entry.id}`, me)).status).toBe(404);
	});

	it("gives learner B a 404 on learner A's entry and track", async () => {
		const t = await makeTestApp();
		const a = await t.signUp();
		const b = await t.signUp();
		const trackId = await addTrack(t, a.userId);
		const entry = await t.json<LogEntry>(await send(t, "POST", "/api/v1/log", a, { kind: "read", what: "A's reading" }));

		expect((await send(t, "PATCH", `/api/v1/log/${entry.id}`, b, { what: "hijacked" })).status).toBe(404);
		expect((await send(t, "DELETE", `/api/v1/log/${entry.id}`, b)).status).toBe(404);
		expect((await send(t, "POST", "/api/v1/log", b, { kind: "read", what: "mine", trackId })).status).toBe(404);
		const [row] = await t.db.select().from(learningLog).where(eq(learningLog.id, entry.id));
		expect(row!.what).toBe("A's reading");
		// And B cannot point their own entry at A's track by editing.
		const own = await t.json<LogEntry>(await send(t, "POST", "/api/v1/log", b, { kind: "read", what: "B's reading" }));
		expect((await send(t, "PATCH", `/api/v1/log/${own.id}`, b, { trackId })).status).toBe(404);
	});
});

describe("progress and the learner's own midnight", () => {
	it("puts a 23:30 finish on the learner's own day in Asia/Kolkata", async () => {
		// 18:00Z is 23:30 on 10 March in Kolkata; UTC is also still 10 March.
		const t = await makeTestApp({ now: new Date("2026-03-10T18:00:00Z") });
		const me = await t.signUp(undefined, "Kolkata", { timeZone: "Asia/Kolkata" });
		const trackId = await addTrack(t, me.userId);
		await finish(t, me.userId, trackId, "1.1", "Late night");
		let p = await t.json<ProgressView>(await get(t, "/api/v1/progress", me));
		expect(p.today).toBe("2026-03-10");
		expect(p.timeline[0]!.day).toBe("2026-03-10");
		expect(p.timeline[0]!.items[0]!.at).toBe("2026-03-10T18:00:00.000Z");

		// 45 minutes later it is 00:15 on 11 March for her, still 10 March in UTC.
		t.setNow(new Date("2026-03-10T18:45:00Z"));
		p = await t.json<ProgressView>(await get(t, "/api/v1/progress", me));
		expect(p.today).toBe("2026-03-11");
		expect(p.streak.current).toBe(1);
		expect(p.timeline.map((d) => d.day)).toEqual(["2026-03-10"]);
		const week = await t.json<WeekReview>(await get(t, "/api/v1/week", me));
		expect(week.days.find((d) => d.day === "2026-03-10")?.studied).toBe(true);
		expect(week.days.find((d) => d.day === "2026-03-11")?.isToday).toBe(true);
	});

	it("puts a 23:30 finish on the learner's own day in America/Los_Angeles", async () => {
		// 06:30Z on 11 March is 23:30 on 10 March in Los Angeles (UTC-7 after the 8 March change).
		const t = await makeTestApp({ now: new Date("2026-03-11T06:30:00Z") });
		const me = await t.signUp(undefined, "LA", { timeZone: "America/Los_Angeles" });
		const trackId = await addTrack(t, me.userId);
		await finish(t, me.userId, trackId, "1.1", "Evening");
		const p = await t.json<ProgressView>(await get(t, "/api/v1/progress", me));
		expect(p.today).toBe("2026-03-10");
		expect(p.streak.current).toBe(1);
		expect(p.timeline[0]!.day).toBe("2026-03-10");
		const week = await t.json<WeekReview>(await get(t, "/api/v1/week", me));
		expect(week.days.find((d) => d.day === "2026-03-10")).toMatchObject({ studied: true, isToday: true });
		const nb = await t.json<NotebookView>(await get(t, "/api/v1/notebook", me));
		expect(nb.items[0]!.at).toBe("2026-03-11T06:30:00.000Z");
		// The card for that takeaway comes due on the learner's 11 March, which is 07:00Z.
		t.setNow(new Date("2026-03-11T06:59:00Z"));
		expect((await t.json<RecallView>(await get(t, "/api/v1/recall", me))).dueCount).toBe(0);
		t.setNow(new Date("2026-03-11T07:01:00Z"));
		expect((await t.json<RecallView>(await get(t, "/api/v1/recall", me))).dueCount).toBe(1);
	});

	it("counts a lesson the learner talked in as study time, on their day", async () => {
		const t = await makeTestApp({ now: new Date("2026-03-10T18:00:00Z") });
		const me = await t.signUp(undefined, "Chatty", { timeZone: "Asia/Kolkata" });
		const trackId = await addTrack(t, me.userId);
		const at = (min: number) => new Date(Date.UTC(2026, 2, 10, 17, 40 + min));
		await t.db.insert(chats).values({ id: "c1", userId: me.userId, trackId, sectionKey: "1.1", purpose: "lesson", agent: "teacher", title: "Lesson", createdAt: at(0), updatedAt: at(10) });
		await t.db.insert(chatMessages).values([
			{ id: "m1", chatId: "c1", seq: 0, role: "user", content: [], createdAt: at(0) },
			{ id: "m2", chatId: "c1", seq: 1, role: "assistant", content: [], createdAt: at(1) },
			{ id: "m3", chatId: "c1", seq: 2, role: "user", content: [], createdAt: at(5) },
		]);
		const p = await t.json<ProgressView>(await get(t, "/api/v1/progress", me));
		const day = p.calendar.weeks.flat().find((d) => d.day === "2026-03-10")!;
		expect(day.lessons).toBe(1);
		expect(day.minutes).toBe(7);
		const item = p.timeline[0]!.items[0]!;
		expect(item).toMatchObject({ kind: "lesson", title: "Section 1.1: First", trackTitle: "Test track", href: "/chat/c1" });
		expect(item.at).toBe(at(5).toISOString());
		// Another learner sees none of it.
		const other = await t.signUp();
		expect((await t.json<ProgressView>(await get(t, "/api/v1/progress", other))).empty).toBe(true);
	});
});

describe("week", () => {
	it("rejects a bad day and saves, shows and clears a reflection", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		expect((await get(t, "/api/v1/week?of=yesterday", me)).status).toBe(400);
		expect((await send(t, "PUT", "/api/v1/week/reflection", me, { week: "soon", text: "x" })).status).toBe(400);

		// 10 March 2026 is a Tuesday: the week starts on Monday the 9th.
		const saved = await send(t, "PUT", "/api/v1/week/reflection", me, { week: "2026-03-10", text: "  A good week  " });
		expect(saved.status).toBe(200);
		const week = await t.json<WeekReview>(saved);
		expect(week).toMatchObject({ weekStart: "2026-03-09", reflection: "A good week", isCurrent: true });
		expect((await t.json<WeekReview>(await get(t, "/api/v1/week", me))).reflection).toBe("A good week");
		expect((await t.json<WeekReview>(await get(t, "/api/v1/week?of=2026-03-03", me))).reflection).toBe("");

		const cleared = await t.json<WeekReview>(await send(t, "PUT", "/api/v1/week/reflection", me, { week: "2026-03-09", text: "" }));
		expect(cleared.reflection).toBe("");
		expect((await t.json<WeekReview>(await get(t, "/api/v1/week", me))).reflection).toBe("");
	});

	it("keeps one learner's reflection and study out of another's week", async () => {
		const t = await makeTestApp();
		const a = await t.signUp();
		const b = await t.signUp();
		const trackId = await addTrack(t, a.userId);
		await finish(t, a.userId, trackId, "1.1", "Mine");
		await send(t, "PUT", "/api/v1/week/reflection", a, { week: "2026-03-09", text: "Private thoughts" });
		const asB = await t.json<WeekReview>(await get(t, "/api/v1/week", b));
		expect(asB.reflection).toBe("");
		expect(asB.empty).toBe(true);
		expect(asB.takeaways).toEqual([]);
		const asA = await t.json<WeekReview>(await get(t, "/api/v1/week", a));
		expect(asA.takeaways.map((x) => x.text)).toEqual(["Mine"]);
		expect(asA.groups[0]!.items[0]).toMatchObject({ label: "Finished" });
	});
});
