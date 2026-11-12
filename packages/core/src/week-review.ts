/**
 * THE WEEK IN REVIEW (Renfy, Reflect), pure: one Monday-to-Sunday week (the
 * same weeks the Progress calendar draws) turned into a sentence, seven
 * days, what was finished by track, the takeaways written, what is
 * slipping, and a Markdown copy. No AI: it reads only what Renfy already
 * knows. Time is the same estimate Progress uses and is always "about".
 */
import { sectionLabel, summarizeCourse, type CourseView } from "./course.ts";
import type { LogEntry } from "./learning-log.ts";
import { buildNotebook, type NotebookItem } from "./notebook.ts";
import { aboutDuration, shortDayLabel, type ProgressSession } from "./progress.ts";
import { addDays, localDay } from "./study.ts";

export const REFLECTION_MAX = 2000;
/** A track with no study for this many days is "slipping". */
export const QUIET_DAYS = 7;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const LETTERS = ["M", "T", "W", "T", "F", "S", "S"];
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

export interface WeekReviewInput {
	now: Date;
	/** Any day in the week wanted (YYYY-MM-DD); missing or bad means this week. */
	of?: string | null;
	weeklyHours: number;
	sessions: readonly ProgressSession[];
	courses: readonly CourseView[];
	log: readonly LogEntry[];
	/** Other learner actions per day (counted as study days, as on Progress). */
	activity?: ReadonlyMap<string, number>;
	reflection?: string;
}

export interface WeekDayRow {
	day: string;
	letter: string;
	label: string;
	studied: boolean;
	minutes: number;
	future: boolean;
	isToday: boolean;
}

export interface WeekItem {
	label: string;
	title: string;
	minutes?: number;
}

export interface WeekGroup {
	/** null: study that belongs to no track. */
	trackTitle: string | null;
	href: string | null;
	items: WeekItem[];
}

export interface Slipping {
	kind: "reviews" | "quiet";
	text: string;
	href: string;
	action: string;
}

export interface WeekReview {
	weekStart: string;
	weekEnd: string;
	/** "9 to 15 Nov 2026". */
	range: string;
	isCurrent: boolean;
	prevHref: string;
	nextHref: string | null;
	summary: string;
	days: WeekDayRow[];
	minutes: number;
	studyDays: number;
	goalMinutes: number;
	goalPct: number;
	groups: WeekGroup[];
	takeaways: NotebookItem[];
	slipping: Slipping[];
	/** Slipping is about right now, so only this week and last week show it. */
	showSlipping: boolean;
	empty: boolean;
	reflection: string;
}

function parts(day: string): [number, number, number] {
	return day.split("-").map(Number) as [number, number, number];
}

function validDay(day: string): boolean {
	if (!DAY_RE.test(day)) return false;
	const [y, m, d] = parts(day);
	const date = new Date(y, m - 1, d);
	return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d;
}

/** The Monday of the week a day is in. */
export function weekStartOf(day: string): string {
	const [y, m, d] = parts(day);
	return addDays(day, -((new Date(y, m - 1, d).getDay() + 6) % 7));
}

/** The week to show: the one holding `of`, never later than this week; this week when `of` is missing or bad. */
export function resolveWeekStart(of: string | null | undefined, today: string): string {
	const current = weekStartOf(today);
	if (!of || !validDay(of)) return current;
	const start = weekStartOf(of);
	return start > current ? current : start;
}

/** A reflection as it is stored: text only, trimmed, capped. */
export function cleanReflection(v: unknown): string {
	return typeof v === "string" ? v.trim().slice(0, REFLECTION_MAX) : "";
}

function daysBetween(from: string, to: string): number {
	const [fy, fm, fd] = parts(from);
	const [ty, tm, td] = parts(to);
	return Math.round((new Date(ty, tm - 1, td).getTime() - new Date(fy, fm - 1, fd).getTime()) / 86_400_000);
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function weekRange(start: string, end: string): string {
	const [sy, sm, sd] = parts(start);
	const [ey, em, ed] = parts(end);
	const from = sm === em && sy === ey ? `${sd}` : `${sd} ${MONTHS[sm - 1]}${sy === ey ? "" : ` ${sy}`}`;
	return `${from} to ${ed} ${MONTHS[em - 1]} ${ey}`;
}

function summarize(r: { isCurrent: boolean; studyDays: number; minutes: number; goalMinutes: number; goalPct: number; empty: boolean }): string {
	if (r.empty) {
		return r.isCurrent
			? "Nothing yet this week. One short lesson gets it started."
			: "No study this week. That happens. One short lesson is enough to start the next one.";
	}
	const lead = r.isCurrent ? "So far this week you have trained" : "You trained";
	const time = r.minutes > 0 ? ` for ${aboutDuration(r.minutes)}` : "";
	const goal = r.minutes > 0 && r.goalMinutes > 0 ? `, ${r.goalPct}% of your ${r.goalMinutes / 60} hour goal` : "";
	return `${lead} on ${plural(r.studyDays, "day", "days")}${time}${goal}.`;
}

export function buildWeekReview(input: WeekReviewInput): WeekReview {
	const today = localDay(input.now);
	const weekStart = resolveWeekStart(input.of, today);
	const weekEnd = addDays(weekStart, 6);
	const inWeek = (day: string) => day >= weekStart && day <= weekEnd;
	const isCurrent = today >= weekStart && today <= weekEnd;

	const minutesByDay = new Map<string, number>();
	const studied = new Set<string>();
	const addMinutes = (day: string, m: number) => minutesByDay.set(day, (minutesByDay.get(day) ?? 0) + m);
	for (const [day, n] of input.activity ?? []) if (n > 0 && inWeek(day)) studied.add(day);

	const groups = new Map<string, WeekGroup>();
	const group = (title: string | null, href: string | null): WeekGroup => {
		const key = title ?? "";
		let g = groups.get(key);
		if (!g) groups.set(key, (g = { trackTitle: title, href, items: [] }));
		return g;
	};
	const hrefOf = new Map(input.courses.map((c) => [c.title, `/tracks/${encodeURIComponent(c.id)}`]));
	const buckets: Record<"finished" | "review" | "practice" | "lesson" | "log", { track: string | null; item: WeekItem }[]> = {
		finished: [],
		review: [],
		practice: [],
		lesson: [],
		log: [],
	};

	const finishedKeys = new Set<string>();
	for (const c of input.courses) {
		for (const s of c.chapters.flatMap((ch) => ch.sections)) {
			if (!s.doneAt) continue;
			const day = localDay(s.doneAt);
			if (!inWeek(day)) continue;
			studied.add(day);
			finishedKeys.add(`${c.title}\n${sectionLabel(s)}`);
			buckets.finished.push({ track: c.title, item: { label: s.kind === "problem" ? "Solved" : "Finished", title: sectionLabel(s) } });
		}
	}
	for (const s of input.sessions) {
		const days = s.days.filter((d) => inWeek(d.day));
		if (days.length === 0) continue;
		let total = 0;
		for (const d of days) {
			addMinutes(d.day, d.minutes);
			studied.add(d.day);
			total += d.minutes;
		}
		const track = s.trackTitle ?? null;
		if (s.kind === "lesson" && finishedKeys.has(`${track}\n${s.title}`)) continue;
		const label = s.kind === "review" ? "Review" : s.kind === "practice" ? "Practice" : "Lesson";
		buckets[s.kind].push({ track, item: { label, title: s.title, ...(total > 0 ? { minutes: total } : {}) } });
	}
	const trackTitleOf = new Map(input.courses.map((c) => [c.id, c.title]));
	for (const e of input.log) {
		if (!inWeek(e.day)) continue;
		studied.add(e.day);
		if (e.minutes) addMinutes(e.day, e.minutes);
		const track = e.trackId ? (trackTitleOf.get(e.trackId) ?? null) : null;
		buckets.log.push({ track, item: { label: "Logged", title: e.what, ...(e.minutes ? { minutes: e.minutes } : {}) } });
	}
	for (const key of ["finished", "review", "practice", "lesson", "log"] as const) {
		for (const { track, item } of buckets[key]) group(track, track ? (hrefOf.get(track) ?? null) : null).items.push(item);
	}
	// Study that belongs to a track first, the rest last.
	const orderedGroups = [...groups.values()].sort((a, b) => Number(a.trackTitle === null) - Number(b.trackTitle === null));

	const days: WeekDayRow[] = Array.from({ length: 7 }, (_, i) => {
		const day = addDays(weekStart, i);
		return { day, letter: LETTERS[i]!, label: shortDayLabel(day), studied: studied.has(day), minutes: minutesByDay.get(day) ?? 0, future: day > today, isToday: day === today };
	});
	const minutes = days.reduce((sum, d) => sum + d.minutes, 0);
	const goalMinutes = Math.max(0, Math.round(input.weeklyHours * 60));
	const goalPct = goalMinutes > 0 ? Math.round((minutes / goalMinutes) * 100) : 0;
	const studyDays = days.filter((d) => d.studied).length;
	const empty = studyDays === 0 && minutes === 0 && orderedGroups.length === 0;

	const takeaways = buildNotebook({ courses: input.courses, log: input.log }).items
		.filter((i) => i.at && inWeek(localDay(i.at)))
		.sort((a, b) => (a.at! < b.at! ? -1 : 1));

	const slipping: Slipping[] = [];
	const lastWeekStart = addDays(weekStartOf(today), -7);
	const showSlipping = weekStart >= lastWeekStart;
	if (showSlipping) {
		for (const c of input.courses) {
			if (!c.available || c.archived) continue;
			const href = `/tracks/${encodeURIComponent(c.id)}`;
			if (c.dueReviews.length > 0) {
				const n = c.dueReviews.length;
				slipping.push({ kind: "reviews", text: `${n} ${n === 1 ? "review is" : "reviews are"} waiting in ${c.title}.`, href, action: "Open the track" });
			}
			let last = summarizeCourse(c).lastActive;
			for (const e of input.log) if (e.trackId === c.id && (!last || e.at > last)) last = e.at;
			if (!last || c.done >= c.total) continue;
			const quiet = daysBetween(localDay(last), today);
			if (quiet >= QUIET_DAYS) slipping.push({ kind: "quiet", text: `${c.title} has had no study for ${quiet} days.`, href, action: "Pick it up" });
		}
	}

	const base = { isCurrent, studyDays, minutes, goalMinutes, goalPct, empty };
	return {
		weekStart,
		weekEnd,
		range: weekRange(weekStart, weekEnd),
		isCurrent,
		prevHref: `/week?of=${addDays(weekStart, -7)}`,
		nextHref: isCurrent ? null : `/week?of=${addDays(weekStart, 7)}`,
		summary: summarize(base),
		days,
		minutes,
		studyDays,
		goalMinutes,
		goalPct,
		groups: orderedGroups,
		takeaways,
		slipping,
		showSlipping,
		empty,
		reflection: cleanReflection(input.reflection),
	};
}

/** The review as plain Markdown, for pasting into notes. */
export function weekMarkdown(r: WeekReview): string {
	const out: string[] = [`# Week of ${r.range}`, "", r.summary, ""];
	out.push("## The days", ...r.days.filter((d) => !d.future).map((d) => `- ${d.label}: ${d.studied ? (d.minutes ? aboutDuration(d.minutes) : "studied") : "rest"}`), "");
	if (r.groups.length > 0) {
		out.push("## What I finished", "");
		for (const g of r.groups) {
			out.push(`### ${g.trackTitle ?? "Other study"}`);
			for (const i of g.items) out.push(`- ${i.label}: ${i.title}${i.minutes ? ` (${aboutDuration(i.minutes)})` : ""}`);
			out.push("");
		}
	}
	if (r.takeaways.length > 0) out.push("## What I wrote down", ...r.takeaways.map((t) => `- ${t.text}`), "");
	if (r.slipping.length > 0) out.push("## What is slipping", ...r.slipping.map((s) => `- ${s.text}`), "");
	out.push("## What worked, and what will I change next week?", r.reflection || "(not written yet)", "");
	return out.join("\n");
}
