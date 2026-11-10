/**
 * The Notebook (Renfy mind gym): every takeaway from finished sections and
 * the learning log in one list, its order, its track counts, the search and
 * the month groups. Pure: no files, no clock.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { applyCourseUpdate, buildCourseView, EMPTY_COURSE_PROGRESS, parseCourseDefinition, type CourseProgress, type CourseView } from "../src/core/course.ts";
import type { LogEntry } from "../src/core/learning-log.ts";
import { buildNotebook, filterNotebook, notebookDay, notebookMonths, type NotebookItem } from "../src/core/notebook.ts";

// Local times, so the tests hold in any timezone.
const when = (m: number, d: number, h = 10) => new Date(2026, m - 1, d, h, 0);
const TODAY = "2026-11-09";

const la = parseCourseDefinition({
	id: "c-la000001",
	code: "LA",
	title: "Linear Algebra",
	origin: "designed",
	materials: [],
	sections: [
		{ id: "1", chapter: 1, chapterTitle: "Vectors", title: "Vectors", isIntro: true, words: 0, minutes: 10 },
		...[1, 2, 3].map((n) => ({ id: `1.${n}`, chapter: 1, chapterTitle: "Vectors", title: `Topic ${n}`, isIntro: false, words: 0, minutes: 30 })),
	],
});
const dsa = parseCourseDefinition({
	id: "c-dsa00001",
	code: "DSA",
	title: "DSA sheet",
	origin: "imported",
	materials: [],
	sections: [
		{ id: "1.1", chapter: 1, chapterTitle: "Arrays", title: "Two Sum", isIntro: false, url: "https://leetcode.com/problems/two-sum/", words: 0, minutes: 20, kind: "problem", difficulty: "easy" },
		{ id: "1.2", chapter: 1, chapterTitle: "Arrays", title: "Best Time to Buy and Sell Stock", isIntro: false, url: "https://leetcode.com/problems/best-time-to-buy-and-sell-stock/", words: 0, minutes: 20, kind: "problem", difficulty: "easy" },
	],
});

function finish(progress: CourseProgress, sectionId: string, takeaway: string, at: Date): CourseProgress {
	return applyCourseUpdate(progress, { sectionId, done: true, ...(takeaway ? { takeaway } : {}) }, at);
}

function laView(): CourseView {
	let p = finish(EMPTY_COURSE_PROGRESS, "1.1", "Vectors add tip to tail.", when(11, 4));
	p = finish(p, "1.2", "A basis is a choice of rulers.", when(10, 20));
	p = finish(p, "1.3", "", when(11, 5)); // finished, nothing written
	return buildCourseView(la, p, [], TODAY);
}

function dsaView(): CourseView {
	return buildCourseView(dsa, finish(EMPTY_COURSE_PROGRESS, "1.1", "Store what you have seen in a map.", when(11, 8)), [], TODAY);
}

const log = (over: Partial<LogEntry> & Pick<LogEntry, "id">): LogEntry => ({ at: when(11, 9, 9).toISOString(), day: "2026-11-09", kind: "watch", what: "A lecture on eigenvalues", ...over });

const logged: LogEntry[] = [
	log({ id: "l1", takeaway: "Eigenvectors keep their direction.", trackId: "c-la000001" }),
	log({ id: "l2", at: when(11, 1).toISOString(), day: "2026-11-01", kind: "build", what: "Built a tiny autograd", takeaway: "Every op only needs its local derivative." }),
	log({ id: "l3", what: "No note here" }),
];

describe("buildNotebook", () => {
	it("collects takeaways from finished sections and the log, newest first", () => {
		const { items } = buildNotebook({ courses: [laView(), dsaView()], log: logged });
		assert.deepEqual(
			items.map((i) => i.text),
			[
				"Eigenvectors keep their direction.", // 9 Nov, log
				"Store what you have seen in a map.", // 8 Nov
				"Vectors add tip to tail.", // 4 Nov
				"Every op only needs its local derivative.", // 1 Nov, log
				"A basis is a choice of rulers.", // 20 Oct
			],
		);
	});

	it("describes a section's takeaway: stable id, track, label, picture and link", () => {
		const { items } = buildNotebook({ courses: [laView(), dsaView()], log: [] });
		const section = items.find((i) => i.id === "c-la000001:1.1");
		assert.deepEqual(section, {
			id: "c-la000001:1.1",
			text: "Vectors add tip to tail.",
			at: when(11, 4).toISOString(),
			trackId: "c-la000001",
			trackTitle: "Linear Algebra",
			unit: "section",
			source: "Section 1.1: Topic 1",
			kind: "section",
			href: "/tracks/c-la000001",
		});
		const problem = items.find((i) => i.id === "c-dsa00001:1.1");
		assert.equal(problem?.source, "Problem 1.1: Two Sum");
		assert.equal(problem?.unit, "problem");
	});

	it("uses the app's own label for a chapter opener", () => {
		const view = buildCourseView(la, finish(EMPTY_COURSE_PROGRESS, "1", "Start with arrows.", when(11, 2)), [], TODAY);
		assert.equal(buildNotebook({ courses: [view], log: [] }).items[0]?.source, "Chapter 1: Vectors");
	});

	it("describes a log entry: its own words as the source, no link", () => {
		const { items } = buildNotebook({ courses: [laView()], log: logged });
		assert.deepEqual(
			items.find((i) => i.id === "log:l2"),
			{
				id: "log:l2",
				text: "Every op only needs its local derivative.",
				at: when(11, 1).toISOString(),
				trackId: null,
				trackTitle: null,
				unit: null,
				source: "Built a tiny autograd",
				kind: "log",
				href: null,
			},
		);
	});

	it("gives a log entry attached to a track that track's title and picture", () => {
		const { items } = buildNotebook({ courses: [laView()], log: logged });
		const entry = items.find((i) => i.id === "log:l1");
		assert.equal(entry?.trackId, "c-la000001");
		assert.equal(entry?.trackTitle, "Linear Algebra");
		assert.equal(entry?.unit, "section");
		assert.equal(entry?.href, null);
	});

	it("treats a log entry whose track is gone as having no track", () => {
		const { items, tracks } = buildNotebook({ courses: [], log: [log({ id: "l9", takeaway: "Still worth keeping.", trackId: "c-gone00001" })] });
		assert.equal(items[0]?.trackId, null);
		assert.equal(items[0]?.trackTitle, null);
		assert.deepEqual(tracks, []);
	});

	it("leaves out empty and whitespace-only takeaways", () => {
		const view = laView();
		view.chapters[0]!.sections[3]!.takeaway = "   ";
		const { items } = buildNotebook({ courses: [view], log: [log({ id: "l4", takeaway: " \n " }), log({ id: "l5" })] });
		assert.deepEqual(items.map((i) => i.id), ["c-la000001:1.1", "c-la000001:1.2"]);
	});

	it("trims the takeaway it keeps", () => {
		const { items } = buildNotebook({ courses: [], log: [log({ id: "l6", takeaway: "  Write the shapes down.  " })] });
		assert.equal(items[0]?.text, "Write the shapes down.");
	});

	it("puts undated takeaways last, in the order they were given", () => {
		// Ticks with no date (an imported list): the takeaway has no time either.
		const undated: CourseProgress = { version: 1, sections: { "1.2": { done: true, takeaway: "Second, undated." }, "1.1": { done: true, takeaway: "First, undated." } } };
		const { items } = buildNotebook({ courses: [buildCourseView(la, undated, [], TODAY), dsaView()], log: logged });
		assert.deepEqual(items.map((i) => i.at === null), [false, false, false, true, true]);
		assert.deepEqual(items.slice(-2).map((i) => i.text), ["First, undated.", "Second, undated."]);
	});

	it("falls back to the day a section was finished when the takeaway has no time of its own", () => {
		const doneAt = when(11, 3).toISOString();
		const progress: CourseProgress = { version: 1, sections: { "1.1": { done: true, doneAt, takeaway: "Kept from an older file." } } };
		assert.equal(buildNotebook({ courses: [buildCourseView(la, progress, [], TODAY)], log: [] }).items[0]?.at, doneAt);
	});

	it("keeps items written at the same moment in the order they were given", () => {
		const at = when(11, 6).toISOString();
		const { items } = buildNotebook({ courses: [], log: [log({ id: "a", at, takeaway: "One." }), log({ id: "b", at, takeaway: "Two." }), log({ id: "c", at, takeaway: "Three." })] });
		assert.deepEqual(items.map((i) => i.text), ["One.", "Two.", "Three."]);
	});

	it("lists only tracks that have a takeaway, most takeaways first", () => {
		const empty = buildCourseView(parseCourseDefinition({ ...dsa, id: "c-empty0001", code: "EMP", title: "Nothing written" }), EMPTY_COURSE_PROGRESS, [], TODAY);
		const { tracks } = buildNotebook({ courses: [dsaView(), empty, laView()], log: logged });
		assert.deepEqual(tracks, [
			{ id: "c-la000001", title: "Linear Algebra", count: 3 }, // two sections and one log entry
			{ id: "c-dsa00001", title: "DSA sheet", count: 1 },
		]);
	});

	it("keeps tracks with the same count in the order they were given", () => {
		const twin = buildCourseView(parseCourseDefinition({ ...dsa, id: "c-twin00001", code: "TW", title: "Twin sheet" }), finish(EMPTY_COURSE_PROGRESS, "1.2", "Track the lowest price so far.", when(11, 7)), [], TODAY);
		const { tracks } = buildNotebook({ courses: [twin, dsaView()], log: [] });
		assert.deepEqual(tracks.map((t) => t.id), ["c-twin00001", "c-dsa00001"]);
	});

	it("is empty when nothing was written", () => {
		assert.deepEqual(buildNotebook({ courses: [], log: [] }), { items: [], tracks: [] });
	});
});

describe("filterNotebook", () => {
	const { items } = buildNotebook({ courses: [laView(), dsaView()], log: logged });
	const ids = (list: NotebookItem[]) => list.map((i) => i.id);

	it("returns everything for an empty or blank query", () => {
		assert.deepEqual(filterNotebook(items, {}), items);
		assert.deepEqual(filterNotebook(items, { query: "" }), items);
		assert.deepEqual(filterNotebook(items, { query: "   ", trackId: null }), items);
	});

	it("matches the takeaway text, whatever the case", () => {
		assert.deepEqual(ids(filterNotebook(items, { query: "TIP TO TAIL" })), ["c-la000001:1.1"]);
	});

	it("matches the source", () => {
		assert.deepEqual(ids(filterNotebook(items, { query: "two sum" })), ["c-dsa00001:1.1"]);
		assert.deepEqual(ids(filterNotebook(items, { query: "autograd" })), ["log:l2"]);
	});

	it("matches the track title", () => {
		assert.deepEqual(ids(filterNotebook(items, { query: "linear alg" })), ["log:l1", "c-la000001:1.1", "c-la000001:1.2"]);
	});

	it("needs every word, in any order and in any of the three places", () => {
		assert.deepEqual(ids(filterNotebook(items, { query: "algebra rulers" })), ["c-la000001:1.2"]);
		assert.deepEqual(ids(filterNotebook(items, { query: "algebra map" })), []);
	});

	it("narrows by track, alone or with a query", () => {
		assert.deepEqual(ids(filterNotebook(items, { trackId: "c-dsa00001" })), ["c-dsa00001:1.1"]);
		assert.deepEqual(ids(filterNotebook(items, { trackId: "c-la000001" })), ["log:l1", "c-la000001:1.1", "c-la000001:1.2"]);
		assert.deepEqual(ids(filterNotebook(items, { trackId: "c-la000001", query: "direction" })), ["log:l1"]);
		assert.deepEqual(ids(filterNotebook(items, { trackId: "c-dsa00001", query: "direction" })), []);
	});

	it("keeps the order it was given", () => {
		const hits = filterNotebook(items, { query: "e" });
		assert.ok(hits.length > 1);
		assert.deepEqual(hits, items.filter((i) => hits.includes(i)));
	});
});

describe("notebookMonths", () => {
	it("groups by the month a takeaway was written, newest month first, undated under Earlier", () => {
		const undated: CourseProgress = { version: 1, sections: { "1.2": { done: true, takeaway: "Undated." } } };
		const { items } = buildNotebook({ courses: [laView(), buildCourseView(dsa, undated, [], TODAY)], log: logged });
		const months = notebookMonths(items);
		assert.deepEqual(months.map((m) => [m.key, m.label, m.items.length]), [
			["2026-11", "November 2026", 3],
			["2026-10", "October 2026", 1],
			["earlier", "Earlier", 1],
		]);
		assert.deepEqual(months.flatMap((m) => m.items), items);
	});

	it("keeps the same month of different years apart", () => {
		const at = (y: number) => new Date(y, 10, 3, 10, 0).toISOString();
		const { items } = buildNotebook({ courses: [], log: [log({ id: "a", at: at(2026), takeaway: "This year." }), log({ id: "b", at: at(2025), takeaway: "Last year." })] });
		assert.deepEqual(notebookMonths(items).map((m) => m.label), ["November 2026", "November 2025"]);
	});

	it("has no groups for no items", () => {
		assert.deepEqual(notebookMonths([]), []);
	});
});

describe("notebookDay", () => {
	it("says the day a takeaway was written, or nothing when it has no date", () => {
		assert.equal(notebookDay(when(11, 4).toISOString()), "Wed 4 Nov");
		assert.equal(notebookDay(null), "");
	});
});
