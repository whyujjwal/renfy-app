import { and, eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import type { CourseSummary, CourseView } from "@renfy/core/course";
import type { LibraryTrackView } from "@renfy/core/course-library";
import { chats, events, learnerSettings, sectionProgress, tracks } from "@renfy/db";
import { LIBRARY } from "@renfy/content";
import { makeTestApp, type TestApp } from "./helpers.ts";
import { LIBRARY_CODE, LIBRARY_ID, OTHER_LIBRARY_ID, SECOND_SECTION } from "./ids.ts";

const V1 = "/api/v1";

async function post(t: TestApp, path: string, headers: Record<string, string>, json: unknown, method = "POST") {
	return t.request(`${V1}${path}`, { method, headers, json });
}
async function addLibraryTrack(t: TestApp, headers: Record<string, string>) {
	const res = await post(t, "/tracks", headers, { libraryId: LIBRARY_ID });
	expect(res.status).toBeLessThan(300);
	return (await t.json<{ trackId: string }>(res)).trackId;
}
const eventNames = async (t: TestApp, userId: string) =>
	(await t.db.select().from(events).where(eq(events.userId, userId))).map((e) => e.name);

describe("library and adding tracks", () => {
	it("lists every curated track with its level and shelf", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const res = await t.request(`${V1}/library`, { headers: me.headers });
		expect(res.status).toBe(200);
		const list = await t.json<Array<{ id: string; title: string; sections: number; level?: string; area?: string }>>(res);
		expect(list.map((l) => l.id).sort()).toEqual(LIBRARY.map((x) => x.id).sort());
		expect(list.find((l) => l.id === LIBRARY_ID)?.sections).toBeGreaterThan(0);
		for (const l of list) expect(l.level && l.area).toBeTruthy();
	});

	it("shows what is in a curated track, without local file paths", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const res = await t.request(`${V1}/library/${LIBRARY_ID}`, { headers: me.headers });
		expect(res.status).toBe(200);
		const view = await t.json<LibraryTrackView>(res);
		const track = LIBRARY.find((x) => x.id === LIBRARY_ID)!;
		expect(view.entry.id).toBe(LIBRARY_ID);
		expect(view.entry.title).toBe(track.title);
		expect(view.materials.length).toBe(track.materials.length);
		expect(view.chapters.flatMap((c) => c.sections)).toHaveLength(track.sections.length);
		expect(view.chapters[0]!.sections[0]!.minutes).toBeGreaterThan(0);
		expect(JSON.stringify(view)).not.toContain('"file"');
	});

	it("says so for an unknown curated track, and needs sign-in", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const missing = await t.request(`${V1}/library/nope`, { headers: me.headers });
		expect(missing.status).toBe(404);
		expect(typeof (await t.json<{ error: string }>(missing)).error).toBe("string");
		expect((await t.request(`${V1}/library/${LIBRARY_ID}`)).status).toBe(401);
	});

	it("starts with no tracks, then adds a copy of a library track", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const empty = await t.json<{ active: CourseSummary[]; archived: CourseSummary[] }>(await t.request(`${V1}/tracks`, { headers: me.headers }));
		expect(empty).toEqual({ active: [], archived: [] });

		const id = await addLibraryTrack(t, me.headers);
		expect(id).toMatch(new RegExp(`^${LIBRARY_ID}-[0-9a-z]{4}$`));
		const [row] = await t.db.select().from(tracks).where(eq(tracks.id, id));
		expect(row?.origin).toBe("library");
		expect(row?.libraryId).toBe(LIBRARY_ID);
		expect(row?.code).toBe(LIBRARY_CODE);
		expect((row?.definition as { id: string }).id).toBe(id);

		const list = await t.json<{ active: CourseSummary[] }>(await t.request(`${V1}/tracks`, { headers: me.headers }));
		expect(list.active.map((s) => s.id)).toEqual([id]);
		expect(list.active[0]!.done).toBe(0);
		expect(await eventNames(t, me.userId)).toContain("track_added");
	});

	it("gives a second copy of the same track its own code", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const a = await addLibraryTrack(t, me.headers);
		const b = await addLibraryTrack(t, me.headers);
		expect(a).not.toBe(b);
		const rows = await t.db.select().from(tracks).where(eq(tracks.userId, me.userId));
		expect(new Set(rows.map((r) => r.code)).size).toBe(2);
	});

	it("refuses an unknown library id and a bad body", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		expect((await post(t, "/tracks", me.headers, { libraryId: "nope" })).status).toBe(404);
		const bad = await post(t, "/tracks", me.headers, {});
		expect(bad.status).toBe(400);
		expect(typeof (await t.json<{ error: string }>(bad)).error).toBe("string");
	});

	it("needs sign-in", async () => {
		const t = await makeTestApp();
		for (const [method, path] of [["GET", "/library"], ["GET", "/tracks"], ["POST", "/tracks"], ["POST", "/tracks/import"], ["GET", "/tracks/x"], ["PATCH", "/tracks/x"], ["DELETE", "/tracks/x"], ["PUT", "/tracks/x/sections/1.1"], ["POST", "/me/onboarding"], ["GET", "/today"]] as const) {
			const res = await t.request(`${V1}${path}`, { method, ...(method === "GET" || method === "DELETE" ? {} : { json: {} }) });
			expect(res.status, `${method} ${path}`).toBe(401);
		}
	});
});

describe("importing a track", () => {
	it("makes a track from a list; ticked items start done with no date", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const res = await post(t, "/tracks/import", me.headers, {
			kind: "problem",
			title: "Interview prep",
			text: "## Arrays\n- [x] Two Sum\n- [ ] Three Sum\n## Graphs\n- [ ] Islands\n",
		});
		expect(res.status).toBeLessThan(300);
		const { trackId } = await t.json<{ trackId: string }>(res);
		const view = await t.json<CourseView>(await t.request(`${V1}/tracks/${trackId}`, { headers: me.headers }));
		expect(view.title).toBe("Interview prep");
		expect(view.origin).toBe("imported");
		expect(view.total).toBe(3);
		expect(view.done).toBe(1);
		const first = view.chapters[0]!.sections[0]!;
		expect(first.done).toBe(true);
		expect(first.imported).toBe(true);
		const rows = await t.db.select().from(sectionProgress).where(eq(sectionProgress.trackId, trackId));
		expect(rows).toHaveLength(1);
		expect(rows[0]!.doneAt).toBeNull();
		const added = (await t.db.select().from(events).where(and(eq(events.userId, me.userId), eq(events.name, "track_added"))))[0];
		expect(added?.props).toMatchObject({ origin: "imported" });
	});

	it("says so when the list has no items, and validates the body", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const none = await post(t, "/tracks/import", me.headers, { kind: "lesson", text: "   \n\n" });
		expect(none.status).toBe(400);
		expect((await post(t, "/tracks/import", me.headers, { kind: "weird", text: "x" })).status).toBe(400);
	});
});

describe("one track", () => {
	it("returns the view, renames, archives and unarchives", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const id = await addLibraryTrack(t, me.headers);
		const view = await t.json<CourseView>(await t.request(`${V1}/tracks/${id}`, { headers: me.headers }));
		expect(view.id).toBe(id);
		expect(view.next).not.toBeNull();

		const renamed = await t.json<CourseView>(await post(t, `/tracks/${id}`, me.headers, { title: "  My Python  " }, "PATCH"));
		expect(renamed.title).toBe("My Python");

		const archived = await t.json<CourseView>(await post(t, `/tracks/${id}`, me.headers, { archived: true }, "PATCH"));
		expect(archived.archived).toBe(true);
		const lists = await t.json<{ active: CourseSummary[]; archived: CourseSummary[] }>(await t.request(`${V1}/tracks`, { headers: me.headers }));
		expect(lists.active).toHaveLength(0);
		expect(lists.archived.map((s) => s.id)).toEqual([id]);

		const back = await t.json<CourseView>(await post(t, `/tracks/${id}`, me.headers, { archived: false }, "PATCH"));
		expect(back.archived).toBeUndefined();
		expect((await post(t, `/tracks/${id}`, me.headers, { title: "" }, "PATCH")).status).toBe(400);
	});

	it("deletes a track with its progress and conversations, and clears the focus", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const id = await addLibraryTrack(t, me.headers);
		await post(t, `/tracks/${id}/sections/1.1`, me.headers, { done: true }, "PUT");
		await t.db.insert(chats).values({ id: "c1", userId: me.userId, trackId: id, sectionKey: "1.1", purpose: "lesson", agent: "prober", title: "PY 1.1" });
		await t.db.insert(learnerSettings).values({ userId: me.userId }).onConflictDoNothing();
		await t.db.update(learnerSettings).set({ focusTrackId: id }).where(eq(learnerSettings.userId, me.userId));

		const res = await t.request(`${V1}/tracks/${id}`, { method: "DELETE", headers: me.headers });
		expect(await t.json(res)).toEqual({ ok: true });
		expect(await t.db.select().from(tracks).where(eq(tracks.id, id))).toHaveLength(0);
		expect(await t.db.select().from(sectionProgress).where(eq(sectionProgress.trackId, id))).toHaveLength(0);
		expect(await t.db.select().from(chats).where(eq(chats.id, "c1"))).toHaveLength(0);
		const [settings] = await t.db.select().from(learnerSettings).where(eq(learnerSettings.userId, me.userId));
		expect(settings?.focusTrackId).toBeNull();
	});

	it("gives another learner 404 on every track route", async () => {
		const t = await makeTestApp();
		const a = await t.signUp();
		const b = await t.signUp();
		const id = await addLibraryTrack(t, a.headers);
		await post(t, `/tracks/${id}/sections/1.1`, a.headers, { done: true }, "PUT");

		expect((await t.request(`${V1}/tracks/${id}`, { headers: b.headers })).status).toBe(404);
		expect((await post(t, `/tracks/${id}`, b.headers, { title: "Mine now" }, "PATCH")).status).toBe(404);
		expect((await post(t, `/tracks/${id}/sections/2.1`, b.headers, { done: true }, "PUT")).status).toBe(404);
		expect((await t.request(`${V1}/tracks/${id}`, { method: "DELETE", headers: b.headers })).status).toBe(404);
		// Nothing of A's changed.
		const [row] = await t.db.select().from(tracks).where(eq(tracks.id, id));
		expect(row?.title).not.toBe("Mine now");
		expect(await t.db.select().from(sectionProgress).where(eq(sectionProgress.trackId, id))).toHaveLength(1);
		const bList = await t.json<{ active: CourseSummary[] }>(await t.request(`${V1}/tracks`, { headers: b.headers }));
		expect(bList.active).toHaveLength(0);
	});
});

describe("updating a section", () => {
	it("ticks, writes a takeaway, unticks, and records events", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const id = await addLibraryTrack(t, me.headers);

		const ticked = await t.json<CourseView>(await post(t, `/tracks/${id}/sections/1.1`, me.headers, { done: true, takeaway: "  Variables hold values  " }, "PUT"));
		const s = ticked.chapters.flatMap((c) => c.sections).find((x) => x.id === "1.1")!;
		expect(s.done).toBe(true);
		expect(s.takeaway).toBe("Variables hold values");
		expect(ticked.done).toBe(1);
		expect(ticked.next?.id).toBe(SECOND_SECTION);
		let names = await eventNames(t, me.userId);
		expect(names.filter((n) => n === "section_finished")).toHaveLength(1);
		expect(names.filter((n) => n === "takeaway_written")).toHaveLength(1);

		// Ticking again, or saving the same takeaway, records nothing new.
		await post(t, `/tracks/${id}/sections/1.1`, me.headers, { done: true, takeaway: "Variables hold values" }, "PUT");
		names = await eventNames(t, me.userId);
		expect(names.filter((n) => n === "section_finished")).toHaveLength(1);
		expect(names.filter((n) => n === "takeaway_written")).toHaveLength(1);

		const cleared = await t.json<CourseView>(await post(t, `/tracks/${id}/sections/1.1`, me.headers, { takeaway: "" }, "PUT"));
		expect(cleared.chapters.flatMap((c) => c.sections).find((x) => x.id === "1.1")!.takeaway).toBeUndefined();

		const unticked = await t.json<CourseView>(await post(t, `/tracks/${id}/sections/1.1`, me.headers, { done: false }, "PUT"));
		expect(unticked.done).toBe(0);
	});

	it("refuses a takeaway over 500 characters and a bad done value", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const id = await addLibraryTrack(t, me.headers);
		expect((await post(t, `/tracks/${id}/sections/1.1`, me.headers, { takeaway: "x".repeat(501) }, "PUT")).status).toBe(400);
		expect((await post(t, `/tracks/${id}/sections/1.1`, me.headers, { done: "yes" }, "PUT")).status).toBe(400);
	});

	it("answers 404 for a section the track does not have", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const id = await addLibraryTrack(t, me.headers);
		expect((await post(t, `/tracks/${id}/sections/99.99`, me.headers, { done: true }, "PUT")).status).toBe(404);
	});
});

describe("onboarding", () => {
	it("sets the name, zone and workout length, adds the track and marks the learner onboarded", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const res = await post(t, "/me/onboarding", me.headers, { name: "Asha", libraryId: OTHER_LIBRARY_ID, workoutMinutes: 45, timeZone: "Asia/Kolkata" });
		expect(res.status).toBe(200);
		const { trackId } = await t.json<{ trackId: string }>(res);
		expect(trackId).toMatch(new RegExp(`^${OTHER_LIBRARY_ID}-`));

		const profile = await t.json<{ user: { name: string; timeZone: string }; settings: { workoutMinutes: number }; onboarded: boolean }>(
			await t.request(`${V1}/me`, { headers: me.headers }),
		);
		expect(profile.user.name).toBe("Asha");
		expect(profile.user.timeZone).toBe("Asia/Kolkata");
		expect(profile.settings.workoutMinutes).toBe(45);
		expect(profile.onboarded).toBe(true);
		expect(await eventNames(t, me.userId)).toContain("onboarding_completed");
	});

	it("does not add the track twice when sent twice", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const body = { libraryId: LIBRARY_ID, workoutMinutes: 30 };
		const a = await t.json<{ trackId: string }>(await post(t, "/me/onboarding", me.headers, body));
		const b = await t.json<{ trackId: string }>(await post(t, "/me/onboarding", me.headers, body));
		expect(b.trackId).toBe(a.trackId);
		expect(await t.db.select().from(tracks).where(eq(tracks.userId, me.userId))).toHaveLength(1);
		expect((await eventNames(t, me.userId)).filter((n) => n === "onboarding_completed")).toHaveLength(1);
	});

	it("refuses a bad zone, an unknown track and a bad length", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		expect((await post(t, "/me/onboarding", me.headers, { libraryId: LIBRARY_ID, workoutMinutes: 30, timeZone: "Mars/Base" })).status).toBe(400);
		expect((await post(t, "/me/onboarding", me.headers, { libraryId: "nope", workoutMinutes: 30 })).status).toBe(404);
		expect((await post(t, "/me/onboarding", me.headers, { libraryId: LIBRARY_ID, workoutMinutes: 20 })).status).toBe(400);
		expect(await t.db.select().from(tracks).where(eq(tracks.userId, me.userId))).toHaveLength(0);
	});
});
