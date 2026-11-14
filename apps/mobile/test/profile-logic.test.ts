import assert from "node:assert/strict";
import { test } from "node:test";
import { AVATAR_PATTERN, newAvatarKey } from "@renfy/core/profile";
import * as m from "../components/profile/model.ts";
import * as logic from "../components/profile/logic.ts";
import { EMPTY_SAMPLE, SAMPLE_PROFILE as FULL, SPARSE_SAMPLE as SPARSE } from "../components/profile/sample.ts";
import { webAppUrl } from "../components/tracks/logic.ts";

const TODAY = "2026-11-14";

function lcg(seed: number): () => number {
	let s = seed;
	return () => {
		s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
		return s / 4294967296;
	};
}

// ------------------------------------------------------------------ the copied helpers

test("figures drop the zero ones and use the right word", () => {
	assert.equal(m.figures(FULL.numbers).length, 6);
	assert.deepEqual(
		m.figures(SPARSE.numbers),
		[
			{ value: 4, label: "sessions with the tutor" },
			{ value: 3, label: "hours this year" },
		],
	);
	assert.deepEqual(m.figures(undefined), []);
	assert.equal(m.figures({ ideas: 1, sessions: 1, hours: 1, problems: 1, papers: 1, finished: 1 })[0]?.label, "idea in the graph");
});

test("isEmptyProfile is true only when nothing is drawn under the hero", () => {
	assert.equal(m.isEmptyProfile(EMPTY_SAMPLE), true);
	assert.equal(m.isEmptyProfile(SPARSE), false);
	assert.equal(m.isEmptyProfile(FULL), false);
	assert.equal(m.isEmptyProfile({ ...EMPTY_SAMPLE, note: { paragraphs: ["  "], sessions: 0, on: null } }), true);
});

test("small helpers say the same as the web", () => {
	assert.equal(m.num(1234), "1,234");
	assert.equal(m.count(1, "idea"), "1 idea");
	assert.equal(m.count(2, "idea"), "2 ideas");
	assert.equal(m.sinceWords("2026-01"), "learning on Renfy since January 2026");
	assert.equal(m.sinceWords(null), "");
	assert.equal(m.relativeDay("2026-11-13", TODAY), "yesterday");
	assert.equal(m.feedDay("2026-11-09", TODAY), "9 Nov");
	assert.equal(m.dayFull("2026-11-12"), "12 November 2026");
	assert.equal(m.safeHref("http://x.test"), null);
	assert.equal(m.safeHref("https://x.test/a"), "https://x.test/a");
	assert.deepEqual(m.scaledTicks(31, 51, 14), { total: 14, done: 9 });
	assert.equal(m.firstName("  Maya   Okafor "), "Maya");
	assert.equal(m.firstName(""), "");
	assert.equal(m.pace(4), "about 4 hours a week");
	assert.equal(m.pace(0.4), "under an hour a week");
	assert.equal(m.pace(null), "");
});

// ------------------------------------------------------------------ the days grid, on a phone

test("phoneDays caps a long grid at 26 columns and counts what it shows", () => {
	const d = m.phoneDays(FULL.days, TODAY);
	assert.equal(d.weeks.length, 26);
	assert.equal(d.span, "in the last 26 weeks");
	const first = d.weeks[0]!.cells[0]!.day!;
	assert.equal(d.studied, (FULL.days ?? []).filter((x) => x.day >= first && x.day <= TODAY).length);
	assert.ok(d.studied > 0);
	assert.ok(d.months.length > 0);
	for (const mo of d.months) assert.ok(mo.at >= 0 && mo.at < 100);
});

test("phoneDays starts at 16 columns for a new learner, with today outlined and later days empty", () => {
	const d = m.phoneDays(SPARSE.days, TODAY);
	assert.equal(d.weeks.length, 16);
	assert.equal(d.span, "in the last 16 weeks");
	assert.equal(d.studied, 3);
	const last = d.weeks.at(-1)!;
	// 14 November 2026 is a Saturday: the sixth row.
	assert.equal(last.cells[5]!.today, true);
	assert.equal(last.cells[5]!.day, TODAY);
	assert.equal(last.cells[6]!.day, null);
	assert.equal(d.weeks.flatMap((w) => w.cells).filter((c) => c.today).length, 1);
	assert.equal(d.note, "Every day with a session on it. A plain record, not a score.");
});

test("phoneDays with no days is a quiet 16 weeks", () => {
	const d = m.phoneDays(undefined, TODAY);
	assert.equal(d.weeks.length, 16);
	assert.equal(d.studied, 0);
});

test("dayTile fits the width, at most 17, in half points", () => {
	assert.equal(m.dayTile(339, 26), 10);
	assert.equal(m.dayTile(300, 26), 8.5);
	assert.equal(m.dayTile(339, 16), 17);
	assert.equal(m.dayTile(0, 26), 0);
	assert.equal(m.dayTile(300, 0), 0);
	const t = m.dayTile(341, 26);
	assert.ok(t * 26 + 25 * 3 <= 341);
	assert.equal(t * 2, Math.round(t * 2));
});

test("the ink tables hold five day colours each", () => {
	assert.equal(m.PROFILE_INK.light.days.length, 5);
	assert.equal(m.PROFILE_INK.dark.days.length, 5);
	assert.equal(m.PROFILE_INK.light.days[3], "#0593c6");
	assert.equal(m.PROFILE_INK.dark.days[4], "#8fd3ee");
	assert.equal(m.PROFILE_INK.light.graph, "#e7f5fb");
	assert.equal(m.PROFILE_INK.dark.graph, "#04161e");
});

test("only sky and glass want white type", () => {
	assert.deepEqual((["plain", "paper", "sky", "glass"] as const).map(m.heroIsDark), [false, false, true, true]);
});

// ------------------------------------------------------------------ the shelf and the work, in words

test("bookLines for a book on the desk, a finished one and one not started", () => {
	const ostep = FULL.shelf![0]!;
	assert.deepEqual(m.bookLines(ostep, TODAY), { kind: "Systems · Advanced", progress: "31 of 51", when: "Studied today", finished: false, ticks: { total: 12, done: 7 } });
	const fcla = FULL.shelf![3]!;
	const done = m.bookLines(fcla, TODAY);
	assert.equal(m.isFinished(fcla), true);
	assert.equal(done.kind, "Maths · 22 sections · 31 hours");
	assert.equal(done.progress, "");
	assert.equal(done.when, "Finished 9 November");
	assert.equal(done.finished, true);
	const practice = { ...ostep, unit: "problem" as const, done: 3, total: 9, lastActiveOn: null };
	const p = m.bookLines(practice, TODAY);
	assert.equal(p.progress, "3 of 9 problems");
	assert.equal(p.when, "Not started yet");
});

test("problem and paper lines", () => {
	const [a, b] = [FULL.problems!.items[0]!, FULL.problems!.items[1]!];
	assert.equal(m.problemLine(a, TODAY), "Solved yesterday");
	assert.equal(m.problemLine(b, TODAY), "Solved, then solved again from memory");
	assert.equal(m.problemLine({ title: "x", track: "", on: "2026-10-09", again: false }, TODAY), "Solved 9 October");
	assert.equal(m.problemLine({ title: "x", track: "", on: null, again: false }, TODAY), "Solved");
	assert.equal(m.problemsFooter(FULL.problems!), "47 solved, 29 of them solved again later from memory.");
	assert.equal(m.problemsFooter({ items: [a], solved: 1, again: 0 }), null);
	assert.equal(m.problemsFooter({ items: [a], solved: 3, again: 0 }), "3 solved.");
	assert.equal(m.papersMore(FULL.papers!), "and 7 more");
	assert.equal(m.papersMore({ items: FULL.papers!.items, total: 4 }), null);
});

test("a track I wrote reads as facts", () => {
	const t = FULL.authored![0]!;
	assert.deepEqual(m.wroteFacts(t), { facts: "14 sections · about 9 hours", learners: "34 learners added it" });
	assert.deepEqual(m.wroteFacts({ ...t, hours: 0, sections: 1, learners: 0 }), { facts: "1 section", learners: null });
	assert.equal(m.wroteFacts({ ...t, learners: 1 }).learners, "1 learner added it");
});

test("takeaway captions and the now line", () => {
	const t = FULL.takeaways![0]!;
	assert.deepEqual(m.takeawayCaption(t, TODAY), { section: "Locks", rest: "Operating Systems · today" });
	assert.deepEqual(m.takeawayCaption({ ...t, on: null, track: "" }, TODAY), { section: "Locks", rest: "" });
	assert.equal(m.nowWhen(FULL.now!, TODAY), "studied today");
	assert.equal(m.nowWhen({ ...FULL.now!, lastStudiedOn: "2026-11-11" }, TODAY), "studied 3 days ago");
	assert.equal(m.nowWhen({ ...FULL.now!, lastStudiedOn: null }, TODAY), "");
});

test("the tutor's note says who wrote it and why it is shown", () => {
	assert.equal(m.noteByline(FULL), "Written by Renfy's tutor from Maya's 96 sessions, and shown by Maya's choice. Updated 12 November 2026.");
	assert.equal(m.noteByline({ ...FULL, note: { paragraphs: ["x"], sessions: 0, on: null } }), "Written by Renfy's tutor from what Maya has studied, and shown by Maya's choice.");
	assert.equal(m.noteByline({ ...FULL, name: "", note: { paragraphs: ["x"], sessions: 1, on: null } }), "Written by Renfy's tutor from the learner's 1 session, and shown by the learner's choice.");
});

test("no em dashes in any wording", () => {
	const words = [m.noteByline(FULL), m.problemsFooter(FULL.problems!), m.papersMore(FULL.papers!), m.wroteFacts(FULL.authored![0]!).facts, ...m.figures(FULL.numbers).map((f) => f.label), m.phoneDays(FULL.days, TODAY).note];
	for (const w of words) assert.equal(String(w).includes("—"), false);
});

// ------------------------------------------------------------------ the graph

test("graphParts keeps every drawn dot and marks one newest", () => {
	const { dots, edges } = m.graphParts(FULL.graph!);
	assert.equal(dots.length, FULL.graph!.nodes.length);
	assert.equal(dots.filter((d) => d.newest).length, 1);
	assert.ok(edges.length > 0);
	assert.equal(m.graphParts({ ...FULL.graph!, nodes: [{ x: NaN, y: 1, d: 0, n: "x", c: 0 }], edges: [], newest: null }).dots.length, 0);
});

test("chapter labels stay inside the box", () => {
	const near = m.labelAnchor({ text: "Scheduling", x: 20, y: 40 }, 1000, 17);
	assert.equal(near?.anchor, "start");
	assert.ok(near!.x >= 8);
	const far = m.labelAnchor({ text: "Virtual memory", x: 990, y: 40 }, 1000, 17);
	assert.equal(far?.anchor, "end");
	assert.ok(far!.x <= 992);
	const mid = m.labelAnchor({ text: "Locks", x: 500, y: 40 }, 1000, 17);
	assert.deepEqual(mid, { text: "Locks", x: 500, y: 40, anchor: "middle" });
	assert.equal(m.labelAnchor({ text: "x", x: NaN, y: 1 }, 1000, 17), null);
	assert.equal(Array.from(m.labelAnchor({ text: "y".repeat(80), x: 500, y: 1 }, 1000, 17)!.text).length <= 32, true);
});

// ------------------------------------------------------------------ pictures and links

test("freshAvatars gives eight new keys, none taken and none repeated", () => {
	const first = newAvatarKey(lcg(5));
	const keys = m.freshAvatars([first], 8, lcg(5));
	assert.equal(keys.length, 8);
	assert.equal(new Set(keys).size, 8);
	assert.equal(keys.includes(first), false);
	for (const k of keys) assert.match(k, AVATAR_PATTERN);
	const more = m.freshAvatars([first, ...keys], 8, lcg(9));
	assert.equal(more.length, 8);
	assert.equal(more.some((k) => keys.includes(k)), false);
	assert.equal(m.freshAvatars([]).length, 8);
});

test("webBase is the page's origin, else the app's address", () => {
	assert.equal(m.webBase("https://renfy.org/u/maya"), "https://renfy.org");
	assert.equal(m.webBase("http://localhost:4001/u/maya?x=1"), "http://localhost:4001");
	assert.equal(m.webBase(null), webAppUrl());
	assert.equal(m.webBase("not a url"), webAppUrl());
	assert.equal(m.bookHref("https://renfy.org", "ostep"), "https://renfy.org/learn/ostep");
	assert.equal(m.recordHref("https://renfy.org", "maya", "fcla"), "https://renfy.org/u/maya/finished/fcla");
});

// ------------------------------------------------------------------ the edit form

const settings: Parameters<typeof logic.formFrom>[0] = { name: "Asha", bio: "", public: false, hide: [], hiddenTracks: ["t1"], sharedTakeaways: [], avatar: "", links: [], argumentId: null, backdrop: "plain", showNote: false, handle: null };

test("the form carries the header and the hidden tracks, and the patch holds only changes", () => {
	const before = logic.formFrom({ ...settings, hide: [], hiddenTracks: ["t2", "t1"] });
	assert.equal(before.backdrop, "plain");
	assert.deepEqual(before.hiddenTracks, ["t2", "t1"]);
	assert.deepEqual(logic.profilePatch(before, { ...before, hiddenTracks: ["t1", "t2"] }), {});
	assert.deepEqual(logic.profilePatch(before, { ...before, backdrop: "glass" }), { backdrop: "glass" });
	assert.deepEqual(logic.profilePatch(before, { ...before, hiddenTracks: ["t1"] }), { hiddenTrackIds: ["t1"] });
	assert.deepEqual(logic.profilePatch(before, { ...before, hiddenTracks: [] }), { hiddenTrackIds: [] });
});

test("toggleTrack hides and shows one track", () => {
	assert.deepEqual(logic.toggleTrack(["a"], "b", false), ["a", "b"]);
	assert.deepEqual(logic.toggleTrack(["a", "b"], "a", true), ["b"]);
	assert.deepEqual(logic.toggleTrack(["a"], "a", false), ["a"]);
});

test("the four backdrops carry the web's labels and hints", () => {
	assert.deepEqual(
		logic.BACKDROPS.map((b) => [b.value, b.label, b.hint]),
		[
			["plain", "Nothing", "Just the page."],
			["paper", "Sky paper", "A pale sky tint."],
			["sky", "Blue", "Flat blue, white type."],
			["glass", "Glass", "Ribbed glass with a pink glow."],
		],
	);
});
