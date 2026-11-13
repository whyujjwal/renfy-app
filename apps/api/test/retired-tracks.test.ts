/**
 * A learner who added one of the beginner tracks that were retired from the catalogue keeps their own copy:
 * it is a row of their own with its own definition, so it still opens, teaches and counts progress.
 */
import { and, eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { libraryTrack } from "@renfy/content";
import type { CourseSummary, CourseView } from "@renfy/core/course";
import { sectionProgress, tracks } from "@renfy/db";
import { makeTestApp } from "./helpers.ts";
import { startChat, turn } from "./tutor-helpers.ts";

const V1 = "/api/v1";
const RETIRED_ID = "python";

const definition = {
	id: "python-3k9x",
	code: "PY",
	title: "Python with the official tutorial",
	url: "https://docs.python.org/3/tutorial/",
	summary: "A small copy of a track that is no longer in the catalogue.",
	origin: "library",
	materials: [{ id: "tutorial", title: "The Python Tutorial", url: "https://docs.python.org/3/tutorial/", kind: "docs", free: true, why: "The official guide." }],
	sections: [
		{ id: "1.1", chapter: 1, chapterTitle: "Start", title: "Whetting your appetite", isIntro: false, url: "https://docs.python.org/3/tutorial/appetite.html", words: 800, materialId: "tutorial" },
		{ id: "1.2", chapter: 1, chapterTitle: "Start", title: "Using the interpreter", isIntro: false, url: "https://docs.python.org/3/tutorial/interpreter.html", words: 1200, materialId: "tutorial" },
	],
};

async function setup() {
	const t = await makeTestApp();
	const me = await t.signUp();
	await t.db.insert(tracks).values({ id: definition.id, userId: me.userId, code: "PY", title: definition.title, origin: "library", libraryId: RETIRED_ID, definition });
	return { t, me };
}

describe("a learner's copy of a retired track", () => {
	it("is no longer in the library, so it cannot be added again", async () => {
		expect(libraryTrack(RETIRED_ID)).toBeUndefined();
		const { t, me } = await setup();
		const res = await t.request(`${V1}/tracks`, { method: "POST", headers: me.headers, json: { libraryId: RETIRED_ID } });
		expect(res.status).toBe(404);
		const library = await t.json<Array<{ id: string }>>(await t.request(`${V1}/library`, { headers: me.headers }));
		expect(library.map((l) => l.id)).not.toContain(RETIRED_ID);
	});

	it("is listed and opens with its own sections and links", async () => {
		const { t, me } = await setup();
		const list = await t.json<{ active: CourseSummary[] }>(await t.request(`${V1}/tracks`, { headers: me.headers }));
		expect(list.active.map((s) => s.id)).toEqual([definition.id]);
		expect(list.active[0]).toMatchObject({ title: definition.title, total: 2, done: 0 });
		const view = await t.json<CourseView>(await t.request(`${V1}/tracks/${definition.id}`, { headers: me.headers }));
		expect(view.chapters.flatMap((c) => c.sections).map((s) => s.url)).toEqual(definition.sections.map((s) => s.url));
	});

	it("keeps counting progress", async () => {
		const { t, me } = await setup();
		const res = await t.request(`${V1}/tracks/${definition.id}/sections/1.1`, { method: "PUT", headers: me.headers, json: { done: true } });
		expect(res.status).toBeLessThan(300);
		const rows = await t.db.select().from(sectionProgress).where(and(eq(sectionProgress.userId, me.userId), eq(sectionProgress.trackId, definition.id)));
		expect(rows.map((r) => [r.sectionKey, r.done])).toEqual([["1.1", true]]);
		const list = await t.json<{ active: CourseSummary[] }>(await t.request(`${V1}/tracks`, { headers: me.headers }));
		expect(list.active[0]).toMatchObject({ done: 1, total: 2 });
	});

	it("still teaches: a lesson starts and the tutor answers", async () => {
		const { t, me } = await setup();
		const { res, chatId } = await startChat(t, me, { purpose: "lesson", trackId: definition.id, sectionKey: "1.1" });
		expect(res.status).toBeLessThan(300);
		const { events } = await turn(t, me, chatId, { type: "start" });
		expect(events.at(-1)).toMatchObject({ type: "done" });
	});
});
