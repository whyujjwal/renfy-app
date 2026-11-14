import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import type { ProfilePage } from "@renfy/core/contract";
import { events, chats, graphChains, graphNodes, publicProfiles, sharedTracks, tracks, user } from "@renfy/db";
import { AVATAR_PATTERN } from "@renfy/core/profile";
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
			hiddenBlocks: ["days"],
			hiddenTrackIds: [own, foreign, "made-up"],
			sharedTakeaways: [`${own}:1.1`, `${foreign}:1.1`, "nope:9"],
		});
		expect(res.status).toBe(200);
		const page = await t.json<ProfilePage>(res);
		expect(page.settings).toMatchObject({ name: "Ada", bio: "Learning maths", hide: ["days"], hiddenTracks: [own], sharedTakeaways: [`${own}:1.1`] });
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
		expect(on.preview).toMatchObject({ version: 2, name: "Ada", takeaways: [{ text: "Span and basis", track: "Linear algebra" }] });
		expect(on.preview).toEqual(on.show);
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
		expect(page).toMatchObject({ version: 2, name: "Ada" });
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
		await patch(t, me, { displayName: "Ada", handle: "ada", isPublic: true, sharedTakeaways: [`${trackId}:1.1`], hiddenBlocks: ["days"] });
		let page = await publicProfileFor(t.db, "ada", t.deps.now!());
		expect(page?.shelf).toHaveLength(1);
		expect(page?.takeaways?.[0]?.text).toBe("Shared line");
		expect(page?.days).toBeUndefined();

		await patch(t, me, { hiddenTrackIds: [trackId] });
		page = await publicProfileFor(t.db, "ada", t.deps.now!());
		expect(page?.shelf).toBeUndefined();
		expect(page?.now).toBeUndefined();
		expect(page?.takeaways).toBeUndefined();
		expect(page?.topics).toBeUndefined();
		expect(JSON.stringify(page)).not.toContain("Linear algebra");
	});
});

// ---------------------------------------------------------------- version 2

/** A learner with a track, a session, two ideas and an argument. */
async function seed(t: TestApp, userId: string) {
	const trackId = await addTrack(t, userId);
	await saveSectionUpdate(t.db, userId, trackId, "1.1", { done: true, takeaway: "Span and basis" }, t.deps.now!());
	await t.db.insert(chats).values({ id: "chat-seed", userId, trackId, sectionKey: "1.1", purpose: "lesson", agent: "teacher", title: "Lesson" });
	await t.db.insert(graphNodes).values([
		{ id: "n_aaaaaaaaaaaa", userId, name: "Span", statement: "The span is every combination.", provenance: [{ chatId: "chat-seed", messageId: "" }] },
		{ id: "n_bbbbbbbbbbbb", userId, name: "Basis", statement: "A basis is a spanning independent set.", provenance: [{ chatId: "chat-seed", messageId: "" }] },
	]);
	await t.db.insert(graphChains).values({ id: "arg_aaaaaaaaaaaa", userId, premises: ["n_aaaaaaaaaaaa"], conclusion: "n_bbbbbbbbbbbb" });
	return trackId;
}

describe("profile page, version 2", () => {
	it("a new learner's file has only the header fields and a picture that stays the same", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const first = await t.json<ProfilePage>(await get(t, "/api/v1/profile", me));
		expect(Object.keys(first.show).sort()).toEqual(["avatar", "bio", "builtOn", "hoursPerWeek", "links", "name", "since", "version"]);
		expect(first.show.avatar).toMatch(AVATAR_PATTERN);
		expect(first.settings.avatar).toBe(first.show.avatar);
		expect(first.arguments).toEqual([]);
		const second = await t.json<ProfilePage>(await get(t, "/api/v1/profile", me));
		expect(second.show.avatar).toBe(first.show.avatar);
		const [row] = await t.db.select().from(publicProfiles).where(eq(publicProfiles.userId, me.userId));
		expect(row!.avatar).toBe(first.show.avatar);
	});

	it("a visitor looking at a page assigns the picture once", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		await patch(t, me, { displayName: "Ada", handle: "ada", isPublic: true });
		await t.db.update(publicProfiles).set({ avatar: "" }).where(eq(publicProfiles.userId, me.userId));
		const a = await publicProfileFor(t.db, "ada", t.deps.now!());
		const b = await publicProfileFor(t.db, "ada", t.deps.now!());
		expect(a!.avatar).toMatch(AVATAR_PATTERN);
		expect(b!.avatar).toBe(a!.avatar);
	});

	it("a seeded learner's public file has the numbers, days, shelf and graph, and no ids", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const trackId = await seed(t, me.userId);
		await patch(t, me, { displayName: "Ada", handle: "ada", isPublic: true });
		const file = (await publicProfileFor(t.db, "ada", t.deps.now!()))!;
		expect(file.version).toBe(2);
		expect(file.builtOn).toBe("2026-03-10");
		expect(file.numbers).toMatchObject({ ideas: 2, sessions: 1 });
		expect(file.days).toEqual([{ day: "2026-03-10", level: 1 }]);
		expect(file.shelf).toMatchObject([{ title: "Linear algebra", done: 1, total: 2, unit: "section" }]);
		expect(file.now).toMatchObject({ title: "Linear algebra", at: "Section 1.2: Second", done: 1, total: 2 });
		expect(file.graph).toMatchObject({ ideas: 2, arguments: 1, edges: [[0, 1]] });
		expect(file.graph!.labels).toEqual([{ text: "Vectors", x: expect.any(Number), y: expect.any(Number) }]);
		expect(file.areas).toEqual([{ name: "Linear algebra", ideas: 2 }]);
		// No id of any kind, and no statement unless the learner chose an argument.
		const text = JSON.stringify(file);
		for (const secret of [trackId, "chat-seed", "n_aaaa", "arg_aaaa", me.userId, "The span is every combination."]) expect(text).not.toContain(secret);
		expect(file.shelf![0]!.cover).toMatch(/^~[a-z0-9]+$/);
		expect(file.shelf![0]!.cover).not.toBe(trackId);
	});

	it("hiding the track removes the shelf, the picture of it and everything that names it", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const trackId = await seed(t, me.userId);
		await patch(t, me, { displayName: "Ada", handle: "ada", isPublic: true });
		await patch(t, me, { hiddenTrackIds: [trackId], sharedTakeaways: [`${trackId}:1.1`] });
		const file = (await publicProfileFor(t.db, "ada", t.deps.now!()))!;
		for (const k of ["shelf", "now", "graph", "areas", "topics", "takeaways", "lately"]) expect(file, k).not.toHaveProperty(k);
		expect(JSON.stringify(file)).not.toContain("Linear algebra");
		// How much still shows: one session, today.
		expect(file.numbers).toMatchObject({ ideas: 0, sessions: 1 });
		expect(file.days).toHaveLength(1);
	});

	it("saves links, the picture and the argument; bad ones are dropped", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		await seed(t, me.userId);
		const page = await t.json<ProfilePage>(await patch(t, me, { links: ["github.com/x", "javascript:alert(1)", "http://github.com/x"] }));
		expect(page.settings.links).toEqual(["https://github.com/x"]);
		expect(page.show.links).toEqual(["https://github.com/x"]);

		await patch(t, me, { displayName: "Ada", handle: "ada", isPublic: true, avatar: "abc123xyz0" });
		expect((await publicProfileFor(t.db, "ada", t.deps.now!()))!.avatar).toBe("abc123xyz0");
		expect((await patch(t, me, { avatar: "Not A Key" })).status).toBe(400);

		const mine = await t.json<ProfilePage>(await patch(t, me, { argumentId: "arg_aaaaaaaaaaaa" }));
		expect(mine.settings.argumentId).toBe("arg_aaaaaaaaaaaa");
		expect(mine.arguments).toEqual([{ id: "arg_aaaaaaaaaaaa", conclusion: "A basis is a spanning independent set." }]);
		expect(mine.show.argument).toEqual({ premises: ["The span is every combination."], conclusion: "A basis is a spanning independent set." });
		const gone = await t.json<ProfilePage>(await patch(t, me, { argumentId: "arg_notmine" }));
		expect(gone.settings.argumentId).toBeNull();
		expect(gone.show).not.toHaveProperty("argument");
		const [row] = await t.db.select().from(publicProfiles).where(eq(publicProfiles.userId, me.userId));
		expect(row!.argumentId).toBeNull();
	});

	it("lets the learner choose what their header sits on, and shows it to visitors", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const mine = async () => t.json<ProfilePage>(await get(t, "/api/v1/profile", me));
		await patch(t, me, { displayName: "Ada", handle: "ada", isPublic: true });
		// The plain page is the default, and is not spelled out in the public file.
		expect((await mine()).settings.backdrop).toBe("plain");
		expect("backdrop" in (await publicProfileFor(t.db, "ada", t.deps.now!()))!).toBe(false);
		expect((await patch(t, me, { backdrop: "sky" })).status).toBe(200);
		const after = await mine();
		expect(after.settings.backdrop).toBe("sky");
		expect(after.show.backdrop).toBe("sky");
		expect((await publicProfileFor(t.db, "ada", t.deps.now!()))!.backdrop).toBe("sky");
		expect((await patch(t, me, { backdrop: "neon" })).status).toBe(400);
		await patch(t, me, { backdrop: "plain" });
		expect("backdrop" in (await publicProfileFor(t.db, "ada", t.deps.now!()))!).toBe(false);
	});

	it("another learner's chain cannot be chosen", async () => {
		const t = await makeTestApp();
		const a = await t.signUp();
		const b = await t.signUp();
		await seed(t, a.userId);
		const page = await t.json<ProfilePage>(await patch(t, b, { argumentId: "arg_aaaaaaaaaaaa" }));
		expect(page.settings.argumentId).toBeNull();
	});

	it("takes the new block names and refuses the old ones", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		expect((await patch(t, me, { hiddenBlocks: ["tracks"] })).status).toBe(400);
		expect((await patch(t, me, { hiddenBlocks: ["map"] })).status).toBe(400);
		const ok = await patch(t, me, { hiddenBlocks: ["shelf"] });
		expect(ok.status).toBe(200);
		expect((await t.json<ProfilePage>(ok)).settings.hide).toEqual(["shelf"]);
	});

	it("reads old stored block names without loss", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		await get(t, "/api/v1/profile", me);
		await t.db.update(publicProfiles).set({ hiddenBlocks: ["tracks", "map", "calendar", "calibration", "topics"] }).where(eq(publicProfiles.userId, me.userId));
		const page = await t.json<ProfilePage>(await get(t, "/api/v1/profile", me));
		expect(page.settings.hide).toEqual(["shelf", "graph", "days", "topics"]);
	});

	it("lists the learner's arguments, newest first, at most 100", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		await t.db.insert(graphNodes).values([{ id: "n_000000000001", userId: me.userId, name: "A", statement: "A is true.", provenance: [] }, { id: "n_000000000002", userId: me.userId, name: "B", statement: "B".repeat(300), provenance: [] }]);
		await t.db.insert(graphChains).values(
			Array.from({ length: 120 }, (_, i) => ({ id: `arg_${String(i).padStart(12, "0")}`, userId: me.userId, premises: ["n_000000000001"], conclusion: "n_000000000002", createdAt: new Date(Date.UTC(2026, 0, 1, 0, i)) })),
		);
		const page = await t.json<ProfilePage>(await get(t, "/api/v1/profile", me));
		expect(page.arguments).toHaveLength(100);
		expect(page.arguments[0]!.id).toBe("arg_000000000119");
		expect(Array.from(page.arguments[0]!.conclusion)).toHaveLength(200);
	});

	it("authored: approved tracks, the latest version, with other learners who added any version", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const reader = await t.signUp();
		const base = { userId: me.userId, lineage: "lin1", description: "About it", snapshot: {}, sections: 14, hours: 9, status: "approved" as const };
		await t.db.insert(sharedTracks).values([
			{ ...base, id: "sh_v1", version: 1, title: "Raft v1", status: "superseded" },
			{ ...base, id: "sh_v2", version: 2, title: "Raft, from the paper up", decidedAt: new Date("2026-03-02T10:00:00Z") },
			{ ...base, id: "sh_p", lineage: "lin2", version: 1, title: "Pending one", status: "pending" },
		]);
		await t.db.insert(tracks).values([
			{ id: "copy-1", userId: reader.userId, code: "R1", title: "Raft v1", origin: "community", sharedId: "sh_v1", definition: {} },
			{ id: "copy-2", userId: reader.userId, code: "R2", title: "Raft", origin: "community", sharedId: "sh_v2", definition: {} },
			{ id: "copy-own", userId: me.userId, code: "R3", title: "Raft", origin: "community", sharedId: "sh_v2", definition: {} },
		]);
		const page = await t.json<ProfilePage>(await get(t, "/api/v1/profile", me));
		expect(page.show.authored).toEqual([{ title: "Raft, from the paper up", description: "About it", cover: expect.stringMatching(/^~/), sections: 14, hours: 9, learners: 1 }]);
		expect(JSON.stringify(page.show)).not.toContain("sh_v2");
		const noAuthored = await t.json<ProfilePage>(await patch(t, me, { hiddenBlocks: ["authored"] }));
		expect(noAuthored.show).not.toHaveProperty("authored");
	});

	it("the public file is the same one the learner previews", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		await seed(t, me.userId);
		const page = await t.json<ProfilePage>(await patch(t, me, { displayName: "Ada", handle: "ada", isPublic: true }));
		const res = await get(t, "/api/v1/public/profiles/ada");
		expect(res.status).toBe(200);
		expect(await t.json(res)).toEqual(JSON.parse(JSON.stringify(page.show)));
		expect((await get(t, "/api/v1/public/profiles/nobody")).status).toBe(404);
	});
});
