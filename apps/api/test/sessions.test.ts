import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import type { ChatSummary } from "@renfy/core/contract";
import { chatMessages, chats, tracks } from "@renfy/db";
import { makeTestApp } from "./helpers.ts";
import { getChat, startChat } from "./tutor-helpers.ts";

/** A learner and a few sessions of their own: one to teach, one to practise, one from a lesson. */
async function sessions() {
	const t = await makeTestApp();
	const me = await t.signUp();
	const teach = await startChat(t, me, { purpose: "free", topic: "How a transistor works" });
	const practice = await startChat(t, me, { purpose: "free", kind: "practice", topic: "Bayes rule" });
	return { t, me, teach: teach.chatId, practice: practice.chatId };
}

const list = async (t: Awaited<ReturnType<typeof makeTestApp>>, me: { headers: Record<string, string> }, query = "") =>
	t.json<ChatSummary[]>(await t.request(`/api/v1/chats${query}`, { headers: me.headers }));

describe("starting a free session to practise", () => {
	it("runs the practitioner, and opens by asking for problems on the topic", async () => {
		const { t, me, practice } = await sessions();
		expect((await getChat(t, me, practice)).agent).toBe("practitioner");
		const [opening] = await t.db.select().from(chatMessages).where(eq(chatMessages.chatId, practice));
		const text = JSON.stringify(opening!.content);
		expect(text).toContain("Bayes rule");
		expect(text).toMatch(/problems/i);
		// The practitioner poses one problem at a time and waits: the opening must say so, as a workout's does.
		expect(text).toMatch(/one at a time/i);
		expect(text).not.toMatch(/Teach me about/i);
	});

	it("titles it as practice, so it is not mistaken for a lesson in the list", async () => {
		const { t, me, practice } = await sessions();
		expect((await getChat(t, me, practice)).title).toBe("Practice: Bayes rule");
	});

	it("still teaches when no kind is given, or when teach is asked for", async () => {
		const { t, me, teach } = await sessions();
		expect((await getChat(t, me, teach)).agent).toBe("prober");
		const asked = await startChat(t, me, { purpose: "free", kind: "teach", topic: "Entropy" });
		expect((await getChat(t, me, asked.chatId)).agent).toBe("prober");
		expect((await getChat(t, me, asked.chatId)).title).toBe("Entropy");
	});

	it("asks what to practise, and refuses a kind it does not know", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		expect((await startChat(t, me, { purpose: "free", kind: "practice" })).res.status).toBe(400);
		expect((await startChat(t, me, { purpose: "free", kind: "practice", topic: "   " })).res.status).toBe(400);
		expect((await startChat(t, me, { purpose: "free", kind: "debate", topic: "Tabs or spaces" })).res.status).toBe(400);
	});

	it("is refused with the calm notice once the budget is used, like any new session", async () => {
		const t = await makeTestApp({ env: { PLAN_BUDGETS: { trial: 0, steady: 10, daily: 20 } } });
		const me = await t.signUp();
		const res = await startChat(t, me, { purpose: "free", kind: "practice", topic: "Bayes rule" });
		expect(res.res.status).toBe(402);
	});
});

describe("the list of sessions", () => {
	it("says which agent each session runs, so the list can tell teaching from practice", async () => {
		const { t, me, teach, practice } = await sessions();
		const rows = await list(t, me);
		expect(rows.find((r) => r.id === teach)).toMatchObject({ agent: "prober", purpose: "free", title: "How a transistor works" });
		expect(rows.find((r) => r.id === practice)).toMatchObject({ agent: "practitioner", purpose: "free", title: "Practice: Bayes rule" });
	});

	it("can be narrowed to free sessions, leaving lessons and reviews out", async () => {
		const { t, me, teach, practice } = await sessions();
		await t.db.insert(chats).values({ id: "lesson-1", userId: me.userId, purpose: "lesson", agent: "teacher", title: "Lesson one" });
		const free = await list(t, me, "?purpose=free");
		expect(free.map((r) => r.id).sort()).toEqual([teach, practice].sort());
		expect((await list(t, me)).map((r) => r.id)).toContain("lesson-1");
		expect((await t.request("/api/v1/chats?purpose=nonsense", { headers: me.headers })).status).toBe(400);
	});

	it("finds sessions by a word in the title, whatever its case", async () => {
		const { t, me, practice } = await sessions();
		expect((await list(t, me, "?q=BAYES")).map((r) => r.id)).toEqual([practice]);
		expect(await list(t, me, "?q=zebra")).toEqual([]);
		// A search word is text, never a pattern: a percent sign matches only a percent sign.
		expect(await list(t, me, "?q=%25")).toEqual([]);
	});

	it("never shows another learner's sessions, found or not", async () => {
		const { t } = await sessions();
		const other = await t.signUp();
		expect(await list(t, other)).toEqual([]);
		expect(await list(t, other, "?q=bayes")).toEqual([]);
	});

	describe("narrowed to a track", () => {
		async function withTracks() {
			const base = await sessions();
			const { t, me } = base;
			const other = await t.signUp();
			const make = (id: string, userId: string, code: string) => t.db.insert(tracks).values({ id, userId, code, title: id, origin: "designed", definition: { sections: [] } });
			await make("tr-mine", me.userId, "MINE");
			await make("tr-other", me.userId, "OTH");
			await make("tr-theirs", other.userId, "THEIRS");
			const row = (id: string, userId: string, trackId: string | null, title: string) =>
				t.db.insert(chats).values({ id, userId, trackId, purpose: trackId ? "lesson" : "free", agent: "teacher", title });
			await row("c-mine-1", me.userId, "tr-mine", "Bayes in the track");
			await row("c-mine-2", me.userId, "tr-mine", "Entropy in the track");
			await row("c-other", me.userId, "tr-other", "Elsewhere");
			await row("c-theirs", other.userId, "tr-theirs", "Not yours");
			return { ...base, other };
		}

		it("lists only that track's sessions", async () => {
			const { t, me } = await withTracks();
			expect((await list(t, me, "?track=tr-mine")).map((r) => r.id).sort()).toEqual(["c-mine-1", "c-mine-2"]);
		});

		it("lists only sessions with no track for free", async () => {
			const { t, me, teach, practice } = await withTracks();
			expect((await list(t, me, "?track=free")).map((r) => r.id).sort()).toEqual([teach, practice].sort());
		});

		it("combines with a search word", async () => {
			const { t, me } = await withTracks();
			expect((await list(t, me, "?track=tr-mine&q=entropy")).map((r) => r.id)).toEqual(["c-mine-2"]);
			expect(await list(t, me, "?track=tr-other&q=entropy")).toEqual([]);
		});

		it("never lists another learner's sessions, even when asked by their track", async () => {
			const { t, me, other } = await withTracks();
			expect(await list(t, me, "?track=tr-theirs")).toEqual([]);
			expect((await list(t, other, "?track=tr-theirs")).map((r) => r.id)).toEqual(["c-theirs"]);
			expect(await list(t, other, "?track=free")).toEqual([]);
		});

		it("returns an empty list for a track that does not exist, and refuses an over-long one", async () => {
			const { t, me } = await withTracks();
			expect(await list(t, me, "?track=nope")).toEqual([]);
			expect((await t.request(`/api/v1/chats?track=${"x".repeat(81)}`, { headers: me.headers })).status).toBe(400);
		});

		it("is unchanged without it", async () => {
			const { t, me } = await withTracks();
			expect(await list(t, me)).toHaveLength(5);
		});
	});
});

describe("renaming a session", () => {
	it("saves the new title, trimmed, and changes nothing else", async () => {
		const { t, me, teach } = await sessions();
		const before = await getChat(t, me, teach);
		const res = await t.request(`/api/v1/chats/${teach}`, { method: "PATCH", headers: me.headers, json: { title: "  Transistors, properly  " } });
		expect(res.status).toBe(200);
		expect(await res.json()).toMatchObject({ id: teach, title: "Transistors, properly", purpose: "free", agent: "prober" });
		const after = await getChat(t, me, teach);
		expect(after).toMatchObject({ title: "Transistors, properly", agent: before.agent, purpose: before.purpose, running: before.running });
	});

	it("refuses an empty title or one over eighty characters", async () => {
		const { t, me, teach } = await sessions();
		for (const title of ["", "   ", "x".repeat(81)]) {
			const res = await t.request(`/api/v1/chats/${teach}`, { method: "PATCH", headers: me.headers, json: { title } });
			expect(res.status, JSON.stringify(title)).toBe(400);
		}
		expect((await getChat(t, me, teach)).title).toBe("How a transistor works");
	});

	it("is the owner's alone: another learner gets 404, signed out gets 401", async () => {
		const { t, me, teach } = await sessions();
		const other = await t.signUp();
		const stranger = await t.request(`/api/v1/chats/${teach}`, { method: "PATCH", headers: other.headers, json: { title: "Mine now" } });
		expect(stranger.status).toBe(404);
		expect((await t.request(`/api/v1/chats/${teach}`, { method: "PATCH", json: { title: "Mine now" } })).status).toBe(401);
		expect((await getChat(t, me, teach)).title).toBe("How a transistor works");
	});

	it("lets a lesson be renamed too", async () => {
		const { t, me } = await sessions();
		await t.db.insert(chats).values({ id: "lesson-2", userId: me.userId, purpose: "lesson", agent: "teacher", title: "TT 1.1: First" });
		const res = await t.request("/api/v1/chats/lesson-2", { method: "PATCH", headers: me.headers, json: { title: "The first one" } });
		expect(res.status).toBe(200);
		expect((await list(t, me)).find((r) => r.id === "lesson-2")?.title).toBe("The first one");
	});
});
