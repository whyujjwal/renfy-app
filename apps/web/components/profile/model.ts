import type { PublicGraph, PublicProfile } from "@renfy/core/profile";

/** What the profile sections draw: the public file, version 2. */
export type ProfileData = PublicProfile;

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const MONTHS_SHORT = MONTHS.map((m) => m.slice(0, 3));

const NUMBER = new Intl.NumberFormat("en-US");
/** 1234 -> "1,234", the same on the server and in the browser. */
export const num = (n: number): string => NUMBER.format(Number.isFinite(n) ? n : 0);

/** "one idea", "2 ideas": the number and the right form of the word. */
export function count(n: number, one: string, many: string = `${one}s`): string {
	return `${num(n)} ${n === 1 ? one : many}`;
}

/** "2026-01" -> "learning on Renfy since January 2026", or "" when there is no month. */
export function sinceWords(since: string | null): string {
	if (!since) return "";
	const [y, m] = since.split("-");
	const name = MONTHS[Number(m) - 1];
	return name && y ? `learning on Renfy since ${name} ${y}` : "";
}

const MS_DAY = 86_400_000;
const parse = (day: string): number => Date.parse(`${day}T00:00:00Z`);
export const daysBetween = (from: string, to: string): number => Math.round((parse(to) - parse(from)) / MS_DAY);

export function addDays(day: string, n: number): string {
	return new Date(parse(day) + n * MS_DAY).toISOString().slice(0, 10);
}

/** "9 November", with the year only when it is not this one. */
export function dayLong(on: string, today: string): string {
	const d = new Date(parse(on));
	const text = `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
	return d.getUTCFullYear() === new Date(parse(today)).getUTCFullYear() ? text : `${text} ${d.getUTCFullYear()}`;
}

/** "9 November 2026": always with the year, for a record that gets read out of context. */
export function dayFull(on: string): string {
	const d = new Date(parse(on));
	return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** "9 Nov" */
export function dayShort(on: string, today: string): string {
	const d = new Date(parse(on));
	const text = `${d.getUTCDate()} ${MONTHS_SHORT[d.getUTCMonth()]}`;
	return d.getUTCFullYear() === new Date(parse(today)).getUTCFullYear() ? text : `${text} ${d.getUTCFullYear()}`;
}

/** "today", "yesterday", "3 days ago", "2 weeks ago", "4 months ago". */
export function relativeDay(on: string, today: string): string {
	const n = daysBetween(on, today);
	if (n <= 0) return "today";
	if (n === 1) return "yesterday";
	if (n < 14) return `${n} days ago`;
	if (n < 60) return `${Math.floor(n / 7)} weeks ago`;
	if (n < 365) return `${Math.floor(n / 30)} months ago`;
	const y = Math.floor(n / 365);
	return y === 1 ? "a year ago" : `${y} years ago`;
}

/** Recent days as words, older ones as a date: "yesterday", "5 days ago", "9 October". */
export function whenWords(on: string, today: string): string {
	return daysBetween(on, today) < 14 ? relativeDay(on, today) : dayLong(on, today);
}

/** The left column of the Lately list: "Today", "Yesterday", "9 Nov". */
export function feedDay(on: string, today: string): string {
	const n = daysBetween(on, today);
	if (n <= 0) return "Today";
	if (n === 1) return "Yesterday";
	return dayShort(on, today);
}

/** `total` slots at most `max`, and how many of them are filled: never full unless done, never empty once started. */
export function scaledTicks(done: number, total: number, max: number): { total: number; done: number } {
	const t = Math.max(1, Math.min(max, Math.round(total) || 1));
	if (total <= max) return { total: t, done: Math.max(0, Math.min(t, Math.round(done))) };
	const raw = Math.round((done / total) * t);
	return { total: t, done: done <= 0 ? 0 : done >= total ? t : Math.min(t - 1, Math.max(1, raw)) };
}

/** Text a person wrote, kept short for a label. */
export function clip(text: string, max: number): string {
	const chars = Array.from(text);
	return chars.length <= max ? text : `${chars.slice(0, max - 1).join("").trimEnd()}…`;
}

/** A link only when it is a plain https address (the file already holds only those; this is the second lock). */
export function safeHref(url: string): string | null {
	return /^https:\/\/[^\s<>"'`\\]+$/i.test(url) ? url : null;
}

// ------------------------------------------------------------------ days studied

export interface DayCell {
	/** The day, or null for a place after today. */
	day: string | null;
	level: 0 | 1 | 2 | 3 | 4;
	today: boolean;
}
export interface DayWeek {
	cells: DayCell[];
}
export interface DaysGrid {
	/**
	 * One column a week, oldest first, Monday at the top; the last ends on `builtOn`. It grows with
	 * the learner: sixteen columns for someone new, up to 53 once they have been at it a year.
	 */
	weeks: DayWeek[];
	/** Studied days in the columns shown (at most the last 365). */
	studied: number;
	/** What the columns cover, in words: "in the last 16 weeks", "in the last year". */
	span: string;
	/** Where each month's name goes, as a share of the width, for every column and for the last 26. */
	months: { wide: { text: string; at: number }[]; narrow: { text: string; at: number }[] };
}

export const WEEKS_WIDE = 53;
export const WEEKS_NARROW = 26;
/** A new learner's grid: enough columns to read as a calendar, few enough not to be a year of empty squares. */
export const WEEKS_MIN = 16;

function monthLabels(weeks: DayWeek[], from: number): { text: string; at: number }[] {
	const shown = weeks.slice(from);
	const out: { text: string; at: number }[] = [];
	let last = -1;
	let lastAt = -3;
	shown.forEach((w, i) => {
		const first = w.cells.find((c) => c.day !== null);
		if (!first?.day) return;
		const month = Number(first.day.slice(5, 7)) - 1;
		if (month === last) return;
		last = month;
		// A name in the last two columns would run off the edge.
		if (i >= shown.length - 2) return;
		// A name needs three columns. When the grid opens on a month's last week, the next month's name takes its place.
		if (out.length > 0 && i - lastAt < 3) out.pop();
		lastAt = i;
		out.push({ text: MONTHS_SHORT[month]!, at: (i / shown.length) * 100 });
	});
	return out;
}

/** Lay the studied days out as weeks. The last column is the week of `builtOn`, and nothing after `builtOn` is drawn. */
export function daysGrid(days: NonNullable<ProfileData["days"]> | undefined, builtOn: string): DaysGrid {
	const level = new Map((days ?? []).map((d) => [d.day, d.level] as const));
	const weekday = (new Date(parse(builtOn)).getUTCDay() + 6) % 7;
	const lastMonday = addDays(builtOn, -weekday);
	// From the week they first studied (and one spare column before it) to this week.
	const yearAgo = addDays(builtOn, -365);
	const first = (days ?? []).map((d) => d.day).filter((d) => d > yearAgo && d <= builtOn).sort()[0];
	const weeksSince = first ? Math.floor(daysBetween(first, lastMonday) / 7) + (daysBetween(first, lastMonday) % 7 > 0 ? 1 : 0) + 1 : 0;
	const shown = Math.min(WEEKS_WIDE, Math.max(WEEKS_MIN, weeksSince + 1));
	const weeks: DayWeek[] = [];
	for (let w = shown - 1; w >= 0; w--) {
		const monday = addDays(lastMonday, -w * 7);
		const cells: DayCell[] = [];
		for (let i = 0; i < 7; i++) {
			const day = addDays(monday, i);
			if (day > builtOn) cells.push({ day: null, level: 0, today: false });
			else cells.push({ day, level: level.get(day) ?? 0, today: day === builtOn });
		}
		weeks.push({ cells });
	}
	const studied = (days ?? []).filter((d) => d.day > yearAgo && d.day <= builtOn).length;
	const span = shown >= WEEKS_WIDE ? "in the last year" : `in the last ${shown} weeks`;
	return { weeks, studied, span, months: { wide: monthLabels(weeks, 0), narrow: monthLabels(weeks, Math.max(0, shown - WEEKS_NARROW)) } };
}

// ------------------------------------------------------------------ the graph

export interface GraphDot {
	i: number;
	x: number;
	y: number;
	r: number;
	/** 0 to 3, how many lines meet it. */
	d: number;
	name: string;
	/** The most linked idea of its group: it carries a visible name. */
	top: boolean;
	newest: boolean;
}

const finite = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);
/** Up to this many ideas, a graph is small: larger dots, and more of them carry their names. */
const SMALL_GRAPH = 60;
const SMALL_GRAPH_NAMES = 12;

/** The drawable parts of a graph: only finite points, only edges between points that exist, one top idea per group. */
export function graphParts(g: PublicGraph): { dots: GraphDot[]; edges: { x1: number; y1: number; x2: number; y2: number }[] } {
	const ok = g.nodes.map((n) => finite(n.x) && finite(n.y));
	const degree = new Array<number>(g.nodes.length).fill(0);
	const edges: { x1: number; y1: number; x2: number; y2: number }[] = [];
	for (const [a, b] of g.edges) {
		const p = g.nodes[a];
		const q = g.nodes[b];
		if (!p || !q || !ok[a] || !ok[b] || a === b) continue;
		degree[a]!++;
		degree[b]!++;
		edges.push({ x1: p.x, y1: p.y, x2: q.x, y2: q.y });
	}
	const topOf = new Map<number, number>();
	g.nodes.forEach((n, i) => {
		if (!ok[i] || n.c < 0) return;
		const best = topOf.get(n.c);
		if (best === undefined || degree[i]! > degree[best]!) topOf.set(n.c, i);
	});
	const tops = new Set(topOf.values());
	const drawn = ok.filter(Boolean).length;
	// A small graph has room: name its most linked ideas too, as long as two names do not sit on each other.
	if (drawn <= SMALL_GRAPH) {
		const named = [...tops, ...(g.newest !== null && ok[g.newest] ? [g.newest] : [])];
		const clear = (i: number) => named.every((j) => Math.abs(g.nodes[i]!.y - g.nodes[j]!.y) > 44 || Math.abs(g.nodes[i]!.x - g.nodes[j]!.x) > 300);
		const byLinks = g.nodes.map((_, i) => i).filter((i) => ok[i] && degree[i]! > 0 && !tops.has(i) && i !== g.newest).sort((a, b) => degree[b]! - degree[a]! || a - b);
		for (const i of byLinks) {
			if (named.length >= SMALL_GRAPH_NAMES) break;
			if (!clear(i)) continue;
			named.push(i);
			tops.add(i);
		}
	}
	// Fewer dots are drawn larger, so a new learner's graph is not a scatter of specks.
	const grow = drawn <= SMALL_GRAPH ? 1.5 : drawn <= 150 ? 1.2 : 1;
	const dots: GraphDot[] = [];
	g.nodes.forEach((n, i) => {
		if (!ok[i]) return;
		const d = Math.max(0, Math.min(3, Math.round(finite(n.d) ? n.d : 0)));
		dots.push({ i, x: n.x, y: n.y, r: Math.round((4.5 + d * 2.2) * grow * 10) / 10, d, name: n.n, top: tops.has(i), newest: g.newest === i });
	});
	return { dots, edges };
}

// ------------------------------------------------------------------ the page itself

/** True when ProfileSections would draw nothing: only the header fields are there. */
export function isEmptyProfile(p: ProfileData): boolean {
	return !(p.numbers || (p.days && p.days.length > 0) || (p.shelf && p.shelf.length > 0) || (p.graph && p.graph.nodes.length > 0) || (p.areas && p.areas.length > 0) || (p.topics && p.topics.length > 0) || p.argument || (p.takeaways && p.takeaways.length > 0) || p.problems || p.papers || (p.authored && p.authored.length > 0) || (p.lately && p.lately.length > 0) || (p.note && p.note.paragraphs.some((t) => t.trim() !== "")));
}

/** A handle is 3 to 30 letters, digits or dashes, not starting or ending with a dash. */
export const HANDLE_PATTERN = /^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/;
export function cleanHandle(raw: string): string {
	return raw.trim().replace(/^@/, "").toLowerCase();
}
export function handleProblem(raw: string): string | null {
	const h = cleanHandle(raw);
	if (h === "") return null;
	return HANDLE_PATTERN.test(h) ? null : "Use 3 to 30 letters, numbers or dashes. It cannot start or end with a dash.";
}
