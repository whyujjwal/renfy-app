import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import type { TodayView } from "@renfy/core/today";
import { chatMessages, tracks } from "@renfy/db";
import { makeTestApp, type TestApp } from "./helpers.ts";
import { startChat } from "./tutor-helpers.ts";

/**
 * A curated track built on papers or long chapters has sections far longer than a day's study.
 * Today plans one sitting of such a section, and the tutor is told to teach it over several days.
 */
async function addPaperTrack(t: TestApp, userId: string) {
	const definition = {
		id: "template",
		code: "DLP",
		title: "Deep learning, paper by paper",
		origin: "library",
		materials: [{ id: "m1", title: "Papers on the transformer", url: "https://example.org/", kind: "paper", free: true, why: "The founding papers." }],
		sections: [
			{ id: "1.1", chapter: 1, chapterTitle: "The transformer", title: "Attention Is All You Need", isIntro: false, words: 0, minutes: 116, where: "Paper, 29 pages", url: "https://example.org/attention", materialId: "m1" },
			{ id: "1.2", chapter: 1, chapterTitle: "The transformer", title: "A short note", isIntro: false, words: 0, minutes: 20, url: "https://example.org/note", materialId: "m1" },
		],
	};
	await t.db.insert(tracks).values({ id: "dlp-test", userId, code: "DLP", title: definition.title, origin: "library", libraryId: "dlpapers", definition });
	return "dlp-test";
}

const openingOf = async (t: TestApp, chatId: string) => {
	const [row] = await t.db.select().from(chatMessages).where(eq(chatMessages.chatId, chatId)).orderBy(chatMessages.seq).limit(1);
	return JSON.stringify(row!.content);
};

describe("a section longer than a day's study", () => {
	it("is planned one sitting at a time on Today", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		await addPaperTrack(t, me.userId);
		const today = await t.json<TodayView>(await t.request("/api/v1/today", { headers: me.headers }));
		// A 30-minute workout studies about 29 minutes of a 116-minute paper a day, over 4 days.
		expect(today.workout.main).toMatchObject({ minutes: 29, sittings: 4, sectionMinutes: 116 });
		expect(today.workout.minutes).toBeLessThan(60);
	});

	it("tells the tutor how long it is and to teach it over several sittings", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const trackId = await addPaperTrack(t, me.userId);
		const { res, chatId } = await startChat(t, me, { purpose: "lesson", trackId, sectionKey: "1.1" });
		expect(res.status).toBe(200);
		const opening = await openingOf(t, chatId);
		expect(opening).toContain("about 116 minutes of material");
		expect(opening).toContain("about 29 minutes at a time");
	});

	it("says nothing extra for a section that fits a day", async () => {
		const t = await makeTestApp();
		const me = await t.signUp();
		const trackId = await addPaperTrack(t, me.userId);
		const { chatId } = await startChat(t, me, { purpose: "lesson", trackId, sectionKey: "1.2" });
		expect(await openingOf(t, chatId)).not.toContain("at a time");
	});
});
