/**
 * The Notebook page (Renfy mind gym): the list in order, the month groups,
 * the track chips with their counts, the empty notebook and a search that
 * finds nothing. Server-rendered to HTML (classic-JSX shim as
 * render-cards.test.tsx).
 */
import React from "react";
(globalThis as Record<string, unknown>).React = React;

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { NotebookBody } from "../components/notebook-view.tsx";
import { applyCourseUpdate, buildCourseView, EMPTY_COURSE_PROGRESS, parseCourseDefinition, type CourseProgress } from "../src/core/course.ts";
import type { LogEntry } from "../src/core/learning-log.ts";
import { buildNotebook, type NotebookView } from "../src/core/notebook.ts";

// Local times, so the tests hold in any timezone.
const when = (m: number, d: number, h = 10) => new Date(2026, m - 1, d, h, 0);
const TODAY = "2026-11-09";

const la = parseCourseDefinition({
	id: "c-la000001",
	code: "LA",
	title: "Linear Algebra",
	origin: "designed",
	materials: [],
	sections: [1, 2, 3].map((n) => ({ id: `1.${n}`, chapter: 1, chapterTitle: "Vectors", title: `Topic ${n}`, isIntro: false, words: 0, minutes: 30 })),
});
const dsa = parseCourseDefinition({
	id: "c-dsa00001",
	code: "DSA",
	title: "DSA sheet",
	origin: "imported",
	materials: [],
	sections: [{ id: "1.1", chapter: 1, chapterTitle: "Arrays", title: "Two Sum", isIntro: false, url: "https://leetcode.com/problems/two-sum/", words: 0, minutes: 20, kind: "problem", difficulty: "easy" }],
});

function sample(): NotebookView {
	let p: CourseProgress = applyCourseUpdate(EMPTY_COURSE_PROGRESS, { sectionId: "1.1", done: true, takeaway: "Vectors add tip to tail." }, when(11, 4));
	p = applyCourseUpdate(p, { sectionId: "1.2", done: true, takeaway: "A basis is a choice of rulers." }, when(10, 20));
	// A tick with no date (an imported list) has a takeaway with no date.
	p = { version: 1, sections: { ...p.sections, "1.3": { done: true, takeaway: "Undated but kept." } } };
	const solved = applyCourseUpdate(EMPTY_COURSE_PROGRESS, { sectionId: "1.1", done: true, takeaway: "Store what you have seen in a map." }, when(11, 8));
	const log: LogEntry[] = [
		{ id: "l1", at: when(11, 9, 9).toISOString(), day: "2026-11-09", kind: "watch", what: "A lecture on eigenvalues", takeaway: "Eigenvectors keep their direction.", trackId: "c-la000001" },
		{ id: "l2", at: when(11, 1).toISOString(), day: "2026-11-01", kind: "build", what: "Built a tiny autograd", takeaway: "Every op only needs its local derivative." },
		{ id: "l3", at: when(11, 2).toISOString(), day: "2026-11-02", kind: "read", what: "No note here" },
	];
	return buildNotebook({ courses: [buildCourseView(la, p, [], TODAY), buildCourseView(dsa, solved, [], TODAY)], log });
}

function render(opts: { view?: NotebookView; query?: string; trackId?: string | null } = {}) {
	return renderToStaticMarkup(<NotebookBody view={opts.view ?? sample()} query={opts.query ?? ""} trackId={opts.trackId ?? null} onQuery={() => {}} onTrack={() => {}} />);
}

/** Where each of these first appears in the page, to check their order. */
function positions(html: string, texts: string[]): number[] {
	return texts.map((t) => {
		const at = html.indexOf(t);
		assert.notEqual(at, -1, `missing: ${t}`);
		return at;
	});
}

const ascending = (list: number[]) => list.every((n, i) => i === 0 || n > list[i - 1]!);

describe("notebook page", () => {
	it("has the stage: the title, the sentence and the notebook, with no button", () => {
		const html = render();
		assert.match(html, /<h1[^>]*>Notebook<\/h1>/);
		assert.match(html, /Every takeaway you wrote, newest first\./);
		assert.match(html, /data-equipment="notebook"/);
		assert.equal((html.match(/rf-float/g) ?? []).length, 1);
		assert.doesNotMatch(html, /Go to today’s workout/);
	});

	it("lists every takeaway, newest first, with the undated one last", () => {
		const html = render();
		assert.equal((html.match(/data-testid="notebook-item"/g) ?? []).length, 6);
		assert.ok(
			ascending(
				positions(html, [
					"Eigenvectors keep their direction.",
					"Store what you have seen in a map.",
					"Vectors add tip to tail.",
					"Every op only needs its local derivative.",
					"A basis is a choice of rulers.",
					"Undated but kept.",
				]),
			),
		);
		assert.doesNotMatch(html, /No note here/);
	});

	it("groups the list by month, with undated takeaways under Earlier", () => {
		const html = render();
		assert.ok(ascending(positions(html, [">November 2026</h2>", ">October 2026</h2>", ">Earlier</h2>"])));
		// November's last takeaway sits above October's heading, and so on down.
		assert.ok(ascending(positions(html, ["Every op only needs its local derivative.", ">October 2026</h2>", "A basis is a choice of rulers.", ">Earlier</h2>", "Undated but kept."])));
	});

	it("says where each takeaway came from and the day it was written", () => {
		const html = render();
		assert.match(html, /<a[^>]*href="\/tracks\/c-la000001"[^>]*>Section 1\.1: Topic 1<\/a>, Linear Algebra/);
		assert.match(html, />Wed 4 Nov</);
		assert.match(html, /<a[^>]*href="\/tracks\/c-dsa00001"[^>]*>Problem 1\.1: Two Sum<\/a>, DSA sheet/);
		assert.match(html, />Sun 8 Nov</);
		// A log entry is not a link, even when it belongs to a track.
		assert.match(html, /A lecture on eigenvalues, Linear Algebra/);
		assert.doesNotMatch(html, /<a[^>]*>A lecture on eigenvalues/);
		assert.doesNotMatch(html, /<a[^>]*>Built a tiny autograd/);
	});

	it("shows the track's picture, small, and a pencil for something logged on its own", () => {
		const html = render();
		const small = (kind: string) => (html.match(new RegExp(`width="24" height="24"[^>]*data-equipment="${kind}"`, "g")) ?? []).length;
		assert.equal(small("bookClosed"), 4); // three sections and the log entry on that track
		assert.equal(small("cube"), 1);
		assert.equal(small("pencil"), 1);
	});

	it("sets the takeaway as the main thing and keeps the rest quiet", () => {
		const html = render();
		assert.match(html, /<p class="[^"]*text-\[17px\][^"]*text-foreground[^"]*">Vectors add tip to tail\.<\/p>/);
		assert.match(html, /divide-y divide-border/);
	});

	it("has the search field", () => {
		const html = render({ query: "tail" });
		assert.match(html, /<input[^>]*type="search"[^>]*data-testid="notebook-search"/);
		assert.match(html, /placeholder="Search your takeaways"/);
		assert.match(html, /aria-label="Search your takeaways"/);
		assert.match(html, /<input[^>]*value="tail"/);
	});

	it("has a chip for all and one for each track, with counts, most takeaways first", () => {
		const html = render();
		assert.match(html, /data-testid="notebook-all" aria-pressed="true"[^>]*>All<span[^>]*>6<\/span>/);
		assert.match(html, /data-testid="notebook-track-c-la000001" aria-pressed="false"[^>]*><span[^>]*>Linear Algebra<\/span><span[^>]*>4<\/span>/);
		assert.match(html, /data-testid="notebook-track-c-dsa00001" aria-pressed="false"[^>]*><span[^>]*>DSA sheet<\/span><span[^>]*>1<\/span>/);
		assert.ok(ascending(positions(html, ['data-testid="notebook-all"', 'data-testid="notebook-track-c-la000001"', 'data-testid="notebook-track-c-dsa00001"'])));
		assert.match(html, /aria-label="Linear Algebra, 4 takeaways"/);
		assert.match(html, /aria-label="DSA sheet, 1 takeaway"/);
	});

	it("shows which track is chosen and narrows the list to it", () => {
		const html = render({ trackId: "c-dsa00001" });
		assert.match(html, /data-testid="notebook-all" aria-pressed="false"/);
		assert.match(html, /data-testid="notebook-track-c-dsa00001" aria-pressed="true"/);
		assert.match(html, /data-testid="notebook-track-c-la000001" aria-pressed="false"/);
		assert.equal((html.match(/data-testid="notebook-item"/g) ?? []).length, 1);
		assert.match(html, /Store what you have seen in a map\./);
		assert.doesNotMatch(html, /Vectors add tip to tail\./);
		// The counts on the chips stay the whole notebook's.
		assert.match(html, />All<span[^>]*>6<\/span>/);
	});

	it("falls back to all when the chosen track has no takeaways", () => {
		const html = render({ trackId: "c-gone00001" });
		assert.match(html, /data-testid="notebook-all" aria-pressed="true"/);
		assert.equal((html.match(/data-testid="notebook-item"/g) ?? []).length, 6);
	});

	it("narrows the list to a search, and drops the months left empty", () => {
		const html = render({ query: "RULERS" });
		assert.equal((html.match(/data-testid="notebook-item"/g) ?? []).length, 1);
		assert.match(html, /A basis is a choice of rulers\./);
		assert.match(html, />October 2026<\/h2>/);
		assert.doesNotMatch(html, />November 2026<\/h2>|>Earlier<\/h2>/);
		assert.match(html, /1 takeaway shown/);
	});

	it("says so when nothing matches, and offers to clear the search", () => {
		const html = render({ query: "quaternions" });
		assert.match(html, /data-testid="notebook-no-match"/);
		assert.match(html, /No takeaway matches that\./);
		assert.match(html, /<button[^>]*data-testid="notebook-clear"[^>]*>Clear search<\/button>/);
		assert.doesNotMatch(html, /data-testid="notebook-item"/);
		// The search and the chips stay, so the learner can change them.
		assert.match(html, /data-testid="notebook-search"/);
		assert.match(html, /data-testid="notebook-all"/);
	});

	it("tells a learner with an empty notebook what to do next", () => {
		const html = render({ view: { items: [], tracks: [] } });
		assert.match(html, /data-testid="notebook-empty"/);
		assert.match(html, /data-equipment="notebook"/);
		assert.match(html, /Nothing here yet\./);
		assert.match(html, /When you finish a section, write one line you want to remember\. It shows up here\./);
		assert.match(html, /<a[^>]*href="\/"[^>]*>Go to today’s workout/);
		assert.doesNotMatch(html, /data-testid="notebook-search"|data-testid="notebook-all"|No takeaway matches that/);
		assert.doesNotMatch(html, /Every takeaway you wrote/);
	});

	it("keeps to the owner's taste: no all-caps labels, accent bars or middle dots", () => {
		for (const html of [render(), render({ query: "quaternions" }), render({ view: { items: [], tracks: [] } })]) {
			assert.doesNotMatch(html, /uppercase|border-l-|·|→|•|!</);
		}
	});
});
