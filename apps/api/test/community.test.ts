/**
 * Community tracks: a learner shares a track they planned or imported, the owner approves it, other learners
 * browse it, preview it, add their own copy and report it. What must never happen is tested by name: a track
 * that is not approved is never shown to anyone else, a share never carries anything personal, and a learner's
 * copy outlives the share.
 */
import { and, eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import type { AdminOverview } from "@renfy/core/contract";
import type { AdminCommunity, CommunityPage, CommunityTrackDetail, OwnShare, TrackShareInfo } from "@renfy/core/community";
import type { CourseSummary, CourseView } from "@renfy/core/course";
import { events, sharedTrackReports, sharedTracks, tracks, user } from "@renfy/db";
import { makeTestApp, type SignedUp, type TestApp } from "./helpers.ts";
import { LIBRARY_ID } from "./ids.ts";

const V1 = "/api/v1";
const DESC = "A plan for nurses who want data skills: statistics first, then a little code, all from free books and videos.";
const REASON = "Several of the links go to a page that needs a login.";

const send = (t: TestApp, who: { headers: Record<string, string> }, method: string, path: string, json?: unknown) => t.request(`${V1}${path}`, { method, headers: who.headers, ...(json === undefined ? {} : { json }) });

function definition(id: string, count = 6, extra: Record<string, unknown> = {}) {
	return {
		id,
		code: "NURSE",
		title: "Data skills for nurses",
		url: "https://example.org/",
		summary: "My old summary",
		goal: "Get the analyst job at Acme in spring",
		background: "I am a night-shift nurse with two kids",
		hoursPerWeek: 7,
		origin: "designed",
		createdAt: "2026-01-01T00:00:00Z",
		materials: [{ id: "m", title: "Seeing the data", author: "A. Writer", url: "https://example.org/book", kind: "book", free: true, why: "Clear and free." }],
		sections: Array.from({ length: count }, (_, i) => ({ id: `1.${i + 1}`, chapter: 1, chapterTitle: "Start", title: `Part ${i + 1}`, isIntro: false, url: `https://example.org/p${i + 1}`, words: 600, minutes: 15, materialId: "m", ...(i === 0 ? { file: "/Users/me/private.md" } : {}) })),
		...extra,
	};
}

async function ownTrack(t: TestApp, me: SignedUp, id = "designed-ab12", opts: { origin?: string; count?: number; archived?: boolean; sharedId?: string | null } = {}) {
	const def = definition(id, opts.count ?? 6, { origin: opts.origin ?? "designed" });
	await t.db.insert(tracks).values({
		id,
		userId: me.userId,
		code: `C${id.replace(/[^a-z0-9]/gi, "").slice(-8).toUpperCase()}`,
		title: def.title,
		origin: opts.origin ?? "designed",
		definition: def,
		...(opts.archived ? { archivedAt: new Date() } : {}),
		...(opts.sharedId ? { sharedId: opts.sharedId } : {}),
	});
	return id;
}

async function admin(t: TestApp) {
	const a = await t.signUp("boss@example.com", "Boss");
	await t.db.update(user).set({ role: "admin" }).where(eq(user.id, a.userId));
	return a;
}

const share = (t: TestApp, me: SignedUp, trackId: string, description = DESC) => send(t, me, "POST", `/tracks/${trackId}/share`, { description });
const info = async (t: TestApp, me: SignedUp, trackId: string) => t.json<TrackShareInfo>(await send(t, me, "GET", `/tracks/${trackId}/share`));
const approve = (t: TestApp, a: SignedUp, id: string) => send(t, a, "POST", `/admin/community/${id}/approve`);
const community = async (t: TestApp, me: SignedUp, query = "") => t.json<CommunityPage>(await send(t, me, "GET", `/community${query}`));

/** Author shares, owner approves; returns the shared row id. */
async function approved(t: TestApp, author: SignedUp, boss: SignedUp, trackId?: string) {
	const id = trackId ?? (await ownTrack(t, author));
	const res = await share(t, author, id);
	expect(res.status).toBe(200);
	const { share: s } = await t.json<TrackShareInfo>(res);
	const [row] = await t.db.select().from(sharedTracks).where(eq(sharedTracks.lineage, s!.id));
	expect((await approve(t, boss, row!.id)).status).toBe(200);
	return { trackId: id, sharedId: row!.id, lineage: s!.id };
}

describe("who can share what", () => {
	it("tells the track page whether it may be shared, and why not", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		expect((await info(t, me, await ownTrack(t, me))).canShare).toEqual({ ok: true });
		const few = await ownTrack(t, me, "designed-few1", { count: 4 });
		expect((await info(t, me, few)).canShare).toMatchObject({ ok: false, reason: expect.stringContaining("at least 5 sections") });
		const arch = await ownTrack(t, me, "designed-arch", { archived: true });
		expect((await info(t, me, arch)).canShare).toMatchObject({ ok: false, reason: expect.stringContaining("archived") });
		const lib = await ownTrack(t, me, `${LIBRARY_ID}-4k2x`, { origin: "library" });
		expect((await info(t, me, lib)).canShare).toMatchObject({ ok: false, reason: expect.stringContaining("curated") });
		expect((await send(t, me, "GET", "/tracks/nope/share")).status).toBe(404);
	});

	it("refuses a curated track, a short track, an archived track, someone else's track and a copy from the community", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const other = await t.signUp("other@example.com", "Other");
		const lib = await ownTrack(t, me, `${LIBRARY_ID}-4k2x`, { origin: "library" });
		expect((await share(t, me, lib)).status).toBe(400);
		expect((await share(t, me, await ownTrack(t, me, "designed-few1", { count: 4 }))).status).toBe(400);
		expect((await share(t, me, await ownTrack(t, me, "designed-arch", { archived: true }))).status).toBe(400);
		const mine = await ownTrack(t, me);
		expect((await share(t, other, mine)).status).toBe(404);
		const boss = await admin(t);
		const { sharedId } = await approved(t, other, boss, await ownTrack(t, other, "imported-oth1", { origin: "imported" }));
		const copy = await ownTrack(t, me, "community-cp01", { sharedId });
		const res = await share(t, me, copy);
		expect(res.status).toBe(400);
		expect((await t.json<{ error: string }>(res)).error).toMatch(/community/);
		expect(await t.db.select().from(sharedTracks).where(eq(sharedTracks.userId, me.userId))).toHaveLength(0);
	});

	it("needs a description of 40 to 400 characters", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const id = await ownTrack(t, me);
		const short = await share(t, me, id, "Too short");
		expect(short.status).toBe(400);
		expect((await t.json<{ error: string }>(short)).error).toMatch(/at least 40/);
		expect((await share(t, me, id, "x".repeat(401))).status).toBe(400);
		expect((await send(t, me, "POST", `/tracks/${id}/share`, {})).status).toBe(400);
		expect(await t.db.select().from(sharedTracks)).toHaveLength(0);
	});
});

describe("sharing stores a snapshot with nothing personal in it", () => {
	it("keeps the title, the description as its summary, the materials and the sections, and nothing else", async () => {
		const t = await makeTestApp();
		const me = await t.signUp("maya@example.com", "Maya");
		const id = await ownTrack(t, me);
		const res = await share(t, me, id, `  ${DESC}  `);
		expect(res.status).toBe(200);
		const out = await t.json<TrackShareInfo>(res);
		expect(out.share).toMatchObject({ trackId: id, title: "Data skills for nurses", description: DESC, sections: 6, version: 1, status: "pending", learners: 0, live: false });
		const [row] = await t.db.select().from(sharedTracks);
		const snap = row!.snapshot as Record<string, unknown>;
		expect(snap.summary).toBe(DESC);
		expect((snap.sections as unknown[]).length).toBe(6);
		expect((snap.materials as unknown[]).length).toBe(1);
		const text = JSON.stringify(snap);
		for (const secret of ["Acme", "night-shift", "private.md", "hoursPerWeek", "goal", "background", "createdAt"]) expect(text, secret).not.toContain(secret);
		expect(row!.status).toBe("pending");
		const names = (await t.db.select().from(events).where(eq(events.userId, me.userId))).map((e) => e.name);
		expect(names).toContain("track_shared");
	});

	it("never changes: editing the track afterwards does not touch what was sent", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const id = await ownTrack(t, me);
		await share(t, me, id);
		await send(t, me, "PATCH", `/tracks/${id}`, { title: "A new name" });
		const [row] = await t.db.select().from(sharedTracks);
		expect(row!.title).toBe("Data skills for nurses");
		expect((row!.snapshot as { title: string }).title).toBe("Data skills for nurses");
	});

	it("puts the share on the track page and in Tracks you shared", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const id = await ownTrack(t, me);
		await share(t, me, id);
		expect((await info(t, me, id)).share).toMatchObject({ status: "pending", title: "Data skills for nurses" });
		const list = await t.json<OwnShare[]>(await send(t, me, "GET", "/me/shared"));
		expect(list.map((s) => [s.trackId, s.status])).toEqual([[id, "pending"]]);
	});
});

describe("limits", () => {
	it("allows five shares a day", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const ids = [];
		for (let i = 0; i < 6; i++) ids.push(await ownTrack(t, me, `designed-t${i}00`.slice(0, 12)));
		for (let i = 0; i < 5; i++) expect((await share(t, me, ids[i]!)).status).toBe(200);
		const sixth = await share(t, me, ids[5]!);
		expect(sixth.status).toBe(429);
		expect((await t.json<{ error: string }>(sixth)).error).toMatch(/tomorrow|today/i);
	});

	it("allows twenty live shares", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		for (let i = 0; i < 20; i++) {
			const id = await ownTrack(t, me, `designed-l${String(i).padStart(2, "0")}`);
			await t.db.insert(sharedTracks).values({ id: `s${i}`, lineage: `s${i}`, userId: me.userId, sourceTrackId: id, title: "T", description: DESC, snapshot: definition(id), sections: 6, hours: 2, status: i % 2 ? "approved" : "pending" });
		}
		const extra = await ownTrack(t, me, "designed-extra");
		const res = await share(t, me, extra);
		expect(res.status).toBe(409);
		expect((await t.json<{ error: string }>(res)).error).toMatch(/20/);
		// Sending a new version of a share that is already live is not a twenty-first share.
		expect((await share(t, me, "designed-l00")).status).toBe(200);
	});

	it("allows ten reports a day", async () => {
		const t = await makeTestApp();
		const boss = await admin(t);
		const reader = await t.signUp("r@example.com", "Reader");
		const ids: string[] = [];
		for (let i = 0; i < 11; i++) {
			const author = await t.signUp(`a${i}@example.com`, `Author ${i}`);
			ids.push((await approved(t, author, boss, await ownTrack(t, author, `designed-r${String(i).padStart(2, "0")}`))).sharedId);
		}
		for (let i = 0; i < 10; i++) expect((await send(t, reader, "POST", `/community/${ids[i]}/report`, { reason: "This copies a paid course." })).status).toBe(200);
		expect((await send(t, reader, "POST", `/community/${ids[10]}/report`, { reason: "This copies a paid course." })).status).toBe(429);
	});
});

describe("what other learners can see", () => {
	it("shows nothing until the owner approves, and never a pending, rejected or withdrawn track, even by guessing its id", async () => {
		const t = await makeTestApp();
		const author = await t.signUp("a@example.com", "Asha");
		const reader = await t.signUp("r@example.com", "Reader");
		const boss = await admin(t);
		const id = await ownTrack(t, author);
		await share(t, author, id);
		const [row] = await t.db.select().from(sharedTracks);
		expect((await community(t, reader)).items).toEqual([]);
		for (const call of [() => send(t, reader, "GET", `/community/${row!.id}`), () => send(t, reader, "POST", `/community/${row!.id}/add`), () => send(t, reader, "POST", `/community/${row!.id}/report`, { reason: "A long enough reason" })]) {
			expect((await call()).status, "pending").toBe(404);
		}
		// The author may read their own.
		expect((await send(t, author, "GET", `/community/${row!.id}`)).status).toBe(200);

		expect((await send(t, boss, "POST", `/admin/community/${row!.id}/reject`, { reason: REASON })).status).toBe(200);
		expect((await send(t, reader, "GET", `/community/${row!.id}`)).status, "rejected").toBe(404);
		expect((await community(t, reader)).total).toBe(0);

		await share(t, author, id);
		const [second] = (await t.db.select().from(sharedTracks).where(eq(sharedTracks.status, "pending")));
		await approve(t, boss, second!.id);
		expect((await send(t, reader, "GET", `/community/${second!.id}`)).status).toBe(200);
		await send(t, author, "DELETE", `/me/shared/${second!.lineage}`);
		expect((await send(t, reader, "GET", `/community/${second!.id}`)).status, "withdrawn").toBe(404);
		expect((await send(t, reader, "POST", `/community/${second!.id}/add`)).status).toBe(404);
		expect((await community(t, reader)).items).toEqual([]);
	});

	it("lists an approved track with its description, size, materials, author and how many learners added it, most added first", async () => {
		const t = await makeTestApp();
		const boss = await admin(t);
		const maya = await t.signUp("maya@example.com", "Maya");
		const ben = await t.signUp("ben@example.com", "Ben");
		const reader = await t.signUp("r@example.com", "Reader");
		const quiet = await approved(t, ben, boss, await ownTrack(t, ben, "imported-ben1", { origin: "imported" }));
		const popular = await approved(t, maya, boss, await ownTrack(t, maya, "designed-may1"));
		for (const n of ["x", "y"]) {
			const l = await t.signUp(`${n}@example.com`, n);
			expect((await send(t, l, "POST", `/community/${popular.sharedId}/add`)).status).toBeLessThan(300);
		}
		const page = await community(t, reader);
		expect(page.total).toBe(2);
		expect(page.items.map((i) => i.id)).toEqual([popular.sharedId, quiet.sharedId]);
		expect(page.items[0]).toMatchObject({ title: "Data skills for nurses", description: DESC, sections: 6, unit: "section", materials: ["Seeing the data"], by: "Maya", learners: 2, added: null });
		expect(page.items[1]).toMatchObject({ by: "Ben", learners: 0 });
	});

	it("does not list the learner's own shares, and searches title and description", async () => {
		const t = await makeTestApp();
		const boss = await admin(t);
		const maya = await t.signUp("maya@example.com", "Maya");
		const ben = await t.signUp("ben@example.com", "Ben");
		await approved(t, maya, boss, await ownTrack(t, maya, "designed-may1"));
		const b = await ownTrack(t, ben, "imported-ben1", { origin: "imported" });
		await share(t, ben, b, "A long reading list on type theory and proof assistants for people who like to prove things.");
		const [row] = await t.db.select().from(sharedTracks).where(eq(sharedTracks.userId, ben.userId));
		await approve(t, boss, row!.id);
		expect((await community(t, maya)).items.map((i) => i.by)).toEqual(["Ben"]);
		const reader = await t.signUp("r@example.com", "Reader");
		expect((await community(t, reader, "?q=statistics")).items.map((i) => i.by)).toEqual(["Maya"]);
		expect((await community(t, reader, "?q=PROOF")).items.map((i) => i.by)).toEqual(["Ben"]);
		expect((await community(t, reader, "?q=nothing-like-this")).items).toEqual([]);
		expect((await community(t, reader, "?q=%25")).items).toEqual([]);
		expect((await community(t, reader, "?limit=1")).items).toHaveLength(1);
		expect((await community(t, reader, "?limit=1")).total).toBe(2);
		expect((await community(t, reader, "?limit=1&offset=1")).items).toHaveLength(1);
	});

	it("hides the tracks of a banned author, and of a deleted one", async () => {
		const t = await makeTestApp();
		const boss = await admin(t);
		const maya = await t.signUp("maya@example.com", "Maya");
		const reader = await t.signUp("r@example.com", "Reader");
		const { sharedId } = await approved(t, maya, boss);
		expect((await community(t, reader)).total).toBe(1);
		await t.db.update(user).set({ banned: true }).where(eq(user.id, maya.userId));
		expect((await community(t, reader)).total).toBe(0);
		expect((await send(t, reader, "GET", `/community/${sharedId}`)).status).toBe(404);
		await t.db.update(user).set({ banned: false }).where(eq(user.id, maya.userId));
		expect((await community(t, reader)).total).toBe(1);
	});

	it("previews the sections with their links and the materials, as plain text", async () => {
		const t = await makeTestApp();
		const boss = await admin(t);
		const maya = await t.signUp("maya@example.com", "<b>Maya</b>");
		const reader = await t.signUp("r@example.com", "Reader");
		const { sharedId } = await approved(t, maya, boss);
		const d = await t.json<CommunityTrackDetail>(await send(t, reader, "GET", `/community/${sharedId}`));
		expect(d.sectionList).toHaveLength(6);
		expect(d.sectionList[0]).toEqual({ id: "1.1", chapter: 1, chapterTitle: "Start", title: "Part 1", url: "https://example.org/p1" });
		expect(d.materialList).toEqual([{ title: "Seeing the data", url: "https://example.org/book", kind: "book" }]);
		expect(d.by).toBe("<b>Maya</b>"); // the screens show it as text
		expect(d.reported).toBe(false);
	});

	it("checks the snapshot again before serving, and leaves out one that is not a valid track or has a link that is not a web link", async () => {
		const t = await makeTestApp();
		const boss = await admin(t);
		const maya = await t.signUp("maya@example.com", "Maya");
		const reader = await t.signUp("r@example.com", "Reader");
		const { sharedId } = await approved(t, maya, boss);
		const [row] = await t.db.select().from(sharedTracks).where(eq(sharedTracks.id, sharedId));
		const snap = structuredClone(row!.snapshot) as { sections: Array<{ url: string }> };
		snap.sections[2]!.url = "javascript:alert(1)";
		await t.db.update(sharedTracks).set({ snapshot: snap }).where(eq(sharedTracks.id, sharedId));
		expect((await community(t, reader)).items).toEqual([]);
		expect((await send(t, reader, "GET", `/community/${sharedId}`)).status).toBe(404);
		expect((await send(t, reader, "POST", `/community/${sharedId}/add`)).status).toBe(404);
	});

	it("needs sign-in", async () => {
		const t = await makeTestApp();
		for (const [m, p] of [["GET", "/community"], ["GET", "/community/x"], ["POST", "/community/x/add"], ["GET", "/me/shared"], ["GET", "/tracks/x/share"]] as const) {
			expect((await t.request(`${V1}${p}`, { method: m })).status, p).toBe(401);
		}
	});
});

describe("adding a community track", () => {
	it("makes the learner's own track with the same plan, remembers where it came from, and says so on the track page", async () => {
		const t = await makeTestApp();
		const boss = await admin(t);
		const maya = await t.signUp("maya@example.com", "Maya");
		const reader = await t.signUp("r@example.com", "Reader");
		const { sharedId } = await approved(t, maya, boss);
		const res = await send(t, reader, "POST", `/community/${sharedId}/add`);
		expect(res.status).toBe(201);
		const { trackId, existing } = await t.json<{ trackId: string; existing: boolean }>(res);
		expect(existing).toBe(false);
		const [row] = await t.db.select().from(tracks).where(eq(tracks.id, trackId));
		expect(row).toMatchObject({ userId: reader.userId, origin: "designed", sharedId, libraryId: null, title: "Data skills for nurses" });
		const def = row!.definition as Record<string, unknown>;
		for (const k of ["goal", "background", "hoursPerWeek", "level", "area"]) expect(k in def).toBe(false);
		expect(def.summary).toBe(DESC);
		const view = await t.json<CourseView>(await send(t, reader, "GET", `/tracks/${trackId}`));
		expect(view.total).toBe(6);
		expect(view.done).toBe(0);
		const who = await info(t, reader, trackId);
		expect(who.from).toEqual({ id: sharedId, by: "Maya" });
		expect(who.canShare.ok).toBe(false);
		const names = (await t.db.select().from(events).where(eq(events.userId, reader.userId))).map((e) => e.name);
		expect(names).toContain("community_track_added");
		const list = await t.json<{ active: CourseSummary[] }>(await send(t, reader, "GET", "/tracks"));
		expect(list.active.map((s) => s.id)).toEqual([trackId]);
	});

	it("opens the copy the learner already has when they add the same one again, and shows it in the list", async () => {
		const t = await makeTestApp();
		const boss = await admin(t);
		const maya = await t.signUp("maya@example.com", "Maya");
		const reader = await t.signUp("r@example.com", "Reader");
		const { sharedId } = await approved(t, maya, boss);
		const first = await t.json<{ trackId: string }>(await send(t, reader, "POST", `/community/${sharedId}/add`));
		const again = await send(t, reader, "POST", `/community/${sharedId}/add`);
		expect(again.status).toBe(200);
		expect(await t.json(again)).toEqual({ trackId: first.trackId, existing: true });
		expect(await t.db.select().from(tracks).where(eq(tracks.userId, reader.userId))).toHaveLength(1);
		expect((await community(t, reader)).items[0]!.added).toBe(first.trackId);
		expect((await community(t, reader)).items[0]!.learners).toBe(1);
	});

	it("does not let an author add their own track", async () => {
		const t = await makeTestApp();
		const boss = await admin(t);
		const maya = await t.signUp("maya@example.com", "Maya");
		const { sharedId } = await approved(t, maya, boss);
		const res = await send(t, maya, "POST", `/community/${sharedId}/add`);
		expect(res.status).toBe(400);
		expect((await t.json<{ error: string }>(res)).error).toMatch(/your own/);
	});

	it("keeps the learner's copy when the author withdraws, is taken down, or deletes their account", async () => {
		const t = await makeTestApp();
		const boss = await admin(t);
		const maya = await t.signUp("maya@example.com", "Maya");
		const reader = await t.signUp("r@example.com", "Reader");
		const { sharedId, lineage } = await approved(t, maya, boss);
		const { trackId } = await t.json<{ trackId: string }>(await send(t, reader, "POST", `/community/${sharedId}/add`));
		await send(t, maya, "DELETE", `/me/shared/${lineage}`);
		expect((await send(t, reader, "GET", `/tracks/${trackId}`)).status).toBe(200);
		expect((await info(t, reader, trackId)).from).toEqual({ id: sharedId, by: "Maya" });
		// The author deletes their account: their shared tracks go, the copy stays.
		expect((await send(t, maya, "DELETE", "/me")).status).toBe(200);
		expect(await t.db.select().from(sharedTracks)).toHaveLength(0);
		expect((await send(t, reader, "GET", `/tracks/${trackId}`)).status).toBe(200);
		const [row] = await t.db.select().from(tracks).where(eq(tracks.id, trackId));
		expect(row!.sharedId).toBeNull();
		expect((await info(t, reader, trackId)).from).toBeNull();
	});
});

describe("reporting", () => {
	it("takes a reason of 10 to 500 characters, once per learner per track", async () => {
		const t = await makeTestApp();
		const boss = await admin(t);
		const maya = await t.signUp("maya@example.com", "Maya");
		const reader = await t.signUp("r@example.com", "Reader");
		const { sharedId } = await approved(t, maya, boss);
		const url = `/community/${sharedId}/report`;
		expect((await send(t, reader, "POST", url, { reason: "Too short" })).status).toBe(400);
		expect((await send(t, reader, "POST", url, { reason: "x".repeat(501) })).status).toBe(400);
		expect((await send(t, reader, "POST", url, { reason: "These links go to a paid course." })).status).toBe(200);
		const again = await send(t, reader, "POST", url, { reason: "Still a paid course, to be clear." });
		expect(again.status).toBe(409);
		expect((await t.json<{ error: string }>(again)).error).toMatch(/already reported/);
		expect(await t.db.select().from(sharedTrackReports)).toHaveLength(1);
		expect((await t.json<CommunityTrackDetail>(await send(t, reader, "GET", `/community/${sharedId}`))).reported).toBe(true);
		const own = await send(t, maya, "POST", url, { reason: "Reporting my own track here." });
		expect(own.status).toBe(400);
		const names = (await t.db.select().from(events).where(eq(events.userId, reader.userId))).map((e) => e.name);
		expect(names).toContain("community_track_reported");
	});
});

describe("sharing again, and withdrawing", () => {
	it("sends a new version for review while the approved one stays visible, until the new one is approved", async () => {
		const t = await makeTestApp();
		const boss = await admin(t);
		const maya = await t.signUp("maya@example.com", "Maya");
		const reader = await t.signUp("r@example.com", "Reader");
		const { trackId, sharedId, lineage } = await approved(t, maya, boss);
		await send(t, maya, "PATCH", `/tracks/${trackId}`, { title: "Data skills, second edition" });
		const res = await share(t, maya, trackId, "Second edition: now with a chapter on charts, still all free books and videos for nurses.");
		expect(res.status).toBe(200);
		const own = (await t.json<TrackShareInfo>(res)).share!;
		expect(own).toMatchObject({ id: lineage, version: 2, status: "pending", live: true, title: "Data skills, second edition" });
		expect(own.id).toBe(lineage);
		// Others still see version 1.
		const page = await community(t, reader);
		expect(page.items.map((i) => [i.id, i.title])).toEqual([[sharedId, "Data skills for nurses"]]);
		const [v2] = await t.db.select().from(sharedTracks).where(and(eq(sharedTracks.lineage, lineage), eq(sharedTracks.version, 2)));
		await approve(t, boss, v2!.id);
		expect((await community(t, reader)).items.map((i) => [i.id, i.title])).toEqual([[v2!.id, "Data skills, second edition"]]);
		const rows = await t.db.select().from(sharedTracks).where(eq(sharedTracks.lineage, lineage));
		expect(rows.map((r) => [r.version, r.status]).sort()).toEqual([[1, "superseded"], [2, "approved"]]);
		// One share, not two.
		expect(await t.json<OwnShare[]>(await send(t, maya, "GET", "/me/shared"))).toHaveLength(1);
	});

	it("replaces a version that is still waiting", async () => {
		const t = await makeTestApp();
		const maya = await t.signUp("maya@example.com", "Maya");
		const id = await ownTrack(t, maya);
		await share(t, maya, id);
		await share(t, maya, id);
		const rows = await t.db.select().from(sharedTracks);
		expect(rows.map((r) => [r.version, r.status]).sort()).toEqual([[1, "superseded"], [2, "pending"]]);
	});

	it("counts the learners who added any version", async () => {
		const t = await makeTestApp();
		const boss = await admin(t);
		const maya = await t.signUp("maya@example.com", "Maya");
		const reader = await t.signUp("r@example.com", "Reader");
		const { trackId, sharedId, lineage } = await approved(t, maya, boss);
		await send(t, reader, "POST", `/community/${sharedId}/add`);
		await share(t, maya, trackId);
		const [v2] = await t.db.select().from(sharedTracks).where(and(eq(sharedTracks.lineage, lineage), eq(sharedTracks.version, 2)));
		await approve(t, boss, v2!.id);
		const mine = await t.json<OwnShare[]>(await send(t, maya, "GET", "/me/shared"));
		expect(mine[0]).toMatchObject({ learners: 1, version: 2, status: "approved", live: true });
		// The reader opens the copy they have, not a second one, from the new version too.
		const again = await t.json<{ existing: boolean }>(await send(t, reader, "POST", `/community/${v2!.id}/add`));
		expect(again.existing).toBe(true);
	});

	it("withdraws at any time: nobody else sees it, it leaves the list, and the learner can share again", async () => {
		const t = await makeTestApp();
		const boss = await admin(t);
		const maya = await t.signUp("maya@example.com", "Maya");
		const other = await t.signUp("o@example.com", "Other");
		const { trackId, lineage } = await approved(t, maya, boss);
		expect((await send(t, other, "DELETE", `/me/shared/${lineage}`)).status).toBe(404);
		expect((await send(t, maya, "DELETE", `/me/shared/${lineage}`)).status).toBe(200);
		expect(await t.json<OwnShare[]>(await send(t, maya, "GET", "/me/shared"))).toEqual([]);
		expect((await info(t, maya, trackId)).share).toBeNull();
		expect((await community(t, other)).total).toBe(0);
		expect((await share(t, maya, trackId)).status).toBe(200);
		expect((await info(t, maya, trackId)).share).toMatchObject({ status: "pending", version: 2 });
		const names = (await t.db.select().from(events).where(eq(events.userId, maya.userId))).map((e) => e.name);
		expect(names).toContain("track_share_withdrawn");
	});
});

describe("the owner's review", () => {
	it("is for the owner only", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		for (const [m, p] of [["GET", "/admin/community"], ["POST", "/admin/community/x/approve"], ["POST", "/admin/community/x/reject"], ["POST", "/admin/community/x/take-down"]] as const) {
			expect((await send(t, me, m, p, m === "POST" ? { reason: REASON } : undefined)).status, p).toBe(403);
		}
	});

	it("lists what is waiting, oldest first, with the author's name and email and the whole plan", async () => {
		const t = await makeTestApp();
		const boss = await admin(t);
		const maya = await t.signUp("maya@example.com", "Maya");
		const ben = await t.signUp("ben@example.com", "Ben");
		await share(t, ben, await ownTrack(t, ben, "imported-ben1", { origin: "imported" }));
		await share(t, maya, await ownTrack(t, maya));
		await t.db.update(sharedTracks).set({ createdAt: new Date("2026-01-01T00:00:00Z") }).where(eq(sharedTracks.userId, maya.userId));
		const q = await t.json<AdminCommunity>(await send(t, boss, "GET", "/admin/community"));
		expect(q.queue.map((s) => s.author.name)).toEqual(["Maya", "Ben"]);
		expect(q.queue[0]).toMatchObject({ author: { name: "Maya", email: "maya@example.com" }, title: "Data skills for nurses", description: DESC, version: 1, sections: 6 });
		expect(q.queue[0]!.sectionList).toHaveLength(6);
		expect(q.queue[0]!.sectionList[0]!.url).toBe("https://example.org/p1");
		expect(q.queue[0]!.materialList[0]!.title).toBe("Seeing the data");
		expect(q.counts).toEqual({ waiting: 2, approved: 0, reported: 0 });
	});

	it("approves, and records it without counting it as the learner's own activity", async () => {
		const t = await makeTestApp();
		const boss = await admin(t);
		const maya = await t.signUp("maya@example.com", "Maya");
		const { sharedId } = await approved(t, maya, boss);
		const q = await t.json<AdminCommunity>(await send(t, boss, "GET", "/admin/community"));
		expect(q.queue).toEqual([]);
		expect(q.approved.map((s) => s.id)).toEqual([sharedId]);
		expect(q.counts).toEqual({ waiting: 0, approved: 1, reported: 0 });
		const names = (await t.db.select().from(events).where(eq(events.userId, maya.userId))).map((e) => e.name);
		expect(names).toContain("community_track_approved");
		expect((await approve(t, boss, sharedId)).status).toBe(409);
		expect((await approve(t, boss, "nope")).status).toBe(404);
	});

	it("rejects with a reason the learner reads, and needs the reason", async () => {
		const t = await makeTestApp();
		const boss = await admin(t);
		const maya = await t.signUp("maya@example.com", "Maya");
		const id = await ownTrack(t, maya);
		await share(t, maya, id);
		const [row] = await t.db.select().from(sharedTracks);
		const url = `/admin/community/${row!.id}/reject`;
		expect((await send(t, boss, "POST", url, {})).status).toBe(400);
		expect((await send(t, boss, "POST", url, { reason: "no" })).status).toBe(400);
		expect((await send(t, boss, "POST", url, { reason: REASON })).status).toBe(200);
		expect((await info(t, maya, id)).share).toMatchObject({ status: "rejected", reason: REASON, live: false });
		expect((await send(t, boss, "POST", url, { reason: REASON })).status).toBe(409);
		const names = (await t.db.select().from(events).where(eq(events.userId, maya.userId))).map((e) => e.name);
		expect(names).toContain("community_track_rejected");
		// The learner can change the track and send it again.
		expect((await share(t, maya, id)).status).toBe(200);
	});

	it("takes an approved track down with a reason, and only an approved one", async () => {
		const t = await makeTestApp();
		const boss = await admin(t);
		const maya = await t.signUp("maya@example.com", "Maya");
		const reader = await t.signUp("r@example.com", "Reader");
		const { trackId, sharedId } = await approved(t, maya, boss);
		const { trackId: copy } = await t.json<{ trackId: string }>(await send(t, reader, "POST", `/community/${sharedId}/add`));
		const url = `/admin/community/${sharedId}/take-down`;
		expect((await send(t, boss, "POST", url, { reason: "short" })).status).toBe(400);
		expect((await send(t, boss, "POST", url, { reason: "It copies a paid course word for word." })).status).toBe(200);
		expect((await send(t, reader, "GET", `/community/${sharedId}`)).status).toBe(404);
		expect((await community(t, reader)).total).toBe(0);
		expect((await info(t, maya, trackId)).share).toMatchObject({ status: "taken_down", reason: "It copies a paid course word for word." });
		expect((await send(t, boss, "POST", url, { reason: REASON })).status).toBe(409);
		expect((await send(t, reader, "GET", `/tracks/${copy}`)).status).toBe(200);
		const names = (await t.db.select().from(events).where(eq(events.userId, maya.userId))).map((e) => e.name);
		expect(names).toContain("community_track_taken_down");
	});

	it("shows reports with their reasons beside the track", async () => {
		const t = await makeTestApp();
		const boss = await admin(t);
		const maya = await t.signUp("maya@example.com", "Maya");
		const r1 = await t.signUp("r1@example.com", "Rita");
		const { sharedId } = await approved(t, maya, boss);
		const cy = await t.signUp("c@example.com", "Cy");
		await approved(t, cy, boss, await ownTrack(t, cy, "designed-cy01"));
		await send(t, r1, "POST", `/community/${sharedId}/report`, { reason: "These links go to a paid course." });
		const q = await t.json<AdminCommunity>(await send(t, boss, "GET", "/admin/community"));
		const reported = q.approved.find((s) => s.id === sharedId)!;
		expect(reported.reports).toHaveLength(1);
		expect(reported.reports[0]).toMatchObject({ reason: "These links go to a paid course.", by: "Rita" });
		expect(q.counts.reported).toBe(1);
	});
});

describe("analytics and exports", () => {
	it("does not break the admin pages, and the owner's decisions are not a learner's activity", async () => {
		const t = await makeTestApp();
		const boss = await admin(t);
		const maya = await t.signUp("maya@example.com", "Maya");
		await approved(t, maya, boss);
		await t.db.delete(events).where(eq(events.name, "signed_up"));
		await t.db.delete(events).where(eq(events.name, "track_shared"));
		const o = await t.json<AdminOverview>(await send(t, boss, "GET", "/admin/overview"));
		expect(o.totals.activeToday).toBe(0);
		expect(o.community).toEqual({ waiting: 0, approved: 1, reported: 0 });
		for (const p of ["retention", "learning", "costs", "users"]) expect((await send(t, boss, "GET", `/admin/${p}`)).status, p).toBe(200);
		expect((await send(t, boss, "GET", `/admin/users/${maya.userId}`)).status).toBe(200);
	});

	it("puts the learner's shared tracks and reports in their export", async () => {
		const t = await makeTestApp();
		const boss = await admin(t);
		const maya = await t.signUp("maya@example.com", "Maya");
		const reader = await t.signUp("r@example.com", "Reader");
		const { sharedId } = await approved(t, maya, boss);
		await send(t, reader, "POST", `/community/${sharedId}/report`, { reason: "These links go to a paid course." });
		const mine = await t.json<{ sharedTracks: Array<{ id: string; description: string; status: string }>; sharedTrackReports: unknown[] }>(await send(t, maya, "GET", "/me/export"));
		expect(mine.sharedTracks.map((s) => [s.id, s.status])).toEqual([[sharedId, "approved"]]);
		expect(mine.sharedTracks[0]!.description).toBe(DESC);
		expect(mine.sharedTrackReports).toEqual([]);
		const theirs = await t.json<{ sharedTracks: unknown[]; sharedTrackReports: Array<{ reason: string }> }>(await send(t, reader, "GET", "/me/export"));
		expect(theirs.sharedTracks).toEqual([]);
		expect(theirs.sharedTrackReports.map((r) => r.reason)).toEqual(["These links go to a paid course."]);
	});
});
