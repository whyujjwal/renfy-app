import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import type { ProfilePage } from "@renfy/core/contract";
import { events, publicProfiles, tracks, user } from "@renfy/db";
import { saveSectionUpdate } from "../src/services/learner.ts";
import { publicProfileFor } from "../src/services/reflect.ts";
import { makeTestApp, type SignedUp, type TestApp } from "./helpers.ts";

const get = (t: TestApp, path: string, me?: SignedUp) => t.request(path, { headers: me?.headers ?? {} });
const patch = (t: TestApp, me: SignedUp | undefined, json: unknown) => t.request("/api/v1/profile", { method: "PATCH", headers: me?.headers ?? {}, json });

async function addTrack(t: TestApp, userId: string, id: string = crypto.randomUUID(), code = "TT") {
	const definition = {
		id: "template",
		code,
		title: "Linear algebra",
		origin: "library",
		materials: [],
		sections: [
			{ id: "1.1", chapter: 1, chapterTitle: "Vectors", title: "First", isIntro: false, words: 400 },
			{ id: "1.2", chapter: 1, chapterTitle: "Vectors", title: "Second", isIntro: false, words: 400 },
		],
	};
	await t.db.insert(tracks).values({ id, userId, code, title: "Linear algebra", origin: "library", libraryId: "template", definition });
	return id;
}

describe("profile page", () => {
	it("is signed-in only and starts private and empty", async () => {
		const t = await makeTestApp();
		expect((await get(t, "/api/v1/profile")).status).toBe(401);
		expect((await patch(t, undefined, {})).status).toBe(401);
		const me = await t.signUp();
		const page = await t.json<ProfilePage>(await get(t, "/api/v1/profile", me));
		expect(page.settings).toMatchObject({ name: "", bio: "", public: false, hide: [], handle: null });
		expect(page.preview).toBeNull();
		expect(page.url).toBeNull();
		expect(page.view.topics).toEqual([]);
		expect(page.view.tracks).toEqual([]);
	});

	it("shows what the learner has learned, from their own tracks only", async () => {
		const t = await makeTestApp();
		const a = await t.signUp();
		const b = await t.signUp();
		const trackId = await addTrack(t, a.userId);
		await saveSectionUpdate(t.db, a.userId, trackId, "1.1", { done: true, takeaway: "Span and basis" }, t.deps.now!());
		const asA = await t.json<ProfilePage>(await get(t, "/api/v1/profile", a));
		expect(asA.view.tracks).toMatchObject([{ id: trackId, title: "Linear algebra", done: 1, total: 2 }]);
		expect(asA.view.takeaways.map((x) => x.text)).toEqual(["Span and basis"]);
		expect(asA.view.since).toBe("2026-03");
		const asB = await t.json<ProfilePage>(await get(t, "/api/v1/profile", b));
		expect(asB.view.tracks).toEqual([]);
		expect(asB.view.takeaways).toEqual([]);
	});

	it("saves settings and drops track and takeaway ids that are not the learner's", async () => {
		const t = await makeTestApp();
		const a = await t.signUp();
		const b = await t.signUp();
		const own = await addTrack(t, a.userId, "own-track", "OWN");
		const foreign = await addTrack(t, b.userId, "foreign-track", "FOR");
		await saveSectionUpdate(t.db, a.userId, own, "1.1", { done: true, takeaway: "Mine" }, t.deps.now!());
		await saveSectionUpdate(t.db, b.userId, foreign, "1.1", { done: true, takeaway: "Theirs" }, t.deps.now!());
		const res = await patch(t, a, {
			displayName: "  Ada  ",
			bio: "Learning maths",
			hiddenBlocks: ["calendar"],
			hiddenTrackIds: [own, foreign, "made-up"],
			sharedTakeaways: [`${own}:1.1`, `${foreign}:1.1`, "nope:9"],
		});
		expect(res.status).toBe(200);
		const page = await t.json<ProfilePage>(res);
		expect(page.settings).toMatchObject({ name: "Ada", bio: "Learning maths", hide: ["calendar"], hiddenTracks: [own], sharedTakeaways: [`${own}:1.1`] });
	});
});

describe("handles", () => {
	it("accepts a free handle and refuses bad, reserved and taken ones", async () => {
		const t = await makeTestApp();
		const a = await t.signUp();
		const b = await t.signUp();
		expect((await patch(t, a, { handle: "ab" })).status).toBe(400);
		expect((await patch(t, a, { handle: "-bad-" })).status).toBe(400);
		expect((await patch(t, a, { handle: "x".repeat(31) })).status).toBe(400);
		expect((await patch(t, a, { handle: "has space" })).status).toBe(400);
		expect((await patch(t, a, { handle: "30chars".padEnd(30, "x") })).status).toBe(200);

		for (const word of ["admin", "api", "sign-in", "billing", "www", "help", "settings"]) {
			const res = await patch(t, a, { handle: word });
			expect(res.status, word).toBe(409);
			expect((await t.json<{ error: string }>(res)).error).toBe("That address isn't available");
		}

		expect((await patch(t, a, { handle: "Ada-Lovelace" })).status).toBe(200);
		const taken = await patch(t, b, { handle: "ada-lovelace" });
		expect(taken.status).toBe(409);
		expect((await t.json<{ error: string }>(taken)).error).toBe("That address isn't available");
		// Keeping your own handle is fine, and so is releasing it.
		expect((await patch(t, a, { handle: "ada-lovelace" })).status).toBe(200);
		expect((await patch(t, a, { handle: null })).status).toBe(200);
		expect((await patch(t, b, { handle: "ada-lovelace" })).status).toBe(200);
	});
});

describe("publishing", () => {
	it("needs a name and an address, records the event once, and shows the preview and link", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const trackId = await addTrack(t, me.userId);
		await saveSectionUpdate(t.db, me.userId, trackId, "1.1", { done: true, takeaway: "Span and basis" }, t.deps.now!());

		const noName = await patch(t, me, { isPublic: true, handle: "ada" });
		expect(noName.status).toBe(400);
		expect((await t.json<{ error: string }>(noName)).error).toBe("Add a display name first");
		const noHandle = await patch(t, me, { isPublic: true, displayName: "Ada" });
		expect(noHandle.status).toBe(400);
		expect((await t.json<{ error: string }>(noHandle)).error).toBe("Choose an address first");
		expect(await t.db.select().from(events).where(eq(events.name, "profile_published"))).toHaveLength(0);

		const on = await t.json<ProfilePage>(await patch(t, me, { isPublic: true, displayName: "Ada", handle: "ada", sharedTakeaways: [`${trackId}:1.1`] }));
		expect(on.settings.public).toBe(true);
		expect(on.url).toBe(`${t.env.WEB_ORIGIN}/u/ada`);
		expect(on.preview).toMatchObject({ name: "Ada", takeaways: [{ text: "Span and basis" }] });
		expect(await t.db.select().from(events).where(eq(events.name, "profile_published"))).toHaveLength(1);

		// Saving again while public is not a second publish.
		await patch(t, me, { bio: "Hello" });
		expect(await t.db.select().from(events).where(eq(events.name, "profile_published"))).toHaveLength(1);

		const off = await t.json<ProfilePage>(await patch(t, me, { isPublic: false }));
		expect(off.preview).toBeNull();
		expect(off.url).toBeNull();
	});

	it("switches a public page off quietly when its name is removed", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		await patch(t, me, { isPublic: true, displayName: "Ada", handle: "ada" });
		const page = await t.json<ProfilePage>(await patch(t, me, { displayName: "" }));
		expect(page.settings.public).toBe(false);
		expect(await publicProfileFor(t.db, "ada", t.deps.now!())).toBeNull();
	});
});

describe("publicProfileFor", () => {
	it("returns the page only for a live public profile", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const trackId = await addTrack(t, me.userId);
		await saveSectionUpdate(t.db, me.userId, trackId, "1.1", { done: true, takeaway: "Private until shared" }, t.deps.now!());
		const now = t.deps.now!();

		expect(await publicProfileFor(t.db, "nobody", now)).toBeNull();
		await patch(t, me, { displayName: "Ada", handle: "ada" });
		expect(await publicProfileFor(t.db, "ada", now)).toBeNull(); // private

		await patch(t, me, { isPublic: true });
		const page = await publicProfileFor(t.db, "ADA", now);
		expect(page).toMatchObject({ version: 1, name: "Ada" });
		// Nothing is shared by default, and no ids leak.
		expect(page?.takeaways).toBeUndefined();
		expect(JSON.stringify(page)).not.toContain(trackId);

		await t.db.update(publicProfiles).set({ blocked: true }).where(eq(publicProfiles.userId, me.userId));
		expect(await publicProfileFor(t.db, "ada", now)).toBeNull();
		await t.db.update(publicProfiles).set({ blocked: false }).where(eq(publicProfiles.userId, me.userId));
		expect(await publicProfileFor(t.db, "ada", now)).not.toBeNull();

		await t.db.update(user).set({ banned: true }).where(eq(user.id, me.userId));
		expect(await publicProfileFor(t.db, "ada", now)).toBeNull();
	});

	it("hides a hidden track and the blocks the learner switched off", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const trackId = await addTrack(t, me.userId);
		await saveSectionUpdate(t.db, me.userId, trackId, "1.1", { done: true, takeaway: "Shared line" }, t.deps.now!());
		await patch(t, me, { displayName: "Ada", handle: "ada", isPublic: true, sharedTakeaways: [`${trackId}:1.1`], hiddenBlocks: ["calendar"] });
		let page = await publicProfileFor(t.db, "ada", t.deps.now!());
		expect(page?.tracks).toHaveLength(1);
		expect(page?.takeaways?.[0]?.text).toBe("Shared line");
		expect(page?.days).toBeUndefined();

		await patch(t, me, { hiddenTrackIds: [trackId] });
		page = await publicProfileFor(t.db, "ada", t.deps.now!());
		expect(page?.tracks).toEqual([]);
		expect(page?.takeaways).toBeUndefined();
		expect(page?.topics).toEqual([]);
	});
});
