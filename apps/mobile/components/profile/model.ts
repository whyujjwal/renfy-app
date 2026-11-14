/**
 * What the profile screen says and measures, with no React Native in it so Node can test it.
 *
 * Most of this is COPIED from the web's profile model (apps/web/components/profile/model.ts, and a few
 * pieces of sections.tsx, days.tsx, shelf.tsx and lib/profile-share.ts) so the phone and the web read
 * the same. Keep the two in step: a change to a rule or a word there belongs here too. They are copies
 * and not a shared module because the shared place would be packages/core, and that is the web's to move.
 * The phone-only parts are under "the phone".
 */
import type { PublicGraph, PublicNow, PublicNumbers, PublicProfile, ShelfBook } from "@renfy/core/profile";
import { newAvatarKey, type ProfileBackdrop } from "@renfy/core/profile";
import { webAppUrl } from "../tracks/logic.ts";

/** What the profile sections draw: the public file, version 2. */
export type ProfileData = PublicProfile;

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const MONTHS_SHORT = MONTHS.map((m) => m.slice(0, 3));

const NUMBER = new Intl.NumberFormat("en-US");
/** 1234 -> "1,234", the same on every device. */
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

/** Text on one line: runs of white space (new lines included) become one space. */
const oneLine = (text: string): string => text.replace(/\s+/g, " ").trim();
/** The first word of a name, "" for no name. */
export const firstName = (name: string): string => oneLine(name).split(" ")[0] ?? "";

// ------------------------------------------------------------------ the number row

/**
 * The number row's figures, in the words under each. A figure that is still nothing is left out:
 * "0 papers read" says nothing good about anyone.
 */
export function figures(n: PublicNumbers | undefined): { value: number; label: string }[] {
	if (!n) return [];
	const word = (v: number, one: string, many: string) => (v === 1 ? one : many);
	const all = [
		{ value: n.ideas, label: word(n.ideas, "idea in the graph", "ideas in the graph") },
		{ value: n.sessions, label: word(n.sessions, "session with the tutor", "sessions with the tutor") },
		{ value: n.hours, label: word(n.hours, "hour this year", "hours this year") },
		{ value: n.problems, label: word(n.problems, "problem solved", "problems solved") },
		{ value: n.papers, label: word(n.papers, "paper read", "papers read") },
		{ value: n.finished, label: word(n.finished, "track finished", "tracks finished") },
	];
	return all.filter((f) => Number.isFinite(f.value) && f.value > 0);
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

/** "about 4 hours a week", or nothing when there is no recent figure. */
export function pace(hoursPerWeek: number | null): string {
	if (hoursPerWeek === null || !Number.isFinite(hoursPerWeek)) return "";
	if (hoursPerWeek < 1) return "under an hour a week";
	const n = Math.round(hoursPerWeek);
	return `about ${n} ${n === 1 ? "hour" : "hours"} a week`;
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

/** True when the sections would draw nothing: only the header fields are there. */
export function isEmptyProfile(p: ProfileData): boolean {
	return !(p.numbers || (p.days && p.days.length > 0) || (p.shelf && p.shelf.length > 0) || (p.graph && p.graph.nodes.length > 0) || (p.areas && p.areas.length > 0) || (p.topics && p.topics.length > 0) || p.argument || (p.takeaways && p.takeaways.length > 0) || p.problems || p.papers || (p.authored && p.authored.length > 0) || (p.lately && p.lately.length > 0) || (p.note && p.note.paragraphs.some((t) => t.trim() !== "")));
}

// ------------------------------------------------------------------ the web's inline wording, as functions

/** A book is finished when it has a finish day or every section is done. */
export const isFinished = (b: ShelfBook): boolean => b.finishedOn !== null || (b.total > 0 && b.done >= b.total);

/** The lines under a paperback: what kind of track, how far, and when. `progress` is "" for a finished book. */
export function bookLines(book: ShelfBook, today: string): { kind: string; progress: string; when: string; finished: boolean; ticks: { total: number; done: number } } {
	const finished = isFinished(book);
	const kind = finished
		? [book.area, count(book.total, book.unit), book.hours > 0 ? count(book.hours, "hour") : ""].filter(Boolean).join(" · ")
		: [book.area, book.level].filter(Boolean).join(" · ");
	const when = finished ? (book.finishedOn ? `Finished ${dayLong(book.finishedOn, today)}` : "Finished") : book.lastActiveOn ? `Studied ${relativeDay(book.lastActiveOn, today)}` : "Not started yet";
	const progress = finished ? "" : book.unit === "problem" ? `${book.done} of ${book.total} problems` : `${book.done} of ${book.total}`;
	return { kind, progress, when, finished, ticks: scaledTicks(book.done, book.total, 12) };
}

type Problem = NonNullable<PublicProfile["problems"]>["items"][number];
/** "Solved yesterday", "Solved 9 October", or the again-from-memory line. */
export function problemLine(p: Problem, today: string): string {
	return p.again ? "Solved, then solved again from memory" : p.on ? `Solved ${whenWords(p.on, today)}` : "Solved";
}

/** "47 solved, 29 of them solved again later from memory.", or null when the rows already say it all. */
export function problemsFooter(problems: NonNullable<PublicProfile["problems"]>): string | null {
	const more = problems.solved > problems.items.length || problems.again > 0;
	return more ? `${problems.solved} solved${problems.again > 0 ? `, ${problems.again} of them solved again later from memory` : ""}.` : null;
}

/** "and 7 more", or null when every paper is listed. */
export function papersMore(papers: NonNullable<PublicProfile["papers"]>): string | null {
	const left = papers.total - papers.items.length;
	return left > 0 ? `and ${left} more` : null;
}

/** The facts line of a track the learner wrote, and the chip for how many learners added it. */
export function wroteFacts(track: NonNullable<PublicProfile["authored"]>[number]): { facts: string; learners: string | null } {
	const facts = [count(track.sections, "section"), track.hours > 0 ? `about ${count(track.hours, "hour")}` : ""].filter(Boolean).join(" · ");
	return { facts, learners: track.learners > 0 ? `${count(track.learners, "learner")} added it` : null };
}

/** Under a takeaway: the section (bold) and, below, "track · when". */
export function takeawayCaption(t: NonNullable<PublicProfile["takeaways"]>[number], today: string): { section: string; rest: string } {
	return { section: t.section, rest: [t.track, t.on ? whenWords(t.on, today) : ""].filter(Boolean).join(" · ") };
}

/** "Written by Renfy's tutor from Maya's 96 sessions, and shown by Maya's choice. Updated 12 November 2026." */
export function noteByline(data: Pick<PublicProfile, "name" | "note">): string {
	const who = firstName(data.name) || "the learner";
	const sessions = data.note?.sessions ?? 0;
	const from = sessions > 0 ? `from ${who}'s ${count(sessions, "session")}` : `from what ${who} has studied`;
	const updated = data.note?.on ? ` Updated ${dayFull(data.note.on)}.` : "";
	return `Written by Renfy's tutor ${from}, and shown by ${who}'s choice.${updated}`;
}

/** "studied today", "studied 3 days ago": only a day is known, never a time. "" when unknown. */
export function nowWhen(now: Pick<PublicNow, "lastStudiedOn">, today: string): string {
	return now.lastStudiedOn ? `studied ${relativeDay(now.lastStudiedOn, today)}` : "";
}

// ------------------------------------------------------------------ the phone

/** The phone shows at most this many week columns. */
export const PHONE_WEEKS = 26;
export const DAYS_NOTE = "Every day with a session on it. A plain record, not a score.";

export interface PhoneDays {
	weeks: DayWeek[];
	/** Studied days in the columns shown, not in a year the phone does not draw. */
	studied: number;
	/** "in the last 16 weeks": the phone says what it draws. */
	span: string;
	months: { text: string; at: number }[];
	note: string;
}

/** The last 26 columns of the days grid (all of them when there are fewer), counted and worded as shown. */
export function phoneDays(days: NonNullable<ProfileData["days"]> | undefined, builtOn: string): PhoneDays {
	const grid = daysGrid(days, builtOn);
	const weeks = grid.weeks.slice(-Math.min(PHONE_WEEKS, grid.weeks.length));
	const studied = weeks.reduce((n, w) => n + w.cells.filter((c) => c.day !== null && c.level > 0).length, 0);
	return { weeks, studied, span: `in the last ${weeks.length} weeks`, months: grid.months.narrow, note: DAYS_NOTE };
}

export const TILE_GAP = 3;
export const TILE_MAX = 17;
/** A day tile's side for `columns` columns in `width` points: 3 point gaps, at most 17, rounded down to half a point. */
export function dayTile(width: number, columns: number): number {
	if (!(width > 0) || !(columns > 0)) return 0;
	const raw = (width - (columns - 1) * TILE_GAP) / columns;
	return Math.max(0, Math.min(TILE_MAX, Math.floor(raw * 2) / 2));
}

/** The days grid's five steps of sky, and the graph panel's tint, light then dark (the web's --pf-* values). */
export const PROFILE_INK: Record<"light" | "dark", { days: [string, string, string, string, string]; graph: string }> = {
	light: { days: ["#eaf5fa", "#bfe6f5", "#6cc4e6", "#0593c6", "#04618a"], graph: "#e7f5fb" },
	dark: { days: ["#18191c", "#0d3a4d", "#14698c", "#2aaee0", "#8fd3ee"], graph: "#04161e" },
};

/**
 * The flat blue of the "sky" header. In dark mode the brand blue is too light for white type, so the
 * header takes the deeper blue the glass field uses there (a phone-only decision).
 */
export const SKY_FILL: Record<"light" | "dark", string> = { light: "#0593c6", dark: "#035a8a" };

/** True when the backdrop is dark enough to want white text. */
export const heroIsDark = (backdrop: ProfileBackdrop): boolean => backdrop === "sky" || backdrop === "glass";

/** `n` new picture keys, none in `taken` and none repeated. Gives up (with fewer) if the source of chance runs dry. */
export function freshAvatars(taken: readonly string[], n = 8, rand: () => number = Math.random): string[] {
	const out: string[] = [];
	for (let tries = 0; out.length < n && tries < n * 50; tries++) {
		const key = newAvatarKey(rand);
		if (!taken.includes(key) && !out.includes(key)) out.push(key);
	}
	return out;
}

/** The web address links are built on: the origin of the page's own address, else the app's. */
export function webBase(pageUrl: string | null | undefined): string {
	// A pattern and not `new URL`: React Native's URL does not read `origin` on every version.
	const match = /^(https?:\/\/[^/?#\s]+)/i.exec((pageUrl ?? "").trim());
	return match ? match[1]! : webAppUrl();
}
export const bookHref = (base: string, slug: string): string => `${base}/learn/${slug}`;
export const recordHref = (base: string, handle: string, slug: string): string => `${base}/u/${handle}/finished/${slug}`;

/**
 * Where a chapter name sits on the graph: the web's anchor logic, so a long name near an edge is
 * pulled inside the box. `char` is about how wide one letter is, in the graph's own units. Null for a
 * label with no place.
 */
export function labelAnchor(l: { text: string; x: number; y: number }, w: number, char: number): { text: string; x: number; y: number; anchor: "start" | "middle" | "end" } | null {
	const EDGE = 8;
	const text = clip(l.text, 32);
	const half = (Array.from(text).length * char) / 2;
	const anchor = l.x - half < EDGE ? "start" : l.x + half > w - EDGE ? "end" : "middle";
	const x = anchor === "start" ? Math.max(EDGE, l.x - half) : anchor === "end" ? Math.min(w - EDGE, l.x + half) : l.x;
	if (!Number.isFinite(x) || !Number.isFinite(l.y)) return null;
	return { text, x, y: l.y, anchor };
}
