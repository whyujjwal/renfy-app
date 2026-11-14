import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { CourseSectionView, CourseView } from "../src/course.ts";
import type { GraphNode } from "../src/graph.ts";
import { EMPTY_PROFILE_SETTINGS, parseProfileSettings, type ProfileSettings } from "../src/profile.ts";
import { NOTE_PARAGRAPHS_MAX, NOTE_PARAGRAPH_MAX, NOTE_TEXT_MAX, enoughForNote, noteFacts, noteParagraphs, notePrompt, parseNote } from "../src/profile-note.ts";
import { buildShow, type ShowInput } from "../src/profile-show.ts";

const TODAY = "2026-11-14";
const at = (day: string) => `${day}T10:00:00.000Z`;

function sec(id: string, o: Partial<CourseSectionView> & { chapter?: number } = {}): CourseSectionView {
	return {
		id, chapter: o.chapter ?? 1, chapterTitle: "Ch", title: `T${id}`, isIntro: false, words: 0,
		done: false, sessions: [], practiceSessions: [], minutes: 30, review: null, reviewResults: [], reviewDates: [],
		worked: true, imported: false, ...o,
	} as CourseSectionView;
}
const fin = (id: string, day: string, o: Partial<CourseSectionView> & { chapter?: number } = {}) => sec(id, { done: true, doneAt: at(day), ...o });
function course(id: string, title: string, sections: CourseSectionView[], o: Partial<CourseView> = {}): CourseView {
	const chapters = new Map<number, CourseSectionView[]>();
	for (const s of sections) chapters.set(s.chapter, [...(chapters.get(s.chapter) ?? []), s]);
	return {
		id, code: "T", title, url: "", origin: "designed", materials: [], available: true,
		total: sections.length, done: sections.filter((s) => s.done).length, next: sections.find((s) => !s.done) ?? null,
		dueReviews: [], minutesLeft: 0,
		chapters: [...chapters.entries()].map(([chapter, list]) => ({ chapter, title: list[0]!.chapterTitle, sections: list, done: list.filter((s) => s.done).length, total: list.length })),
		archived: false, ...o,
	} as unknown as CourseView;
}
const node = (id: string, name: string, createdAt: string, chats: string[] = [], statement = `${name} is true.`): GraphNode => ({
	id, name, statement, aliases: [], createdAt, provenance: chats.map((chatId) => ({ chatId, messageId: "" })),
});
const on = (o: Partial<ProfileSettings> = {}): ProfileSettings => ({ ...EMPTY_PROFILE_SETTINGS, name: "Maya Okafor", ...o });

function input(o: Partial<ShowInput> = {}): ShowInput {
	const os = course("trk_os", "Operating systems", [
		fin("os-1", "2026-11-13", { chapterTitle: "Locks", title: "Spinlocks" }),
		sec("os-2", { chapterTitle: "Locks", title: "Queues" }),
		sec("os-3", { chapter: 2, chapterTitle: "Memory", title: "Paging" }),
	]);
	const hid = course("trk_hid", "Secret hidden track", [
		fin("h-1", "2026-11-13", { chapterTitle: "Hidden chapter", title: "Hidden problem", kind: "problem" }),
	]);
	const old = course("trk_old", "Old archived track", [fin("a-1", "2026-10-13", { chapterTitle: "Archive chapter" })], { archived: true });
	const dl = course("trk_dl", "Deep learning", [
		fin("dl-1", "2026-11-12", { chapter: 2, chapterTitle: "Practice", title: "Backprop by hand", kind: "problem" }),
		fin("dl-2", "2026-11-10", { chapter: 2, chapterTitle: "Practice", title: "A cycle in a graph", kind: "problem" }),
	]);
	return {
		today: TODAY, firstDay: null, settings: on({ hiddenTracks: ["trk_hid"] }),
		tracks: [os, hid, old, dl].map((view) => ({ view, cover: "c", lastActiveOn: null })),
		chats: [
			{ id: "c1", trackId: "trk_os", sectionKey: "os-1" },
			{ id: "c2", trackId: "trk_os", sectionKey: "os-2" },
			{ id: "c3", trackId: "trk_dl", sectionKey: "dl-1" },
			{ id: "c4", trackId: "trk_hid", sectionKey: "h-1" },
			{ id: "c5", trackId: "trk_old", sectionKey: "a-1" },
			{ id: "c6", trackId: null, sectionKey: null },
		],
		sessions: [], activity: new Map(),
		graph: {
			nodes: [
				node("n1", "Context switch", at("2026-11-01"), ["c1"], "A context switch saves the registers."),
				node("n2", "Loose idea", at("2026-11-05"), ["c6"]),
				node("n3", "Hidden idea", at("2026-11-06"), ["c4"], "Hidden statement."),
				node("n4", "Archived idea", at("2026-11-07"), ["c5"]),
				node("n5", "Newest idea", at("2026-11-09"), ["c3"]),
			],
			chains: [],
		},
		positions: {}, authored: [], offTrackName: "Off track", note: null, ...o,
	};
}

describe("parseNote", () => {
	const GOOD = "Maya can explain how a scheduler shares one processor among programs. Still building: lock-free structures.";
	it("keeps clean plain text as one paragraph", () => {
		assert.deepEqual(parseNote(GOOD), [GOOD]);
	});
	it("strips markup, list marks and tags", () => {
		const raw = "# Heading\n\n**Maya** can explain `paging` and _caching_ well enough to <b>teach</b> it.\n\n- Still building: <script>alert(1)</script>locks.";
		const out = parseNote(raw)!;
		assert.deepEqual(out, ["Heading", "Maya can explain paging and caching well enough to teach it.", "Still building: alert(1)locks."]);
		for (const p of out) assert.doesNotMatch(p, /[*_#`<>]/);
	});
	it("turns an em dash into a comma and a space", () => {
		assert.deepEqual(parseNote("Maya can walk a page table by hand — and say where a miss costs time. Still building: locks."), ["Maya can walk a page table by hand, and say where a miss costs time. Still building: locks."]);
	});
	it("removes control and invisible characters", () => {
		const out = parseNote("Maya can\u0000 explain\u0007 paging‮ and caching​ in detail.\tStill\u0085building: locks.")!;
		assert.equal(out.length, 1);
		assert.doesNotMatch(out[0]!, /[\u0000-\u0008​‮\u0085]/);
		assert.match(out[0]!, /^Maya can explain paging and caching in detail\. Still building: locks\.$/);
	});
	it("cuts a 2,000 character paragraph at a word boundary", () => {
		const out = parseNote("word ".repeat(400))!;
		assert.equal(out.length, 1);
		assert.ok(Array.from(out[0]!).length <= NOTE_PARAGRAPH_MAX);
		assert.ok(Array.from(out[0]!).length > NOTE_PARAGRAPH_MAX - 10);
		assert.match(out[0]!, /word$/);
		assert.ok(!out[0]!.endsWith(" "));
	});
	it("cuts a long unbroken word without splitting an emoji", () => {
		const out = parseNote("\u{1F600}".repeat(1000))!;
		assert.equal(Array.from(out[0]!).length, NOTE_PARAGRAPH_MAX);
		assert.ok(!/[\ud800-\udbff]$/.test(out[0]!));
	});
	it("keeps at most three paragraphs", () => {
		const raw = Array.from({ length: 5 }, (_, i) => `Paragraph number ${i + 1} says something long enough.`).join("\n\n");
		const out = parseNote(raw)!;
		assert.equal(out.length, NOTE_PARAGRAPHS_MAX);
		assert.equal(out[2], "Paragraph number 3 says something long enough.");
	});
	it("never stores more than the whole-text limit", () => {
		const raw = Array.from({ length: 3 }, (_, i) => `P${i} ` + "alpha beta ".repeat(60)).join("\n\n");
		const out = parseNote(raw)!;
		assert.ok(out.join("\n\n").length <= NOTE_TEXT_MAX);
	});
	it("joins lines of one paragraph and drops empty paragraphs", () => {
		assert.deepEqual(parseNote("\n\n  \n\nMaya can explain\npaging in some detail here.\n\n\n\n   \n\n"), ["Maya can explain paging in some detail here."]);
	});
	it("returns null for an empty reply, a short one, and nothing but markup", () => {
		assert.equal(parseNote(""), null);
		assert.equal(parseNote("   \n\n  "), null);
		assert.equal(parseNote("A".repeat(20)), null);
		assert.equal(parseNote("**** ### ``` ---"), null);
		assert.equal(parseNote(undefined as unknown as string), null);
	});
});

describe("noteParagraphs", () => {
	it("gives the stored text back as paragraphs, cleaned again", () => {
		const stored = ["Maya can explain paging and caching.", "Still building: locks, in some detail."].join("\n\n");
		assert.deepEqual(noteParagraphs(stored), ["Maya can explain paging and caching.", "Still building: locks, in some detail."]);
		assert.deepEqual(noteParagraphs("**Hostile** <img src=x onerror=1> text that is long enough to keep."), ["Hostile text that is long enough to keep."]);
		assert.deepEqual(noteParagraphs(""), []);
		assert.deepEqual(noteParagraphs("tiny"), []);
	});
});

describe("noteFacts", () => {
	it("names visible tracks only and leaves a hidden or archived one out of everything", () => {
		const f = noteFacts(input());
		assert.equal(f.name, "Maya");
		assert.equal(f.sessions, 6);
		assert.deepEqual(f.tracks, [
			{ title: "Operating systems", done: 1, total: 3, chapters: ["Locks"] },
			{ title: "Deep learning", done: 2, total: 2, chapters: ["Practice"] },
		]);
		const text = JSON.stringify(f);
		for (const s of ["Secret hidden", "Hidden chapter", "Hidden idea", "Hidden statement", "Hidden problem", "Old archived", "Archive chapter", "Archived idea"]) assert.ok(!text.includes(s), s);
	});
	it("takes ideas newest first, from visible tracks and from none", () => {
		const f = noteFacts(input());
		assert.deepEqual(f.ideas.map((i) => i.name), ["Newest idea", "Loose idea", "Context switch"]);
		assert.equal(f.ideas[2]!.statement, "A context switch saves the registers.");
	});
	it("takes at most 60 ideas", () => {
		const many = Array.from({ length: 90 }, (_, i) => node(`m${i}`, `Idea ${i}`, at("2026-10-01").replace("10-01", `10-${String((i % 28) + 1).padStart(2, "0")}`), ["c6"]));
		assert.equal(noteFacts(input({ graph: { nodes: many, chains: [] } })).ideas.length, 60);
	});
	it("counts solved problems and lists the five newest, hidden ones left out", () => {
		const f = noteFacts(input());
		assert.deepEqual(f.problems, { solved: 2, recent: ["Backprop by hand", "A cycle in a graph"] });
	});
	it("leaves a unavailable track out", () => {
		const i = input();
		i.tracks = i.tracks.map((t) => (t.view.id === "trk_dl" ? { ...t, view: { ...t.view, available: false } } : t));
		assert.ok(!JSON.stringify(noteFacts(i)).includes("Deep learning"));
	});
	it("uses the first word of the name and a plain word when there is none", () => {
		assert.equal(noteFacts(input({ settings: on({ name: "  Maya   Okafor " }) })).name, "Maya");
		assert.equal(noteFacts(input({ settings: on({ name: "" }) })).name, "The learner");
	});
});

describe("enoughForNote", () => {
	const base = { name: "Maya", sessions: 3, tracks: [{ title: "T", done: 1, total: 3, chapters: ["C"] }], ideas: [], problems: { solved: 0, recent: [] } };
	it("needs three sessions", () => {
		assert.equal(enoughForNote({ ...base, sessions: 2 }), false);
		assert.equal(enoughForNote(base), true);
	});
	it("needs a finished section or five ideas", () => {
		const idea = { name: "a", statement: "b" };
		assert.equal(enoughForNote({ ...base, tracks: [{ title: "T", done: 0, total: 3, chapters: [] }], ideas: [idea, idea, idea, idea] }), false);
		assert.equal(enoughForNote({ ...base, tracks: [], ideas: [idea, idea, idea, idea, idea] }), true);
		assert.equal(enoughForNote({ ...base, tracks: [], ideas: [] }), false);
	});
});

describe("notePrompt", () => {
	it("carries the first name and the facts, and none of a hidden track's words", () => {
		const { system, user } = notePrompt(noteFacts(input()));
		assert.match(user, /Maya/);
		assert.doesNotMatch(user, /Okafor/);
		assert.match(user, /Operating systems/);
		assert.match(user, /Context switch/);
		assert.match(user, /Backprop by hand/);
		for (const s of ["Secret hidden", "Hidden chapter", "Hidden idea", "Hidden statement", "Hidden problem", "Old archived", "Archived idea"]) {
			assert.ok(!user.includes(s) && !system.includes(s), s);
		}
		assert.match(system, /Still building:/);
		assert.match(system, /90 words/);
		assert.ok(!system.includes("—"));
	});
});

describe("buildShow and the note", () => {
	const NOTE = { text: ["Maya can explain how a scheduler shares one processor.", "Still building: lock-free structures."].join("\n\n"), at: "2026-11-12T09:30:00.000", sessions: 96 };
	it("publishes the note only when the learner chose to show it", () => {
		assert.ok(!("note" in buildShow(input({ note: NOTE }))));
		const shown = buildShow(input({ note: NOTE, settings: on({ showNote: true }) }));
		assert.deepEqual(shown.note, { paragraphs: ["Maya can explain how a scheduler shares one processor.", "Still building: lock-free structures."], sessions: 96, on: "2026-11-12" });
	});
	it("leaves it out when shown but empty or unusable, or when there is none", () => {
		assert.ok(!("note" in buildShow(input({ note: null, settings: on({ showNote: true }) }))));
		assert.ok(!("note" in buildShow(input({ note: { text: "  ", at: null, sessions: 0 }, settings: on({ showNote: true }) }))));
		assert.ok(!("note" in buildShow(input({ note: { text: "tiny", at: null, sessions: 4 }, settings: on({ showNote: true }) }))));
	});
	it("cleans hostile stored text again, and has no date when there is none", () => {
		const p = buildShow(input({ note: { text: "<img src=x onerror=alert(1)>**Maya** can explain paging — and caching, in some detail.", at: null, sessions: 3 }, settings: on({ showNote: true }) }));
		assert.deepEqual(p.note, { paragraphs: ["Maya can explain paging, and caching, in some detail."], sessions: 3, on: null });
	});
});

describe("the setting", () => {
	it("is off unless it is exactly true", () => {
		assert.equal(parseProfileSettings({}).showNote, false);
		assert.equal(parseProfileSettings({ showNote: true }).showNote, true);
		for (const v of ["true", 1, "yes", null]) assert.equal(parseProfileSettings({ showNote: v }).showNote, false);
		assert.equal(parseProfileSettings("junk").showNote, false);
	});
});
