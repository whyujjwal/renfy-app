import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import type { CourseView } from "@renfy/core/course";
import type { TodayView } from "@renfy/core/today";
import type { TodaySets } from "@renfy/core/today-sets";
import { chatMessages, chats, events, learningLog } from "@renfy/db";
import { makeTestApp, type TestApp } from "./helpers.ts";
import { LIBRARY_ID } from "./ids.ts";

const V1 = "/api/v1";
type Today = TodayView & { sets: TodaySets; recallDue: number };

const getToday = async (t: TestApp, headers: Record<string, string>) => {
	const res = await t.request(`${V1}/today`, { headers });
	expect(res.status).toBe(200);
	return t.json<Today>(res);
};
const tick = (t: TestApp, headers: Record<string, string>, trackId: string, key: string, body: unknown = { done: true }) =>
	t.request(`${V1}/tracks/${trackId}/sections/${key}`, { method: "PUT", headers, json: body });

async function onboard(t: TestApp, headers: Record<string, string>, extra: Record<string, unknown> = {}) {
	const res = await t.request(`${V1}/me/onboarding`, { method: "POST", headers, json: { libraryId: LIBRARY_ID, workoutMinutes: 30, ...extra } });
	return (await t.json<{ trackId: string }>(res)).trackId;
}

describe("today", () => {
	it("shows a calm empty page for a learner with no tracks", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const today = await getToday(t, me.headers);
		expect(today.today).toBe("2026-03-10");
		expect(today.sets.sets).toEqual([]);
		expect(today.sets.current).toBeNull();
		expect(today.courses).toEqual([]);
		expect(today.continueSession).toBeNull();
		expect(today.recallDue).toBe(0);
		expect(today.streak.current).toBe(0);
		expect(today.workout.main).toBeNull();
	});

	it("offers three sets after the first track, with the main set now", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const id = await onboard(t, me.headers);
		const today = await getToday(t, me.headers);
		expect(today.courses.map((c) => c.id)).toEqual([id]);
		expect(today.sets.sets.map((s) => s.key)).toEqual(["warmup", "main", "cooldown"]);
		expect(today.sets.current).toBe("main");
		expect(today.workout.main?.section.id).toBe("1.1");
		expect(today.study.workoutMinutes).toBe(30);
		expect(today.dateLabel).toBe("Tuesday 10 March");
	});

	it("counts a finished section today, the streak, and the next lesson", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const id = await onboard(t, me.headers);
		await tick(t, me.headers, id, "1.1", { done: true, takeaway: "A takeaway" });
		const today = await getToday(t, me.headers);
		expect(today.workout.main?.finishedToday).toBeTruthy();
		expect(today.workout.main?.done).toBe(true);
		expect(today.streak.current).toBe(1);
		expect(today.week.at(-1)).toMatchObject({ day: "2026-03-10", studied: true });
		expect(today.counts.studyDays).toBe(1);
		// The takeaway is due for recall tomorrow, not today.
		expect(today.recallDue).toBe(0);
		t.setNow(new Date("2026-03-11T12:00:00Z"));
		expect((await getToday(t, me.headers)).recallDue).toBe(1);
	});

	it("puts a review in the warm-up the day after, and a lesson chat under continue", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const id = await onboard(t, me.headers);
		await tick(t, me.headers, id, "1.1");
		await t.db.insert(chats).values({
			id: "chat-1",
			userId: me.userId,
			trackId: id,
			sectionKey: "2.1",
			purpose: "lesson",
			agent: "teacher",
			title: "PY 2.1",
			createdAt: new Date("2026-03-11T12:05:00Z"),
			updatedAt: new Date("2026-03-11T12:10:00Z"),
		});
		await t.db.insert(chatMessages).values([
			{ id: "m1", chatId: "chat-1", seq: 0, role: "user", content: [{ type: "text", text: "hi" }], createdAt: new Date("2026-03-11T12:05:00Z") },
			{ id: "m2", chatId: "chat-1", seq: 1, role: "assistant", content: [{ type: "tool_use", id: "tu1", name: "quiz", input: {} }], createdAt: new Date("2026-03-11T12:06:00Z") },
		]);
		t.setNow(new Date("2026-03-11T12:30:00Z"));
		const today = await getToday(t, me.headers);
		expect(today.workout.warmup.items.map((i) => i.section.id)).toEqual(["1.1"]);
		expect(today.sets.sets[0]).toMatchObject({ key: "warmup", state: "now" });
		expect(today.continueSession?.id).toBe("chat-1");
		expect(today.continueSession?.pendingQuestion).toBe(true);
		expect(today.continueSession?.updatedAt).toBe("2026-03-11T12:10:00.000Z");
		expect(today.continueSession?.section?.id).toBe("2.1");
		expect(today.streak.current).toBe(2);
	});

	it("counts a free practice session as practice, on Today and in Progress", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		await onboard(t, me.headers);
		// A session the learner started from the sidebar with "Practice": no track, the practice tutor.
		await t.db.insert(chats).values({
			id: "free-practice",
			userId: me.userId,
			purpose: "free",
			agent: "practitioner",
			title: "Practice: recursion",
			createdAt: new Date("2026-03-11T12:05:00Z"),
			updatedAt: new Date("2026-03-11T12:20:00Z"),
		});
		await t.db.insert(chatMessages).values([
			{ id: "fp1", chatId: "free-practice", seq: 0, role: "user", content: [{ type: "text", text: "start" }], createdAt: new Date("2026-03-11T12:05:00Z") },
			{ id: "fp2", chatId: "free-practice", seq: 1, role: "assistant", content: [{ type: "text", text: "Here is a problem." }], createdAt: new Date("2026-03-11T12:06:00Z") },
			{ id: "fp3", chatId: "free-practice", seq: 2, role: "user", content: [{ type: "text", text: "my thinking" }], createdAt: new Date("2026-03-11T12:20:00Z") },
		]);
		t.setNow(new Date("2026-03-11T12:30:00Z"));

		const today = await getToday(t, me.headers);
		const shown = [today.continueSession, ...today.recent].find((s) => s?.id === "free-practice");
		expect(shown?.kind).toBe("practice");

		const progress = await t.json<{ timeline: Array<{ items: Array<{ id: string; kind: string; label: string }> }> }>(await t.request(`${V1}/progress`, { headers: me.headers }));
		const item = progress.timeline.flatMap((d) => d.items).find((i) => i.id.startsWith("session:free-practice:"));
		expect(item).toMatchObject({ kind: "practice", label: "Practice" });
	});

	it("counts learning-log time in the week", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		await onboard(t, me.headers);
		await t.db.insert(learningLog).values({ id: "l1", userId: me.userId, at: new Date("2026-03-10T09:00:00Z"), day: "2026-03-10", kind: "read", what: "A chapter", minutes: 40 });
		const today = await getToday(t, me.headers);
		expect(today.weekMinutes).toBe(40);
		expect(today.streak.current).toBe(1);
	});

	it("records day_completed once when the last set of the day is finished", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const id = await onboard(t, me.headers);
		// A practice chat today covers the cool-down once there is a lesson to practise.
		await tick(t, me.headers, id, "1.1");
		expect((await t.db.select().from(events).where(eq(events.name, "day_completed"))).length).toBe(0);
		await t.db.insert(chats).values({ id: "p1", userId: me.userId, trackId: id, sectionKey: "1.1", purpose: "workout", agent: "practitioner", title: "PY practice 1.1", createdAt: new Date("2026-03-10T12:00:00Z"), updatedAt: new Date("2026-03-10T12:00:00Z") });
		const before = await getToday(t, me.headers);
		expect(before.sets.sets.find((s) => s.key === "cooldown")?.state).toBe("done");
		await tick(t, me.headers, id, "2.1");
		await tick(t, me.headers, id, "3.1");
		const days = await t.db.select().from(events).where(eq(events.name, "day_completed"));
		expect(days.length).toBe(1);
		expect(days[0]!.props).toEqual({ day: "2026-03-10" });
	});
});

describe("a learner's own midnight", () => {
	it("keeps a 23:30 local finish on the local day in Asia/Kolkata and America/Los_Angeles", async () => {
		const t = await makeTestApp();
		const kolkata = await t.signUp(undefined, "Asha", { timeZone: "Asia/Kolkata" });
		const la = await t.signUp(undefined, "Lee", { timeZone: "America/Los_Angeles" });
		const ik = await onboard(t, kolkata.headers, { timeZone: "Asia/Kolkata" });
		const il = await onboard(t, la.headers, { timeZone: "America/Los_Angeles" });

		// 23:30 in Kolkata on 10 March is 18:00 UTC on the 10th.
		t.setNow(new Date("2026-03-10T18:00:00Z"));
		await tick(t, kolkata.headers, ik, "1.1");
		// 23:30 in Los Angeles (PDT after 8 March) on 10 March is 06:30 UTC on the 11th.
		t.setNow(new Date("2026-03-11T06:30:00Z"));
		await tick(t, la.headers, il, "1.1");

		const k = await getToday(t, kolkata.headers);
		// In Kolkata it is already 12:00 on the 11th; the finish belongs to the 10th.
		expect(k.today).toBe("2026-03-11");
		expect(k.week.find((d) => d.day === "2026-03-10")?.studied).toBe(true);
		expect(k.week.find((d) => d.day === "2026-03-11")?.studied).toBe(false);
		expect(k.workout.main?.finishedToday).toBeNull();
		const kView = await t.json<CourseView>(await t.request(`${V1}/tracks/${ik}`, { headers: kolkata.headers }));
		expect(kView.chapters[0]!.sections[0]!.doneAt).toBe("2026-03-10T18:00:00.000Z");

		const l = await getToday(t, la.headers);
		expect(l.today).toBe("2026-03-10");
		expect(l.week.at(-1)).toMatchObject({ day: "2026-03-10", studied: true });
		expect(l.workout.main?.finishedToday).toBeTruthy();
		expect(l.workout.main?.done).toBe(true);
		expect(l.streak.current).toBe(1);
	});

	it("moves each learner to their own next day at their own midnight", async () => {
		const t = await makeTestApp();
		const kolkata = await t.signUp(undefined, "Asha", { timeZone: "Asia/Kolkata" });
		const la = await t.signUp(undefined, "Lee", { timeZone: "America/Los_Angeles" });
		await onboard(t, kolkata.headers, { timeZone: "Asia/Kolkata" });
		await onboard(t, la.headers, { timeZone: "America/Los_Angeles" });
		t.setNow(new Date("2026-03-10T19:00:00Z")); // 00:30 on the 11th in Kolkata, 12:00 on the 10th in LA
		expect((await getToday(t, kolkata.headers)).today).toBe("2026-03-11");
		expect((await getToday(t, la.headers)).today).toBe("2026-03-10");
		expect((await getToday(t, kolkata.headers)).dateLabel).toBe("Wednesday 11 March");
		expect((await getToday(t, la.headers)).dateLabel).toBe("Tuesday 10 March");
	});
});
