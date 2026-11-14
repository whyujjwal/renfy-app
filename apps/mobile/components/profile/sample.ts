/**
 * Copied from the web's components/profile/sample.ts, so the phone preview draws the same learners.
 * Made-up learners for looking at the profile design without data: `/dev/profile` draws them and the
 * tests read them. Maya Okafor is the person in the approved mockup. Everything is deterministic, so
 * the picture is the same every time.
 */
import type { PublicGraph, PublicProfile } from "@renfy/core/profile";
import { PUBLIC_GRAPH_H, PUBLIC_GRAPH_W } from "@renfy/core/profile";

const DAY = 86_400_000;
const utc = (y: number, m: number, d: number): number => Date.UTC(y, m - 1, d);
const iso = (t: number): string => new Date(t).toISOString().slice(0, 10);

/** A small seeded random number generator (mulberry32). */
function rng(seed: number): () => number {
	return () => {
		seed |= 0;
		seed = (seed + 0x6d2b79f5) | 0;
		let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

const TODAY = "2026-11-14";

/** A year of studied days: busier on weekdays, a fortnight away in summer, a thin week in April. */
function studiedDays(): NonNullable<PublicProfile["days"]> {
	const today = utc(2026, 11, 14);
	const began = utc(2026, 1, 12);
	const r = rng(41);
	const out: NonNullable<PublicProfile["days"]> = [];
	for (let t = began; t <= today; t += DAY) {
		const weekday = new Date(t).getUTCDay();
		const age = (t - began) / (today - began);
		let p = [0.3, 0.6, 0.66, 0.6, 0.62, 0.4, 0.46][weekday]! * (0.72 + 0.4 * age);
		if (t >= utc(2026, 7, 20) && t <= utc(2026, 8, 2)) p = 0;
		if (t >= utc(2026, 4, 6) && t <= utc(2026, 4, 12)) p = 0.1;
		const hit = r() < p;
		const x = r();
		if (t === today) out.push({ day: iso(t), level: 3 });
		else if (hit) out.push({ day: iso(t), level: x < 0.3 ? 1 : x < 0.62 ? 2 : x < 0.88 ? 3 : 4 });
	}
	return out;
}

interface Cluster {
	name: string;
	x: number;
	y: number;
	n: number;
	r: number;
	top: string;
	ideas: string[];
}

/** The six sessions' worth of ideas the sample graph draws, in the 1000 by 640 box. */
const CLUSTERS: Cluster[] = [
	{ name: "Scheduling", x: 187, y: 204, n: 38, r: 110, top: "Context switch", ideas: ["Time slice", "Run queue", "Round robin", "Priority inversion", "Preemption", "Turnaround time", "Response time", "Multilevel feedback queue", "Lottery scheduling", "Convoy effect", "Shortest job first", "Interrupt"] },
	{ name: "Virtual memory", x: 446, y: 384, n: 48, r: 128, top: "Page table walk", ideas: ["Address space", "Page fault", "Translation lookaside buffer", "Demand paging", "Page replacement", "Working set", "Copy on write", "Segmentation", "Swap", "Thrashing", "Multi-level page table", "Huge pages"] },
	{ name: "Concurrency", x: 741, y: 215, n: 42, r: 118, top: "Mutual exclusion", ideas: ["Test-and-set", "Spin lock", "Condition variable", "Semaphore", "Deadlock", "Monitor", "Reader-writer lock", "Atomic instruction", "Memory barrier", "Race condition", "Critical section", "Futex"] },
	{ name: "Linear maps", x: 173, y: 487, n: 27, r: 88, top: "Change of basis", ideas: ["Eigenvector", "Null space", "Rank", "Basis", "Span", "Diagonalisation", "Determinant", "Orthogonality", "Projection", "Kernel", "Linear independence", "Matrix inverse"] },
	{ name: "Attention", x: 811, y: 507, n: 30, r: 94, top: "Self-attention", ideas: ["Softmax", "Query and key", "Positional encoding", "Multi-head attention", "Residual connection", "Layer normalisation", "Masking", "Embedding", "Cross-attention", "Feed-forward block", "Dot product scaling", "Beam search"] },
	{ name: "Procedures", x: 465, y: 125, n: 27, r: 78, top: "Lexical scope", ideas: ["Closure", "Higher-order procedure", "Recursion", "Tail call", "Environment model", "Substitution model", "Streams", "Evaluation order", "Accumulator", "Fixed point"] },
];

/** Cluster pairs a line is drawn between, so the groups are joined. */
const BRIDGES: [number, number][] = [[0, 1], [1, 2], [0, 5], [5, 2], [1, 3], [2, 4], [1, 4], [0, 3]];

function sampleGraph(): PublicGraph {
	const r = rng(7);
	type N = { x: number; y: number; c: number; deg: number; n: string };
	const all: N[] = [];
	const groups: N[][] = [];
	const edges: [N, N][] = [];
	const has = (a: N, b: N) => edges.some(([p, q]) => (p === a && q === b) || (p === b && q === a));
	const link = (a: N, b: N) => {
		if (a === b || has(a, b)) return;
		edges.push([a, b]);
		a.deg++;
		b.deg++;
	};
	CLUSTERS.forEach((c, ci) => {
		const mine: N[] = [];
		for (let tries = 0; mine.length < c.n && tries < 6000; tries++) {
			const ang = r() * Math.PI * 2;
			const rad = Math.sqrt(r()) * c.r;
			const x = c.x + Math.cos(ang) * rad * 1.12;
			const y = c.y + Math.sin(ang) * rad * 0.9;
			if (x < 40 || x > PUBLIC_GRAPH_W - 40 || y < 70 || y > PUBLIC_GRAPH_H - 40) continue;
			if (mine.every((o) => Math.hypot(o.x - x, o.y - y) > 20)) mine.push({ x, y, c: ci, deg: 0, n: "" });
		}
		mine.forEach((n, i) => {
			const near = mine
				.filter((o) => o !== n)
				.map((o) => ({ o, d: Math.hypot(o.x - n.x, o.y - n.y) }))
				.sort((p, q) => p.d - q.d);
			const k = r() < 0.5 ? 1 : 2;
			for (let e = 0; e < k && e < near.length; e++) link(n, near[e]!.o);
			void i;
		});
		groups.push(mine);
		all.push(...mine);
	});
	BRIDGES.forEach(([a, b]) => {
		let best: { p: N; q: N; d: number } | null = null;
		for (const p of groups[a]!) for (const q of groups[b]!) {
			const d = Math.hypot(p.x - q.x, p.y - q.y);
			if (!best || d < best.d) best = { p, q, d };
		}
		if (best) link(best.p, best.q);
	});
	// Names: the most linked idea of each group carries the group's top idea, the rest come from its list.
	groups.forEach((g, ci) => {
		const c = CLUSTERS[ci]!;
		const top = [...g].sort((p, q) => q.deg - p.deg)[0]!;
		let k = 0;
		for (const n of g) n.n = n === top ? c.top : k < c.ideas.length ? c.ideas[k++]! : `${c.ideas[k++ % c.ideas.length]!} (${Math.ceil(k / c.ideas.length)})`;
	});
	// The newest idea: the least linked one in Concurrency, learned in the latest session.
	const newest = [...groups[2]!].sort((p, q) => p.deg - q.deg)[0]!;
	newest.n = "Test-and-set";
	const index = new Map(all.map((n, i) => [n, i] as const));
	return {
		w: PUBLIC_GRAPH_W,
		h: PUBLIC_GRAPH_H,
		nodes: all.map((n) => ({ x: Math.round(n.x), y: Math.round(n.y), d: Math.min(3, n.deg), n: n.n, c: n.c })),
		edges: edges.map(([a, b]) => [index.get(a)!, index.get(b)!] as [number, number]),
		labels: groups.map((g, ci) => ({ text: CLUSTERS[ci]!.name, x: Math.round(CLUSTERS[ci]!.x), y: Math.max(22, Math.round(Math.min(...g.map((n) => n.y)) - 18)) })),
		ideas: all.length,
		arguments: 71,
		newest: index.get(newest)!,
	};
}

const GRAPH = sampleGraph();

/** The mockup's learner, with every block filled. */
export const SAMPLE_PROFILE: PublicProfile = {
	version: 2,
	builtOn: TODAY,
	name: "Maya Okafor",
	bio: "Backend engineer. Working through operating systems and the deep learning papers, one chapter at a time.",
	avatar: "m4y4ok4f0r",
	links: ["https://github.com/mayaok", "https://maya.dev"],
	since: "2026-01",
	hoursPerWeek: 4,
	now: {
		title: "Operating Systems: Three Easy Pieces",
		cover: "ostep",
		at: "Chapter 28: Locks",
		done: 31,
		total: 51,
		lastStudiedOn: TODAY,
		also: { title: "Deep learning, paper by paper", done: 11, total: 24 },
	},
	numbers: { ideas: GRAPH.ideas, sessions: 96, hours: 131, problems: 47, papers: 11, finished: 2 },
	days: studiedDays(),
	shelf: [
		{ title: "Operating Systems: Three Easy Pieces", cover: "ostep", area: "Systems", level: "Advanced", slug: "ostep", done: 31, total: 51, unit: "section", lastActiveOn: TODAY, finishedOn: null, hours: 60 },
		{ title: "Deep learning, paper by paper", cover: "dlpapers", area: "Machine learning", level: "Advanced", slug: "dlpapers", done: 11, total: 24, unit: "section", lastActiveOn: "2026-11-12", finishedOn: null, hours: 40 },
		{ title: "Distributed systems", cover: "distsys", area: "Systems", level: "Advanced", slug: "distsys", done: 2, total: 38, unit: "section", lastActiveOn: "2026-11-07", finishedOn: null, hours: 55 },
		{ title: "A First Course in Linear Algebra", cover: "fcla", area: "Maths", level: "Intermediate", slug: "fcla", done: 22, total: 22, unit: "section", lastActiveOn: "2026-11-09", finishedOn: "2026-11-09", hours: 31 },
		{ title: "Structure and Interpretation of Computer Programs", cover: "sicp", area: "Theory", level: "Intermediate", slug: "sicp", done: 34, total: 34, unit: "section", lastActiveOn: "2026-08-02", finishedOn: "2026-08-02", hours: 52 },
	],
	graph: GRAPH,
	areas: [
		{ name: "Systems", ideas: 96 },
		{ name: "Theory", ideas: 58 },
		{ name: "Maths", ideas: 41 },
		{ name: "ML", ideas: 17 },
	],
	topics: ["Scheduling", "Virtual memory", "Paging", "Recursion and iteration", "Eigenvectors", "Higher-order procedures", "Locks"],
	argument: {
		premises: ["A context switch has to save and restore the registers.", "Processes have separate address spaces, so the cached translations go stale."],
		conclusion: "Switching between processes costs more than switching between threads of one process.",
	},
	takeaways: [
		{ text: "A lock is only as good as the instruction under it. Test-and-set works because the hardware does the read and the write as one step; everything above it is a policy for who waits and how.", section: "Locks", track: "Operating Systems", on: TODAY },
		{ text: "Attention is a lookup where every key answers at once, weighted by how well it matches. The model never loops over the sentence, which is why it trains in parallel.", section: "Attention Is All You Need", track: "Deep learning, paper by paper", on: "2026-11-03" },
		{ text: "An eigenvector is a direction the map does not turn. Finding them means finding the axes along which the matrix is just scaling, so the hard matrix becomes an easy one.", section: "Eigenvalues and eigenvectors", track: "Linear Algebra", on: "2026-10-24" },
	],
	problems: {
		items: [
			{ title: "Reader-writer lock without writer starvation", track: "Operating Systems", on: "2026-11-13", again: false },
			{ title: "Implement an LRU cache", track: "Data structures", on: "2026-10-12", again: true },
			{ title: "Detect a cycle in a wait-for graph", track: "Operating Systems", on: "2026-10-10", again: true },
			{ title: "Backpropagation through two layers, by hand", track: "Deep learning, paper by paper", on: "2026-10-09", again: false },
		],
		solved: 47,
		again: 29,
	},
	papers: {
		items: [
			{ title: "Attention Is All You Need", by: "Vaswani and others, 2017", on: "2026-11-03" },
			{ title: "Deep Residual Learning for Image Recognition", by: "He and others, 2015", on: "2026-10-21" },
			{ title: "Adam: A Method for Stochastic Optimization", by: "Kingma and Ba, 2014", on: "2026-10-09" },
			{ title: "Dropout: A Simple Way to Prevent Neural Networks from Overfitting", by: "Srivastava and others, 2014", on: "2026-09-28" },
		],
		total: 11,
	},
	authored: [
		{ title: "Raft, from the paper up", description: "The Raft paper in reading order, with the leader election and log repair exercises from the MIT labs between the sections.", cover: "~raft", sections: 14, hours: 9, learners: 34 },
	],
	note: {
		paragraphs: [
			"Maya can explain how an operating system shares one processor among many programs, and why a scheduler has to trade a fast response against finishing work soon. She walks a page table by hand and can say exactly where a missed translation costs time.",
			"Still building: lock-free structures. She can state the ABA problem, and has not yet written code that avoids it.",
		],
		sessions: 96,
		on: "2026-11-12",
	},
	lately: [
		{ day: TODAY, title: "Finished Locks", sub: "Operating Systems · 6 new ideas", big: false },
		{ day: "2026-11-13", title: "Solved Reader-writer lock without writer starvation", sub: "Operating Systems", big: false },
		{ day: "2026-11-09", title: "Finished the track A First Course in Linear Algebra", sub: "22 sections", big: true },
		{ day: "2026-11-03", title: "Read Attention Is All You Need", sub: "Deep learning, paper by paper", big: false },
		{ day: "2026-11-02", title: "Raft, from the paper up was added to the community catalogue", sub: "Added to the community catalogue", big: true },
		{ day: "2026-10-28", title: "200 ideas in the graph", sub: "The 200th was Translation lookaside buffer", big: true },
	],
};

/** A learner a few days in: one track, a few days, no graph yet. */
export const SPARSE_SAMPLE: PublicProfile = {
	version: 2,
	builtOn: TODAY,
	name: "Noor Haddad",
	bio: "",
	avatar: "n00rh4dd4d",
	links: [],
	since: "2026-11",
	hoursPerWeek: 2,
	now: { title: "A First Course in Linear Algebra", cover: "fcla", at: "Vector spaces", done: 3, total: 22, lastStudiedOn: "2026-11-13" },
	numbers: { ideas: 0, sessions: 4, hours: 3, problems: 0, papers: 0, finished: 0 },
	days: [
		{ day: "2026-11-10", level: 1 },
		{ day: "2026-11-12", level: 2 },
		{ day: "2026-11-13", level: 2 },
	],
	shelf: [{ title: "A First Course in Linear Algebra", cover: "fcla", area: "Maths", level: "Intermediate", slug: "fcla", done: 3, total: 22, unit: "section", lastActiveOn: "2026-11-13", finishedOn: null, hours: 31 }],
	lately: [{ day: "2026-11-13", title: "Finished Systems of equations", sub: "A First Course in Linear Algebra", big: false }],
};

/** A learner with nothing to show yet, or everything switched off: only the header. */
export const EMPTY_SAMPLE: PublicProfile = {
	version: 2,
	builtOn: TODAY,
	name: "Sam Rivera",
	bio: "",
	avatar: "s4mr1v3r4x",
	links: [],
	since: "2026-11",
	hoursPerWeek: null,
};
