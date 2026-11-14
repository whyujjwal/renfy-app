import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { CourseMaterial, CourseSectionView, CourseView } from "../src/course.ts";
import type { GraphChain, GraphNode } from "../src/graph.ts";
import {
	EMPTY_PROFILE_SETTINGS,
	PROFILE_BLOCKS,
	PUBLIC_GRAPH_H,
	PUBLIC_GRAPH_NODES_MAX,
	PUBLIC_GRAPH_W,
	type ProfileBlock,
	type ProfileSettings,
	type PublicGraph,
} from "../src/profile.ts";
import { buildShow, type ShowChat, type ShowInput, type ShowTrack } from "../src/profile-show.ts";

// ------------------------------------------------------------------ fixtures

const TODAY = "2026-11-14";
const at = (day: string, time = "10:00:00.000Z") => `${day}T${time}`;

function sec(id: string, o: Partial<CourseSectionView> & { chapter?: number } = {}): CourseSectionView {
	return {
		id, chapter: o.chapter ?? 1, chapterTitle: "Ch", title: `T${id}`, isIntro: false, words: 0,
		done: false, sessions: [], practiceSessions: [], minutes: 30, review: null, reviewResults: [], reviewDates: [],
		worked: true, imported: false, ...o,
	} as CourseSectionView;
}
/** A finished section, done on `day`. */
const fin = (id: string, day: string, o: Partial<CourseSectionView> & { chapter?: number } = {}) => sec(id, { done: true, doneAt: at(day), ...o });

function course(id: string, title: string, sections: CourseSectionView[], o: Partial<CourseView> & { materials?: CourseMaterial[] } = {}): CourseView {
	const chapters = new Map<number, CourseSectionView[]>();
	for (const s of sections) chapters.set(s.chapter, [...(chapters.get(s.chapter) ?? []), s]);
	return {
		id, code: "T", title, url: "", origin: "designed", materials: [], available: true,
		total: sections.length, done: sections.filter((s) => s.done).length,
		next: sections.find((s) => !s.done) ?? null, dueReviews: [], minutesLeft: 0,
		chapters: [...chapters.entries()].map(([chapter, list]) => ({ chapter, title: list[0]!.chapterTitle, sections: list, done: list.filter((s) => s.done).length, total: list.length })),
		...o,
	} as CourseView;
}
const track = (view: CourseView, o: Partial<ShowTrack> = {}): ShowTrack => ({ view, cover: `cover-${view.id.length}`, lastActiveOn: null, ...o });

const node = (id: string, name: string, createdAt: string, chats: string[] = [], statement = `${name} is true.`): GraphNode => ({
	id, name, statement, aliases: [], createdAt, provenance: chats.map((chatId) => ({ chatId, messageId: "" })),
});
const chain = (id: string, premises: string[], conclusion: string, createdAt = at("2026-10-01")): GraphChain => ({ id, premises, conclusion, provenance: [], createdAt });

const on = (o: Partial<ProfileSettings> = {}): ProfileSettings => ({ ...EMPTY_PROFILE_SETTINGS, name: "Maya Okafor", ...o });
const blank = (o: Partial<ShowInput> = {}): ShowInput => ({
	today: TODAY, firstDay: null, settings: on(), tracks: [], chats: [], sessions: [], activity: new Map(),
	graph: { nodes: [], chains: [] }, positions: {}, authored: [], offTrackName: "Off track", note: null, ...o,
});
const HEADER = ["avatar", "bio", "builtOn", "hoursPerWeek", "links", "name", "since", "version"];
const keys = (o: object) => Object.keys(o).sort();

// A learner with a bit of everything. Ids are long and distinctive so a leak is easy to see.
const IDS = { os: "trk_os_secret", dl: "trk_dl_secret", fin: "trk_fin_secret", hid: "trk_hidden_secret" };
const papers: CourseMaterial[] = [
	{ id: "m_book", title: "OSTEP", author: "Arpaci-Dusseau", url: "", kind: "book", free: true, why: "" },
	{ id: "m_paper", title: "Attention", author: "Vaswani and others, 2017", url: "", kind: "paper", free: true, why: "" },
];

function fullInput(o: Partial<ShowInput> = {}): ShowInput {
	const os = course(IDS.os, "Operating systems", [
		fin("os-1", "2026-11-13", { chapterTitle: "Locks", title: "Spinlocks" }),
		fin("os-2", "2026-11-14", { chapterTitle: "Locks", title: "Test and set", takeaway: "A lock is only as good as its instruction.", takeawayAt: at("2026-11-14") }),
		sec("os-3", { chapterTitle: "Locks", title: "Queues" }),
		sec("os-4", { chapter: 2, chapterTitle: "Memory", title: "Paging" }),
	]);
	const dl = course(IDS.dl, "Deep learning", [
		fin("dl-1", "2026-11-03", { chapterTitle: "Papers", title: "Attention Is All You Need", materialId: "m_paper" }),
		fin("dl-2", "2026-11-12", { chapter: 2, chapterTitle: "Practice", title: "Backprop by hand", kind: "problem", reviewResults: [{ verdict: "got" }] }),
		fin("dl-3", "2026-11-10", { chapter: 2, chapterTitle: "Practice", title: "A cycle in a graph", kind: "problem" }),
		sec("dl-4", { chapter: 2, chapterTitle: "Practice", title: "Open one", kind: "problem" }),
	], { materials: papers });
	const done = course(IDS.fin, "Linear algebra", [fin("la-1", "2026-11-09", { chapterTitle: "Vectors" }), fin("la-2", "2026-11-09", { chapterTitle: "Vectors" })]);
	const hid = course(IDS.hid, "Secret hidden track", [fin("h-1", "2026-11-13", { chapterTitle: "Hidden chapter", title: "Hidden section", takeaway: "hidden thought", kind: "problem" })]);
	const chats: ShowChat[] = [
		{ id: "chat_os1", trackId: IDS.os, sectionKey: "os-1" },
		{ id: "chat_os2", trackId: IDS.os, sectionKey: "os-2" },
		{ id: "chat_dl1", trackId: IDS.dl, sectionKey: "dl-1" },
		{ id: "chat_free", trackId: null, sectionKey: null },
		{ id: "chat_hid", trackId: IDS.hid, sectionKey: "h-1" },
	];
	return blank({
		firstDay: "2026-01-20",
		settings: on({ bio: "Backend engineer.", links: ["github.com/mayaok"], avatar: "abc123xyz0", hiddenTracks: [IDS.hid], sharedTakeaways: [`${IDS.os}:os-2`, `${IDS.hid}:h-1`], argumentId: "arg_secret" }),
		tracks: [
			track(os, { cover: "cover-os", area: "systems", level: "advanced", slug: "os-three-pieces", lastActiveOn: "2026-11-14" }),
			track(dl, { cover: "cover-dl", lastActiveOn: "2026-11-12" }),
			track(done, { cover: "cover-la", area: "maths", lastActiveOn: "2026-11-09" }),
			track(hid, { cover: "cover-hid", lastActiveOn: "2026-11-13" }),
		],
		chats,
		sessions: [
			{ id: "chat_os1", title: "x", kind: "lesson", days: [{ day: "2026-11-13", minutes: 50, at: 0 }, { day: "2026-11-14", minutes: 25, at: 0 }] },
			{ id: "chat_hid", title: "Secret hidden track", kind: "lesson", days: [{ day: "2026-11-13", minutes: 30, at: 0 }] },
		],
		activity: new Map([["2026-11-12", 3]]),
		graph: {
			nodes: [
				node("n_secret1", "Context switch", at("2026-11-01"), ["chat_os1"], "A context switch saves the registers."),
				node("n_secret2", "Address space", at("2026-11-02"), ["chat_os1"], "Processes have separate address spaces."),
				node("n_secret3", "TLB flush", at("2026-11-03"), ["chat_os2"], "Switching processes flushes the TLB."),
				node("n_secret4", "Attention", at("2026-11-04"), ["chat_dl1"]),
				node("n_secret5", "Loose idea", at("2026-11-05"), ["chat_free"]),
				node("n_secret6", "Hidden idea", at("2026-11-06"), ["chat_hid"]),
				node("n_secret7", "Hidden and gone", at("2026-11-07"), ["chat_hid", "chat_deleted"]),
				node("n_secret8", "Orphan", at("2026-11-08"), ["chat_deleted"]),
			],
			chains: [
				chain("arg_secret", ["n_secret1", "n_secret2"], "n_secret3"),
				chain("arg_hidden", ["n_secret6"], "n_secret1"),
				chain("arg_dangling", ["n_secret1"], "n_secret_gone"),
			],
		},
		authored: [{ title: "Raft, from the paper up", description: "The Raft paper in reading order.", cover: "cover-raft", sections: 14, hours: 9, learners: 34, approvedOn: "2026-11-02" }],
		...o,
	});
}

/** Block off: the keys it should take with it. */
const BLOCK_KEYS: Record<ProfileBlock, string[]> = {
	numbers: ["numbers"], days: ["days"], shelf: ["shelf", "now"], graph: ["graph", "argument"], topics: ["topics", "areas"],
	takeaways: ["takeaways"], problems: ["problems"], papers: ["papers"], authored: ["authored"], lately: ["lately"],
};
const FULL_KEYS = [...HEADER, "now", "numbers", "days", "shelf", "graph", "areas", "topics", "argument", "takeaways", "problems", "papers", "authored", "lately"].sort();

// ------------------------------------------------------------------ Review Focus 1

describe("a learner with nothing yet", () => {
	it("has only the header fields", () => {
		const p = buildShow(blank());
		assert.deepEqual(keys(p), HEADER);
		assert.equal(p.version, 2);
		assert.equal(p.builtOn, TODAY);
		assert.deepEqual(p.links, []);
		assert.equal(p.since, null);
		assert.equal(p.hoursPerWeek, null);
	});
	it("a track with no sections, and sessions with no ideas, still draw nothing", () => {
		const empty = course("t_empty", "Empty", []);
		const p = buildShow(blank({ tracks: [track(empty)] }));
		assert.deepEqual(keys(p), HEADER);
	});
	it("everything switched off leaves only the header", () => {
		const p = buildShow(fullInput({ settings: on({ hide: [...PROFILE_BLOCKS], hiddenTracks: [IDS.hid], sharedTakeaways: [`${IDS.os}:os-2`], argumentId: "arg_secret" }) }));
		assert.deepEqual(keys(p), HEADER);
		assert.equal(p.hoursPerWeek, 0.44, "effort still shows in the header: 105 minutes in four weeks");
	});
});

// ------------------------------------------------------------------ Review Focus 2

describe("hidden tracks", () => {
	const SECRETS = ["Secret hidden", "Hidden chapter", "Hidden section", "hidden thought", "Hidden idea", "Hidden and gone", "cover-hid", IDS.hid, "h-1"];
	it("the only and most recent track, hidden, names nothing", () => {
		const input = blank({
			settings: on({ hiddenTracks: [IDS.hid], sharedTakeaways: [`${IDS.hid}:h-1`] }),
			tracks: [track(course(IDS.hid, "Secret hidden track", [fin("h-1", "2026-11-13", { chapterTitle: "Hidden chapter", title: "Hidden section", takeaway: "hidden thought", kind: "problem", materialId: "m_paper" })], { materials: papers }), { cover: "cover-hid", lastActiveOn: "2026-11-13" })],
			chats: [{ id: "chat_hid", trackId: IDS.hid, sectionKey: "h-1" }],
			sessions: [{ id: "chat_hid", title: "Secret hidden track", kind: "lesson", days: [{ day: "2026-11-13", minutes: 40, at: 0 }] }],
			graph: { nodes: [node("n_h", "Hidden idea", at("2026-11-06"), ["chat_hid"])], chains: [] },
			authored: [],
		});
		const p = buildShow(input);
		for (const k of ["now", "shelf", "graph", "areas", "topics", "argument", "takeaways", "problems", "papers", "lately"]) assert.ok(!(k in p), k);
		// Effort still counts: it says how much, never what.
		assert.deepEqual(p.numbers, { ideas: 0, sessions: 1, hours: 1, problems: 0, papers: 0, finished: 0 });
		assert.equal(p.days!.length, 1);
		const text = JSON.stringify(p);
		for (const s of SECRETS) assert.ok(!text.includes(s), s);
	});
	it("a hidden track that is the most recent leaves `now` to the visible one", () => {
		const p = buildShow(fullInput());
		assert.equal(p.now!.title, "Operating systems");
		assert.equal(p.now!.also!.title, "Deep learning");
		const text = JSON.stringify(p);
		for (const s of SECRETS) assert.ok(!text.includes(s), s);
		assert.ok(p.shelf!.every((b) => b.title !== "Secret hidden track"));
		assert.ok(p.lately!.every((r) => !r.title.includes("Hidden") && !r.sub.includes("hidden")));
		assert.deepEqual(p.takeaways!.map((t) => t.text), ["A lock is only as good as its instruction."]);
	});
	it("an idea from a hidden track goes, one that is partly from a hidden track and a deleted session goes too, an orphan stays", () => {
		const p = buildShow(fullInput());
		const names = p.graph!.nodes.map((n) => n.n).sort();
		assert.deepEqual(names, ["Address space", "Attention", "Context switch", "Loose idea", "Orphan", "TLB flush"]);
		assert.equal(p.numbers!.ideas, 6);
		assert.equal(p.graph!.ideas, 6);
	});
	it("an edge through a hidden idea is not drawn, and the hidden chain is not counted", () => {
		const p = buildShow(fullInput());
		assert.equal(p.graph!.arguments, 1, "only the argument whose ideas are all visible");
		assert.equal(p.graph!.edges.length, 2);
	});
	it("a hidden track's effort still counts in sessions, hours and days", () => {
		const p = buildShow(fullInput());
		assert.equal(p.numbers!.sessions, 5);
		assert.equal(p.numbers!.hours, 2, "50 + 25 + 30 minutes");
		assert.equal(p.days!.find((d) => d.day === "2026-11-13")!.level, 3, "80 minutes on that day, hidden session included");
	});
	it("a track that is archived or unreadable is not named either", () => {
		const gone = course("trk_old", "Old archived", [fin("o-1", "2026-11-13")], { archived: true });
		const bad = course("trk_bad", "Unreadable", [], { available: false });
		const p = buildShow(blank({ tracks: [track(gone, { lastActiveOn: "2026-11-13" }), track(bad)] }));
		assert.deepEqual(keys(p), HEADER);
	});
});

// ------------------------------------------------------------------ Review Focus 3

describe("hostile and huge text", () => {
	it("is cut to 200 code points and has no control characters; markup is data, never run", () => {
		const long = "é".repeat(300);
		const input = blank({
			settings: on({ name: "<script>alert(1)</script>", bio: "😀".repeat(200), links: ["javascript:alert(1)", "github.com/ok", "https://e.com/<b>"], sharedTakeaways: ["t:s"] }),
			tracks: [track(course("t", "<script>alert(1)</script>" + long, [fin("s", "2026-11-13", { title: long, takeaway: long, chapterTitle: long })]), { lastActiveOn: "2026-11-13" })],
			graph: { nodes: [node("n1", `${long}\u0000\n\tname`, at("2026-11-01"))], chains: [] },
			authored: [{ title: long, description: long, cover: "c", sections: 1, hours: 1, learners: 0, approvedOn: null }],
		});
		const p = buildShow(input);
		assert.equal(Array.from(p.bio).length, 140);
		assert.equal(p.name, "<script>alert(1)</script>");
		assert.deepEqual(p.links, ["https://github.com/ok"]);
		assert.equal(Array.from(p.shelf![0]!.title).length, 200);
		assert.ok(p.shelf![0]!.title.startsWith("<script>alert(1)</script>"));
		assert.equal(Array.from(p.graph!.nodes[0]!.n).length, 200);
		// A note is the learner's own words: it keeps its whole 300 characters (notes are cut at 500, not 200).
		assert.equal(Array.from(p.takeaways![0]!.text).length, 300);
		assert.equal(Array.from(p.takeaways![0]!.section).length, 200);
		assert.equal(Array.from(p.authored![0]!.title).length, 200);
		assert.equal(Array.from(p.authored![0]!.description).length, 200);
		assert.ok(!/[\u0000-\u001f]/.test(JSON.stringify(p.graph!.nodes[0]!.n)));
	});
	it("a name made of control characters becomes empty, and an avatar that is not a key is dropped", () => {
		const p = buildShow(blank({ settings: on({ name: "\u0000\u0001 ", avatar: "NOT A KEY" }) }));
		assert.equal(p.name, "");
		assert.equal(p.avatar, "");
	});
	it("the numbers are whole and hoursPerWeek keeps two decimals", () => {
		const p = buildShow(blank({ sessions: [{ id: "s", title: "t", kind: "lesson", days: [{ day: TODAY, minutes: 100, at: 0 }] }] }));
		assert.equal(p.hoursPerWeek, 0.42);
		assert.equal(p.numbers!.hours, 2);
	});
});

// ------------------------------------------------------------------ Review Focus 4

function checkGraph(g: PublicGraph) {
	assert.ok(g.nodes.length <= PUBLIC_GRAPH_NODES_MAX);
	assert.equal(g.w, PUBLIC_GRAPH_W);
	assert.equal(g.h, PUBLIC_GRAPH_H);
	for (const n of g.nodes) {
		assert.ok(Number.isInteger(n.x) && n.x >= 0 && n.x <= g.w, `x ${n.x}`);
		assert.ok(Number.isInteger(n.y) && n.y >= 0 && n.y <= g.h, `y ${n.y}`);
		assert.ok(n.d >= 0 && n.d <= 3);
		assert.ok(n.c >= -1 && n.c < g.labels.length);
	}
	const seen = new Set<string>();
	for (const [a, b] of g.edges) {
		assert.ok(Number.isInteger(a) && Number.isInteger(b) && a >= 0 && b >= 0 && a < g.nodes.length && b < g.nodes.length, `edge ${a},${b}`);
		assert.notEqual(a, b);
		assert.ok(a < b, "undirected: low index first");
		assert.ok(!seen.has(`${a}:${b}`), "no duplicate edge");
		seen.add(`${a}:${b}`);
	}
	for (const l of g.labels) {
		assert.ok(l.x >= 0 && l.x <= g.w && l.y >= 0 && l.y <= g.h, `label ${l.x},${l.y}`);
		assert.ok(l.text.length > 0);
	}
	if (g.nodes.length > 0) assert.equal(g.newest, g.nodes.length - 1);
	else assert.equal(g.newest, null);
}

describe("graph extremes", () => {
	const ideas = (n: number, chat = "c1") =>
		Array.from({ length: n }, (_, i) => node(`n${String(i).padStart(5, "0")}`, `Idea ${i}`, new Date(Date.UTC(2026, 0, 1) + i * 3_600_000).toISOString(), [chat]));
	const chats: ShowChat[] = [{ id: "c1", trackId: "t", sectionKey: "s1" }];
	const tracks = [track(course("t", "Track", [sec("s1", { chapterTitle: "Chapter one" })]))];

	it("0 ideas: no graph", () => {
		const p = buildShow(blank({ graph: { nodes: [], chains: [chain("a", ["x"], "y")] } }));
		assert.ok(!("graph" in p));
		assert.ok(!("numbers" in p));
	});
	it("1 idea: one point in the box, no edges", () => {
		const p = buildShow(blank({ graph: { nodes: ideas(1), chains: [] }, chats, tracks }));
		checkGraph(p.graph!);
		assert.equal(p.graph!.nodes.length, 1);
		assert.equal(p.graph!.edges.length, 0);
		assert.equal(p.graph!.nodes[0]!.d, 0);
		assert.equal(p.graph!.ideas, 1);
	});
	it("2 ideas that are linked", () => {
		const p = buildShow(blank({ graph: { nodes: ideas(2), chains: [chain("a", ["n00000"], "n00001")] }, chats, tracks }));
		checkGraph(p.graph!);
		assert.deepEqual(p.graph!.edges, [[0, 1]]);
		assert.deepEqual(p.graph!.nodes.map((n) => n.d), [1, 1]);
	});
	it("2,000 ideas: at most 400 are drawn, the newest ones, every edge index valid", () => {
		const nodes = ideas(2000);
		const chains = Array.from({ length: 1999 }, (_, i) => chain(`a${i}`, [nodes[i]!.id], nodes[i + 1]!.id));
		const p = buildShow(blank({ graph: { nodes, chains }, chats, tracks }));
		checkGraph(p.graph!);
		assert.equal(p.graph!.nodes.length, 400);
		assert.equal(p.graph!.ideas, 2000);
		assert.equal(p.numbers!.ideas, 2000);
		assert.equal(p.graph!.nodes.at(-1)!.n, "Idea 1999");
		assert.equal(p.graph!.nodes[0]!.n, "Idea 1600");
		assert.equal(p.graph!.edges.length, 399, "the chain of 400 newest ideas");
		assert.deepEqual(p.graph!.labels.map((l) => l.text), ["Chapter one"]);
	});
	it("ideas whose session was deleted get no group; chains to deleted ideas are skipped", () => {
		const nodes = [node("a1", "One", at("2026-10-01"), ["gone"]), node("a2", "Two", at("2026-10-02"), ["src_file"]), node("a3", "Three", at("2026-10-03"))];
		const p = buildShow(blank({ graph: { nodes, chains: [chain("c", ["a1", "missing"], "a2"), chain("d", ["a1"], "also_missing"), chain("e", ["a2"], "a3")] }, chats, tracks }));
		checkGraph(p.graph!);
		assert.equal(p.graph!.labels.length, 0);
		assert.ok(p.graph!.nodes.every((n) => n.c === -1));
		assert.equal(p.graph!.edges.length, 1);
		assert.equal(p.graph!.arguments, 1);
	});
	it("two chains between the same ideas, in either direction, make one edge; a chain onto itself none", () => {
		const nodes = ideas(2);
		const p = buildShow(blank({ graph: { nodes, chains: [chain("a", ["n00000"], "n00001"), chain("b", ["n00001"], "n00000"), chain("c", ["n00000"], "n00000")] }, chats, tracks }));
		assert.deepEqual(p.graph!.edges, [[0, 1]]);
	});
	it("saved positions are used when they cover every idea, scaled into the box", () => {
		const nodes = ideas(3);
		const positions = { n00000: { x: -500, y: 0 }, n00001: { x: 500, y: 0 }, n00002: { x: 0, y: 100 } };
		const p = buildShow(blank({ graph: { nodes, chains: [] }, positions, chats, tracks }));
		checkGraph(p.graph!);
		const xs = p.graph!.nodes.map((n) => n.x);
		assert.deepEqual(xs, [40, 960, 500], "the widest spread fills the box minus the margin");
		assert.deepEqual(p.graph!.nodes.map((n) => n.y), [274, 274, 366]);
	});
	it("saved positions that are not numbers, or that miss an idea, fall back to a layout", () => {
		const nodes = ideas(3);
		for (const positions of [{ n00000: { x: NaN, y: 0 }, n00001: { x: 5, y: 5 }, n00002: { x: 9, y: 9 } }, { n00000: { x: 1, y: 1 } }, {}]) {
			const p = buildShow(blank({ graph: { nodes, chains: [] }, positions: positions as never, chats, tracks }));
			checkGraph(p.graph!);
			assert.equal(p.graph!.nodes.length, 3);
		}
	});
	it("a huge saved position cannot push a point outside the box", () => {
		const nodes = ideas(2);
		const p = buildShow(blank({ graph: { nodes, chains: [] }, positions: { n00000: { x: -1e12, y: 1e12 }, n00001: { x: 1e12, y: -1e12 } }, chats, tracks }));
		checkGraph(p.graph!);
	});
	it("is the same file every time", () => {
		const input = blank({ graph: { nodes: ideas(60), chains: [chain("a", ["n00001", "n00002"], "n00003")] }, chats, tracks });
		assert.deepEqual(buildShow(input), buildShow(input));
	});
	it("chapter groups are numbered in label order, and a label sits above its ideas inside the box", () => {
		const t = course("t2", "Two chapters", [sec("a", { chapter: 1, chapterTitle: "Small" }), sec("b", { chapter: 2, chapterTitle: "Big" })]);
		const cs: ShowChat[] = [{ id: "ca", trackId: "t2", sectionKey: "a" }, { id: "cb", trackId: "t2", sectionKey: "b" }];
		const nodes = [node("x1", "S1", at("2026-01-01"), ["ca"]), ...[1, 2, 3].map((i) => node(`y${i}`, `B${i}`, at(`2026-01-0${i + 1}`), ["cb"])), node("z", "Free", at("2026-02-01"))];
		const p = buildShow(blank({ graph: { nodes, chains: [] }, chats: cs, tracks: [track(t)] }));
		checkGraph(p.graph!);
		assert.deepEqual(p.graph!.labels.map((l) => l.text), ["Big", "Small"]);
		const g = p.graph!;
		for (const [i, n] of g.nodes.entries()) assert.equal(n.c, n.n.startsWith("B") ? 0 : n.n.startsWith("S") ? 1 : -1, `${i}`);
		const bigTop = Math.min(...g.nodes.filter((n) => n.c === 0).map((n) => n.y));
		assert.equal(g.labels[0]!.y, Math.max(0, bigTop - 18));
	});
});

// ------------------------------------------------------------------ Review Focus 6

describe("the days grid", () => {
	it("ends on the learner's day, never after it, and a day with a session after it is dropped", () => {
		const p = buildShow(blank({
			sessions: [{ id: "s", title: "t", kind: "lesson", days: [{ day: "2026-11-14", minutes: 10, at: 0 }, { day: "2026-11-15", minutes: 99, at: 0 }] }],
			activity: new Map([["2026-11-16", 4]]),
		}));
		assert.equal(p.builtOn, "2026-11-14");
		assert.deepEqual(p.days, [{ day: "2026-11-14", level: 1 }]);
		assert.ok(!("numbers" in p), "ten minutes is less than an hour, and there is nothing else to count");
	});
	it("the day the learner is on is last even when the server's own day is already the next one", () => {
		// 23:30 on the 14th in New York is the 15th in UTC: the builder only ever sees the learner's day.
		const p = buildShow(blank({ today: "2026-11-14", activity: new Map([["2026-11-14", 1], ["2026-11-13", 1]]) }));
		assert.equal(p.days!.at(-1)!.day, "2026-11-14");
	});
	it("covers 371 days: day 371 back is in, day 372 back is out", () => {
		const p = buildShow(blank({ today: "2026-11-14", activity: new Map([["2025-11-09", 1], ["2025-11-08", 1]]) }));
		// 2026-11-14 minus 370 days is 2025-11-09.
		assert.deepEqual(p.days!.map((d) => d.day), ["2025-11-09"]);
	});
	it("levels follow study time: 0 minutes of other study is 1, then 20, 45, 90", () => {
		const day = (d: string, minutes: number) => ({ id: d, title: "t", kind: "lesson" as const, days: [{ day: d, minutes, at: 0 }] });
		const p = buildShow(blank({ sessions: [day("2026-11-10", 5), day("2026-11-11", 20), day("2026-11-12", 45), day("2026-11-13", 90)], activity: new Map([["2026-11-09", 2]]) }));
		assert.deepEqual(p.days!.map((d) => [d.day, d.level]), [["2026-11-09", 1], ["2026-11-10", 1], ["2026-11-11", 2], ["2026-11-12", 3], ["2026-11-13", 4]]);
	});
	it("minutes of several sessions on one day add up", () => {
		const s = (id: string) => ({ id, title: "t", kind: "lesson" as const, days: [{ day: "2026-11-13", minutes: 30, at: 0 }] });
		assert.equal(buildShow(blank({ sessions: [s("a"), s("b")] })).days![0]!.level, 3);
	});
	it("days off, or nothing studied, leaves the key out", () => {
		assert.ok(!("days" in buildShow(blank())));
		assert.ok(!("days" in buildShow(fullInput({ settings: on({ hide: ["days"] }) }))));
	});
});

// ------------------------------------------------------------------ the file as a whole

describe("a full file", () => {
	it("has exactly the named keys", () => {
		const p = buildShow(fullInput());
		assert.deepEqual(keys(p), FULL_KEYS);
		assert.deepEqual(keys(p.numbers!), ["finished", "ideas", "papers", "problems", "sessions", "hours"].sort());
		assert.deepEqual(keys(p.now!), ["also", "at", "cover", "done", "lastStudiedOn", "title", "total"]);
		assert.deepEqual(keys(p.now!.also!), ["done", "title", "total"]);
		assert.deepEqual(keys(p.shelf![0]!), ["area", "cover", "done", "finishedOn", "hours", "lastActiveOn", "level", "slug", "title", "total", "unit"]);
		assert.deepEqual(keys(p.graph!), ["arguments", "edges", "h", "ideas", "labels", "newest", "nodes", "w"]);
		assert.deepEqual(keys(p.graph!.nodes[0]!), ["c", "d", "n", "x", "y"]);
		assert.deepEqual(keys(p.graph!.labels[0]!), ["text", "x", "y"]);
		assert.deepEqual(keys(p.argument!), ["conclusion", "premises"]);
		assert.deepEqual(keys(p.takeaways![0]!), ["on", "section", "text", "track"]);
		assert.deepEqual(keys(p.problems!), ["again", "items", "solved"]);
		assert.deepEqual(keys(p.problems!.items[0]!), ["again", "on", "title", "track"]);
		assert.deepEqual(keys(p.papers!), ["items", "total"]);
		assert.deepEqual(keys(p.papers!.items[0]!), ["by", "on", "title"]);
		assert.deepEqual(keys(p.authored![0]!), ["cover", "description", "hours", "learners", "sections", "title"]);
		assert.deepEqual(keys(p.lately![0]!), ["big", "day", "sub", "title"]);
		assert.deepEqual(keys(p.days![0]!), ["day", "level"]);
	});
	it("publishes no ids and nothing that was not named", () => {
		const text = JSON.stringify(buildShow(fullInput()));
		for (const secret of [...Object.values(IDS), "chat_", "n_secret", "arg_", "os-1", "os-2", "dl-1", "m_paper", "m_book", "trk_", "@example.com"]) assert.ok(!text.includes(secret), secret);
	});
	it("a field added to the input later does not ride along", () => {
		const input = fullInput() as ShowInput & { secret?: string };
		input.secret = "leak-me";
		(input.tracks[0]!.view as unknown as Record<string, unknown>).privateNote = "leak-me";
		(input.chats[0] as unknown as Record<string, unknown>).title = "leak-me";
		(input.graph.nodes[0] as unknown as Record<string, unknown>).extra = "leak-me";
		assert.ok(!JSON.stringify(buildShow(input)).includes("leak-me"));
	});
	for (const block of PROFILE_BLOCKS) {
		it(`switching "${block}" off removes exactly ${BLOCK_KEYS[block].join(" and ")}`, () => {
			const p = buildShow(fullInput({ settings: { ...fullInput().settings, hide: [block] } }));
			assert.deepEqual(keys(p), FULL_KEYS.filter((k) => !BLOCK_KEYS[block].includes(k)));
		});
	}
	it("the header always holds the name, bio, picture, links, since and hours", () => {
		const p = buildShow(fullInput());
		assert.equal(p.name, "Maya Okafor");
		assert.equal(p.bio, "Backend engineer.");
		assert.equal(p.avatar, "abc123xyz0");
		assert.deepEqual(p.links, ["https://github.com/mayaok"]);
		assert.equal(p.since, "2026-01");
		assert.equal(p.hoursPerWeek, 0.44);
	});
});

describe("the numbers", () => {
	it("count what they say, with hidden tracks out of what and in of how much", () => {
		const p = buildShow(fullInput());
		assert.deepEqual(p.numbers, { ideas: 6, sessions: 5, hours: 2, problems: 2, papers: 1, finished: 1 });
	});
	it("an imported tick on a problem is not a solve", () => {
		const t = course("t", "T", [fin("p1", "2026-11-13", { kind: "problem" }), sec("p2", { kind: "problem", done: true, imported: true, worked: false })]);
		const p = buildShow(blank({ tracks: [track(t)] }));
		assert.equal(p.numbers!.problems, 1);
		assert.equal(p.problems!.solved, 1);
	});
	it("only hours in the last 365 days count", () => {
		const p = buildShow(blank({ sessions: [{ id: "s", title: "t", kind: "lesson", days: [{ day: "2025-11-15", minutes: 120, at: 0 }, { day: "2025-11-14", minutes: 600, at: 0 }] }] }));
		assert.equal(p.numbers!.hours, 2);
	});
	it("a track with nothing ticked is not finished", () => {
		const p = buildShow(blank({ tracks: [track(course("t", "T", [sec("a")]))] }));
		assert.ok(!("numbers" in p));
	});
});

describe("now and the shelf", () => {
	it("now is the visible track studied most recently, at its next section, with the next one studied in 30 days beside it", () => {
		const p = buildShow(fullInput());
		assert.deepEqual(p.now, {
			title: "Operating systems", cover: "cover-os", at: "Section os-3: Queues", done: 2, total: 4, lastStudiedOn: "2026-11-14",
			also: { title: "Deep learning", done: 3, total: 4 },
		});
	});
	it("a track last studied more than 30 days ago is not `also`; a finished track shows its last section", () => {
		const a = course("a", "Alpha", [fin("a1", "2026-10-01"), fin("a2", "2026-10-01", { title: "Last one" })]);
		const b = course("b", "Beta", [sec("b1")]);
		const p = buildShow(blank({ tracks: [track(a, { lastActiveOn: "2026-11-13" }), track(b, { lastActiveOn: "2026-10-01" })] }));
		assert.equal(p.now!.title, "Alpha");
		assert.equal(p.now!.at, "Section a2: Last one");
		assert.ok(!("also" in p.now!));
	});
	it("a track never studied is on the shelf but never `now`", () => {
		const p = buildShow(blank({ tracks: [track(course("a", "Alpha", [sec("a1")]))] }));
		assert.ok(!("now" in p));
		assert.equal(p.shelf![0]!.lastActiveOn, null);
	});
	it("in-progress first by latest activity, then finished by finish day, at most 12", () => {
		const p = buildShow(fullInput());
		assert.deepEqual(p.shelf!.map((b) => b.title), ["Operating systems", "Deep learning", "Linear algebra"]);
		assert.deepEqual(p.shelf![0], { title: "Operating systems", cover: "cover-os", area: "Computer systems", level: "Advanced", slug: "os-three-pieces", done: 2, total: 4, unit: "section", lastActiveOn: "2026-11-14", finishedOn: null, hours: 2 });
		assert.equal(p.shelf![2]!.finishedOn, "2026-11-09");
		assert.equal(p.shelf![2]!.area, "Maths");
		assert.ok(!("level" in p.shelf![2]!) && !("slug" in p.shelf![2]!));
		const many = Array.from({ length: 20 }, (_, i) => track(course(`m${i}`, `Track ${i}`, [sec("a")]), { lastActiveOn: `2026-11-${String(i + 1).padStart(2, "0")}` }));
		const q = buildShow(blank({ tracks: many }));
		assert.equal(q.shelf!.length, 12);
		assert.equal(q.shelf![0]!.title, "Track 19");
	});
	it("a practice track counts problems", () => {
		const t = course("p", "Drills", [fin("1", "2026-11-13", { kind: "problem" }), sec("2", { kind: "problem" })]);
		assert.equal(buildShow(blank({ tracks: [track(t)] })).shelf![0]!.unit, "problem");
	});
	it("`lastStudiedOn` is a day, never a time", () => {
		const p = buildShow(fullInput({ tracks: fullInput().tracks.map((t) => ({ ...t, lastActiveOn: t.lastActiveOn ? `${t.lastActiveOn}T22:41:09.000Z` : null })) }));
		assert.equal(p.now!.lastStudiedOn, "2026-11-14");
		assert.equal(p.shelf![0]!.lastActiveOn, "2026-11-14");
	});
});

describe("what I know", () => {
	it("areas: by the track's area, else its title; sessions outside a track under the app's name; most first, at most 5", () => {
		const p = buildShow(fullInput());
		assert.deepEqual(p.areas, [{ name: "Computer systems", ideas: 3 }, { name: "Off track", ideas: 2 }, { name: "Deep learning", ideas: 1 }]);
		const tracks = Array.from({ length: 8 }, (_, i) => track(course(`t${i}`, `Track ${i}`, [sec("s")])));
		const chats = tracks.map((t, i): ShowChat => ({ id: `c${i}`, trackId: t.view.id, sectionKey: "s" }));
		const nodes = chats.map((c, i) => node(`n${i}`, `I${i}`, at("2026-11-01"), [c.id]));
		assert.equal(buildShow(blank({ tracks, chats, graph: { nodes, chains: [] } })).areas!.length, 5);
	});
	it("topics: chapters with a finished section, most finished first, at most 8, hidden tracks left out", () => {
		const p = buildShow(fullInput());
		assert.deepEqual(p.topics, ["Locks", "Practice", "Vectors", "Papers"]);
		const t = course("t", "T", Array.from({ length: 12 }, (_, i) => fin(`s${i}`, "2026-11-01", { chapter: i + 1, chapterTitle: `Ch ${String(i).padStart(2, "0")}` })));
		assert.equal(buildShow(blank({ tracks: [track(t)] })).topics!.length, 8);
	});
	it("a track with no chapter title names its topics after itself", () => {
		const t = course("t", "My track", [fin("a", "2026-11-01", { chapter: 0, chapterTitle: "" })]);
		assert.deepEqual(buildShow(blank({ tracks: [track(t)] })).topics, ["My track"]);
	});
	it("argument: only the chosen one, only when every idea in it is visible, with statements", () => {
		const p = buildShow(fullInput());
		assert.deepEqual(p.argument, {
			premises: ["A context switch saves the registers.", "Processes have separate address spaces."],
			conclusion: "Switching processes flushes the TLB.",
		});
		assert.ok(!("argument" in buildShow(fullInput({ settings: { ...fullInput().settings, argumentId: null } }))));
		assert.ok(!("argument" in buildShow(fullInput({ settings: { ...fullInput().settings, argumentId: "arg_hidden" } }))), "has a hidden idea in it");
		assert.ok(!("argument" in buildShow(fullInput({ settings: { ...fullInput().settings, argumentId: "arg_dangling" } }))), "points at a deleted idea");
		assert.ok(!("argument" in buildShow(fullInput({ settings: { ...fullInput().settings, argumentId: "arg_nope" } }))));
	});
	it("statements are published nowhere else", () => {
		const p = buildShow(fullInput({ settings: { ...fullInput().settings, argumentId: null } }));
		assert.ok(!JSON.stringify(p).includes("A context switch saves"));
	});
});

describe("in their own words, problems, papers, tracks they wrote", () => {
	it("takeaways: only the shared ones, newest first, with the track, at most 10", () => {
		const p = buildShow(fullInput());
		assert.deepEqual(p.takeaways, [{ text: "A lock is only as good as its instruction.", section: "Test and set", track: "Operating systems", on: "2026-11-14" }]);
		const t = course("t", "T", Array.from({ length: 14 }, (_, i) => fin(`s${i}`, "2026-11-01", { takeaway: `Note ${i}`, takeawayAt: at(`2026-11-${String(i + 1).padStart(2, "0")}`) })));
		const q = buildShow(blank({ tracks: [track(t)], settings: on({ sharedTakeaways: t.chapters[0]!.sections.map((s) => `t:${s.id}`) }) }));
		assert.equal(q.takeaways!.length, 10);
		assert.equal(q.takeaways![0]!.text, "Note 13");
	});
	it("problems: the five most recent, `again` when a later review was answered from memory", () => {
		const p = buildShow(fullInput());
		assert.deepEqual(p.problems, {
			items: [
				{ title: "Backprop by hand", track: "Deep learning", on: "2026-11-12", again: true },
				{ title: "A cycle in a graph", track: "Deep learning", on: "2026-11-10", again: false },
			],
			solved: 2,
			again: 1,
		});
		const t = course("t", "T", Array.from({ length: 8 }, (_, i) => fin(`p${i}`, `2026-11-0${i + 1}`, { kind: "problem" })));
		const q = buildShow(blank({ tracks: [track(t)] }));
		assert.equal(q.problems!.items.length, 5);
		assert.equal(q.problems!.solved, 8);
	});
	it("papers: finished sections whose material is a paper, with the author", () => {
		const p = buildShow(fullInput());
		assert.deepEqual(p.papers, { items: [{ title: "Attention Is All You Need", by: "Vaswani and others, 2017", on: "2026-11-03" }], total: 1 });
	});
	it("authored: the named fields only, learners counted by the API", () => {
		const p = buildShow(fullInput());
		assert.deepEqual(p.authored, [{ title: "Raft, from the paper up", description: "The Raft paper in reading order.", cover: "cover-raft", sections: 14, hours: 9, learners: 34 }]);
	});
});

describe("lately", () => {
	const lessons = (id: string, days: string[]) => course(id, `Track ${id}`, days.map((d, i) => fin(`${id}${i}`, d, { title: `Lesson ${d}-${i}` })).concat([sec("open")]));

	it("holds the last 30 days, newest first; big rows are kept ahead of older small ones", () => {
		const p = buildShow(fullInput());
		assert.deepEqual(p.lately, [
			{ day: "2026-11-14", title: "Finished Test and set", sub: "Operating systems", big: false },
			{ day: "2026-11-13", title: "Finished Spinlocks", sub: "Operating systems", big: false },
			{ day: "2026-11-12", title: "Solved Backprop by hand", sub: "Deep learning", big: false },
			{ day: "2026-11-10", title: "Solved A cycle in a graph", sub: "Deep learning", big: false },
			{ day: "2026-11-09", title: "Finished the track Linear algebra", sub: "2 sections", big: true },
			{ day: "2026-11-09", title: "Finished Tla-1", sub: "Linear algebra", big: false },
			{ day: "2026-11-09", title: "Finished Tla-2", sub: "Linear algebra", big: false },
			{ day: "2026-11-02", title: "Published Raft, from the paper up", sub: "Added to the community catalogue", big: true },
		]);
	});
	it("a paper reads as 'Read ...'", () => {
		const p = buildShow(fullInput({ authored: [] }));
		assert.ok(p.lately!.some((r) => r.title === "Read Attention Is All You Need" && r.sub === "Deep learning"));
	});
	it("shows at most 3 'Finished' rows for one day", () => {
		const t = lessons("a", ["2026-11-13", "2026-11-13", "2026-11-13", "2026-11-13", "2026-11-13"]);
		const p = buildShow(blank({ tracks: [track(t)] }));
		assert.equal(p.lately!.length, 3);
	});
	it("takes at most 8 rows, newest first", () => {
		const days = Array.from({ length: 12 }, (_, i) => `2026-11-${String(i + 1).padStart(2, "0")}`);
		const p = buildShow(blank({ tracks: [track(lessons("a", days))] }));
		assert.equal(p.lately!.length, 8);
		assert.deepEqual(p.lately!.map((r) => r.day), days.slice(4).reverse());
	});
	it("the window is the last 30 days: the 30th day back is in, the 31st is out", () => {
		const p = buildShow(blank({ tracks: [track(lessons("a", ["2026-10-15", "2026-10-16"]))] }));
		assert.deepEqual(p.lately!.map((r) => r.day), ["2026-10-16"]);
	});
	it("a big row is kept even when eight newer rows exist", () => {
		const recent = Array.from({ length: 8 }, (_, i) => `2026-11-${String(i + 6).padStart(2, "0")}`);
		const p = buildShow(blank({ tracks: [track(lessons("a", recent))], authored: [{ title: "Old", description: "", cover: "c", sections: 1, hours: 1, learners: 0, approvedOn: "2026-10-20" }] }));
		assert.equal(p.lately!.length, 8);
		assert.ok(p.lately!.some((r) => r.big && r.title === "Published Old"));
	});
	it("the graph passing 50 ideas is a big row naming the 50th", () => {
		const nodes = Array.from({ length: 120 }, (_, i) => node(`n${String(i).padStart(3, "0")}`, `Idea ${i + 1}`, new Date(Date.UTC(2026, 10, 1) + i * 3 * 3_600_000).toISOString()));
		const p = buildShow(blank({ graph: { nodes, chains: [] } }));
		const rows = p.lately!.filter((r) => r.big);
		assert.deepEqual(rows.map((r) => [r.title, r.sub]), [["100 ideas in the graph", "The 100th was Idea 100"], ["50 ideas in the graph", "The 50th was Idea 50"]]);
	});
	it("ideas from a hidden track do not count toward a milestone", () => {
		const hid = course("h", "H", [sec("s")]);
		const nodes = Array.from({ length: 50 }, (_, i) => node(`n${i}`, `Idea ${i}`, new Date(Date.UTC(2026, 10, 1, i)).toISOString(), ["ch"]));
		const p = buildShow(blank({ settings: on({ hiddenTracks: ["h"] }), tracks: [track(hid)], chats: [{ id: "ch", trackId: "h", sectionKey: "s" }], graph: { nodes, chains: [] } }));
		assert.ok(!("lately" in p));
	});
	it("a finished track is a big row only when it was finished in the window", () => {
		const t = course("a", "Old", [fin("a1", "2026-08-01")]);
		assert.ok(!("lately" in buildShow(blank({ tracks: [track(t)] }))));
	});
	it("nothing after today is shown", () => {
		const t = course("a", "Future", [fin("a1", "2026-11-15")]);
		assert.ok(!("lately" in buildShow(blank({ tracks: [track(t)] }))));
	});
});

// What the demo learner's real data showed that the fixtures had not.
describe("real data", () => {
	it("a learner's own note is kept whole up to 500 characters, never cut mid-sentence at 200", () => {
		const note = "word ".repeat(80).trim();
		const t = course("t", "T", [fin("s", "2026-11-10", { takeaway: note, takeawayAt: at("2026-11-10") })]);
		assert.equal(buildShow(blank({ tracks: [track(t)], settings: on({ sharedTakeaways: ["t:s"] }) })).takeaways![0]!.text, note);
		const huge = course("t", "T", [fin("s", "2026-11-10", { takeaway: "x".repeat(700), takeawayAt: at("2026-11-10") })]);
		assert.equal(Array.from(buildShow(blank({ tracks: [track(huge)], settings: on({ sharedTakeaways: ["t:s"] }) })).takeaways![0]!.text).length, 500);
	});
	it("front matter is not a topic, and its ideas are labelled with the track, not 'Front matter'", () => {
		const t = course("trk", "My track", [fin("0.1", "2026-11-01", { chapter: 0, chapterTitle: "Front matter" }), fin("1.1", "2026-11-02", { chapter: 1, chapterTitle: "The language" })]);
		const p = buildShow(blank({
			tracks: [track(t)],
			chats: [{ id: "c0", trackId: "trk", sectionKey: "0.1" }, { id: "c1", trackId: "trk", sectionKey: "1.1" }],
			graph: { nodes: [node("n0", "Why read slowly", at("2026-11-01"), ["c0"]), node("n1", "Binding", at("2026-11-02"), ["c1"])], chains: [] },
		}));
		assert.deepEqual(p.topics, ["The language"]);
		assert.deepEqual(p.graph!.labels.map((l) => l.text).sort(), ["My track", "The language"]);
	});
});

// The learner picks what their header sits on, in their profile settings.
describe("the header background", () => {
	it("is left out while it is the plain page, and published once the learner picks another", () => {
		assert.ok(!("backdrop" in buildShow(blank())));
		assert.ok(!("backdrop" in buildShow(blank({ settings: on({ backdrop: "plain" }) }))));
		for (const b of ["paper", "sky", "glass"] as const) assert.equal(buildShow(blank({ settings: on({ backdrop: b }) })).backdrop, b);
	});
	it("an unknown value is never published", () => {
		assert.ok(!("backdrop" in buildShow(blank({ settings: on({ backdrop: "neon" as never }) }))));
	});
});

