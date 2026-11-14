import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import type { ProfilePage } from "@renfy/core/contract";
import type { PublicProfile } from "@renfy/core/profile";
import { aiUsage, chats, graphNodes, publicProfiles, tracks } from "@renfy/db";
import { recordUsage } from "../src/services/metering.ts";
import { saveSectionUpdate } from "../src/services/learner.ts";
import { makeTestApp, type SignedUp, type TestApp } from "./helpers.ts";
import { scriptedClient, text } from "./tutor-helpers.ts";

const NOTE = "Maya can explain what the span of a set of vectors is and test whether a set is a basis.\n\nStill building: change of basis between two coordinate systems.";
const reply = (t: string) => ({ content: [text(t)], usage: { input_tokens: 400, output_tokens: 120 }, model: "claude-haiku-4-5" });

const get = (t: TestApp, me: SignedUp) => t.request("/api/v1/profile", { headers: me.headers });
const patch = (t: TestApp, me: SignedUp, json: unknown) => t.request("/api/v1/profile", { method: "PATCH", headers: me.headers, json });
const write = (t: TestApp, me: SignedUp) => t.request("/api/v1/profile/note", { method: "POST", headers: me.headers });
const remove = (t: TestApp, me: SignedUp) => t.request("/api/v1/profile/note", { method: "DELETE", headers: me.headers });
const message = async (res: Response) => ((await res.json()) as { error: string }).error;

/** A learner with a finished section in a visible track, a second track to hide, three sessions and two ideas. */
async function learner(t: TestApp, me: SignedUp, opts: { sessions?: number } = {}) {
	const def = (title: string, chapter: string) => ({
		id: "template", code: "TT", title, origin: "library", materials: [],
		sections: [
			{ id: "1.1", chapter: 1, chapterTitle: chapter, title: "First", isIntro: false, words: 400 },
			{ id: "1.2", chapter: 1, chapterTitle: chapter, title: "Second", isIntro: false, words: 400 },
		],
	});
	await t.db.insert(tracks).values([
		{ id: "trk-la", userId: me.userId, code: "LA", title: "Linear algebra", origin: "library", libraryId: "template", definition: def("Linear algebra", "Vectors") },
		{ id: "trk-secret", userId: me.userId, code: "SC", title: "Secret cooking", origin: "library", libraryId: "template", definition: def("Secret cooking", "Sauces") },
	]);
	await saveSectionUpdate(t.db, me.userId, "trk-la", "1.1", { done: true }, t.deps.now!());
	await saveSectionUpdate(t.db, me.userId, "trk-secret", "1.1", { done: true }, t.deps.now!());
	const n = opts.sessions ?? 3;
	const rows = Array.from({ length: n }, (_, i) => ({ id: `chat-${i}`, userId: me.userId, trackId: i === 2 ? "trk-secret" : "trk-la", sectionKey: "1.1", purpose: "lesson" as const, agent: "teacher" as const, title: "Lesson" }));
	if (n > 0) await t.db.insert(chats).values(rows);
	await t.db.insert(graphNodes).values([
		{ id: "n_aaaaaaaaaaaa", userId: me.userId, name: "Span", statement: "The span is every combination.", provenance: [{ chatId: "chat-0", messageId: "" }] },
		{ id: "n_bbbbbbbbbbbb", userId: me.userId, name: "Roux", statement: "A roux thickens a sauce.", provenance: [{ chatId: "chat-2", messageId: "" }] },
	]);
	await patch(t, me, { displayName: "Maya Okafor", handle: "maya", hiddenTrackIds: ["trk-secret"] });
}

async function ready(over: Parameters<typeof makeTestApp>[0] = {}, replyText = NOTE) {
	const fake = scriptedClient([], () => reply(replyText));
	const t = await makeTestApp({ anthropic: fake.client, ...over });
	const me = await t.signUp();
	await learner(t, me);
	return { t, me, fake };
}

describe("writing the tutor's note", () => {
	it("writes it on the helper model from facts, keeps it private at first, and meters it as a note", async () => {
		const { t, me, fake } = await ready();
		const res = await write(t, me);
		expect(res.status).toBe(200);
		const page = await t.json<ProfilePage>(res);
		expect(page.note).toEqual({ paragraphs: NOTE.split("\n\n"), at: "2026-03-10T12:00:00.000Z", sessions: 3 });
		expect(page.settings.showNote).toBe(false);
		expect(page.show).not.toHaveProperty("note");

		expect(fake.judged).toHaveLength(1);
		expect(fake.judged[0]).toMatchObject({ model: t.env.HELPER_MODEL });
		const sent = JSON.stringify(fake.judged[0]);
		expect(sent).toContain("Maya");
		expect(sent).not.toContain("Okafor");
		expect(sent).toContain("Linear algebra");
		expect(sent).toContain("Span");
		expect(sent).toContain("Still building:");
		for (const hidden of ["Secret cooking", "Sauces", "Roux", "roux"]) expect(sent).not.toContain(hidden);
		expect((await t.db.select().from(aiUsage)).map((r) => r.work)).toEqual(["note"]);

		const [row] = await t.db.select().from(publicProfiles).where(eq(publicProfiles.userId, me.userId));
		expect(row).toMatchObject({ note: NOTE, noteSessions: 3, showNote: false });
		expect(row!.noteAt?.toISOString()).toBe("2026-03-10T12:00:00.000Z");
		expect((await t.json<ProfilePage>(await get(t, me))).note?.paragraphs).toEqual(NOTE.split("\n\n"));
	});

	it("cleans what the model returns before it is stored", async () => {
		const { t, me } = await ready({}, "**Maya** can explain the span — and test a basis, with some care.\n\n- Still building: <b>change</b> of basis.");
		const page = await t.json<ProfilePage>(await write(t, me));
		expect(page.note!.paragraphs).toEqual(["Maya can explain the span, and test a basis, with some care.", "Still building: change of basis."]);
	});

	it("is for signed-in learners only", async () => {
		const t = await makeTestApp();
		expect((await t.request("/api/v1/profile/note", { method: "POST" })).status).toBe(401);
		expect((await t.request("/api/v1/profile/note", { method: "DELETE" })).status).toBe(401);
	});

	it("answers 503 with no AI, before anything is stored", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		await learner(t, me);
		const res = await write(t, me);
		expect(res.status).toBe(503);
		expect(await message(res)).toBe("The tutor's note needs the AI tutor, which is not available right now.");
		expect((await t.json<ProfilePage>(await get(t, me))).note).toBeNull();
		// With no tutor to ask, pressing again and again uses up none of the day's five: it is 503 every time, never 429.
		for (let i = 0; i < 6; i++) expect((await write(t, me)).status).toBe(503);
	});

	it("answers 400 when there is too little to write from, without calling the model", async () => {
		const fake = scriptedClient([], () => reply(NOTE));
		const t = await makeTestApp({ anthropic: fake.client });
		const me = await t.signUp();
		await learner(t, me, { sessions: 2 });
		const res = await write(t, me);
		expect(res.status).toBe(400);
		expect(await message(res)).toBe("Study a little more first: the tutor needs a few sessions to write from.");
		expect(fake.judged).toHaveLength(0);
	});

	it("answers 400 for a new learner too, and for sessions with nothing finished and few ideas", async () => {
		const fake = scriptedClient([], () => reply(NOTE));
		const t = await makeTestApp({ anthropic: fake.client });
		const me = await t.signUp();
		expect((await write(t, me)).status).toBe(400);
		await t.db.insert(tracks).values({ id: "trk-x", userId: me.userId, code: "X", title: "Empty", origin: "library", libraryId: "template", definition: { id: "template", code: "X", title: "Empty", origin: "library", materials: [], sections: [{ id: "1.1", chapter: 1, chapterTitle: "A", title: "A", isIntro: false, words: 10 }] } });
		await t.db.insert(chats).values(Array.from({ length: 4 }, (_, i) => ({ id: `c${i}`, userId: me.userId, trackId: "trk-x", sectionKey: "1.1", purpose: "lesson" as const, agent: "teacher" as const, title: "L" })));
		expect((await write(t, me)).status).toBe(400);
		expect(fake.judged).toHaveLength(0);
	});

	it("answers 503 and stores nothing when the reply is unusable", async () => {
		const { t, me } = await ready({}, "ok");
		const res = await write(t, me);
		expect(res.status).toBe(503);
		expect(await message(res)).toBe("The tutor could not write your note just now. Try again in a moment.");
		expect((await t.json<ProfilePage>(await get(t, me))).note).toBeNull();
	});

	it("refuses with the calm notice, before any model call, once the budget is used", async () => {
		const { t, me, fake } = await ready();
		await recordUsage(t.db, { userId: me.userId, work: "turn", model: "claude-sonnet-5-5", usage: { output_tokens: 600_000 }, ownKey: false, now: t.deps.now!() });
		t.setNow(new Date("2026-03-10T12:45:00Z"));
		const res = await write(t, me);
		expect(res.status).toBe(402);
		expect(((await res.json()) as { code: string }).code).toBe("budget_used");
		expect(fake.judged).toHaveLength(0);
	});

	it("allows five notes a day and answers 429 on the sixth", async () => {
		const { t, me, fake } = await ready();
		const statuses: number[] = [];
		for (let i = 0; i < 6; i++) statuses.push((await write(t, me)).status);
		expect(statuses).toEqual([200, 200, 200, 200, 200, 429]);
		expect(fake.judged).toHaveLength(5);
		const sixth = await write(t, me);
		expect(await message(sixth)).toBe("You have rewritten your note several times today. Try again tomorrow.");
		t.setNow(new Date("2026-03-11T12:01:00Z"));
		expect((await write(t, me)).status).toBe(200);
	}, 60_000);

	it("writing again replaces the note and leaves the switch as it was", async () => {
		const { t, me } = await ready();
		await write(t, me);
		await patch(t, me, { showNote: true });
		const again = await t.json<ProfilePage>(await write(t, me));
		expect(again.settings.showNote).toBe(true);
		expect(await t.db.select().from(aiUsage).then((r) => r.length)).toBe(2);
	});
});

describe("showing the note", () => {
	it("stays off when there is no note, quietly", async () => {
		const { t, me } = await ready();
		const res = await patch(t, me, { showNote: true });
		expect(res.status).toBe(200);
		expect((await t.json<ProfilePage>(res)).settings.showNote).toBe(false);
		const [row] = await t.db.select().from(publicProfiles).where(eq(publicProfiles.userId, me.userId));
		expect(row!.showNote).toBe(false);
	});

	it("goes on once a note exists, and the public file carries it only while it is on", async () => {
		const { t, me } = await ready();
		await write(t, me);
		await patch(t, me, { isPublic: true });
		const publicFile = async () => t.json<PublicProfile>(await t.request("/api/v1/public/profiles/maya"));
		expect(await publicFile()).not.toHaveProperty("note");

		const on = await t.json<ProfilePage>(await patch(t, me, { showNote: true }));
		expect(on.settings.showNote).toBe(true);
		expect(on.show.note).toEqual({ paragraphs: NOTE.split("\n\n"), sessions: 3, on: "2026-03-10" });
		const file = await publicFile();
		expect(file.note).toEqual(on.show.note);
		expect(JSON.stringify(file)).not.toMatch(/note_|noteAt|trk-/);

		const off = await t.json<ProfilePage>(await patch(t, me, { showNote: false }));
		expect(off.show).not.toHaveProperty("note");
		expect(off.note).not.toBeNull();
		expect(await publicFile()).not.toHaveProperty("note");
	});

	it("cleans stored text again on the way out", async () => {
		const { t, me } = await ready();
		await write(t, me);
		await patch(t, me, { isPublic: true, showNote: true });
		await t.db.update(publicProfiles).set({ note: "<img src=x onerror=alert(1)>**Maya** can explain the span — and a basis, in some detail." }).where(eq(publicProfiles.userId, me.userId));
		const file = await t.json<PublicProfile>(await t.request("/api/v1/public/profiles/maya"));
		expect(file.note!.paragraphs).toEqual(["Maya can explain the span, and a basis, in some detail."]);
	});

	it("stops being shown when a track is hidden or shown again, until switched on", async () => {
		const { t, me } = await ready();
		await write(t, me);
		expect((await t.json<ProfilePage>(await patch(t, me, { showNote: true }))).settings.showNote).toBe(true);

		const shown = await t.json<ProfilePage>(await patch(t, me, { hiddenTrackIds: [] }));
		expect(shown.settings.showNote).toBe(false);
		expect(shown.show).not.toHaveProperty("note");
		expect(shown.note).not.toBeNull();

		await patch(t, me, { showNote: true });
		const hidden = await t.json<ProfilePage>(await patch(t, me, { hiddenTrackIds: ["trk-la"] }));
		expect(hidden.settings.showNote).toBe(false);

		// An unrelated change leaves the switch alone.
		await patch(t, me, { showNote: true });
		expect((await t.json<ProfilePage>(await patch(t, me, { bio: "Hello" }))).settings.showNote).toBe(true);
		expect((await t.json<ProfilePage>(await patch(t, me, { hiddenTrackIds: ["trk-la"] }))).settings.showNote).toBe(true);
	});
});

describe("removing the note", () => {
	it("clears the text and the switch", async () => {
		const { t, me } = await ready();
		await write(t, me);
		await patch(t, me, { isPublic: true, showNote: true });
		const res = await remove(t, me);
		expect(res.status).toBe(200);
		const page = await t.json<ProfilePage>(res);
		expect(page.note).toBeNull();
		expect(page.settings.showNote).toBe(false);
		expect(page.show).not.toHaveProperty("note");
		const [row] = await t.db.select().from(publicProfiles).where(eq(publicProfiles.userId, me.userId));
		expect(row).toMatchObject({ note: "", noteAt: null, noteSessions: 0, showNote: false });
		expect((await remove(t, me)).status).toBe(200);
	});
});
