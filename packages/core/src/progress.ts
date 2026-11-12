/**
 * THE PROGRESS PAGE (Renfy learning centre), pure: study days, the week
 * against the goal, a 26-week calendar, the streak, each track's pace and a
 * 30-day timeline, built from sessions, tracks and the learning log. Time is
 * an estimate and is always worded "about". Ticks add no time.
 */
import { sectionLabel, summarizeCourse, type CourseSectionView, type CourseSummary, type CourseView } from "./course.ts";
import { LOG_KIND_LABELS, type LogEntry } from "./learning-log.ts";
import { addDays, localDay, relativeDay, streakSummary, type StreakSummary } from "./study.ts";

export type SessionKind = "lesson" | "practice" | "review";

/** A chat session as Progress sees it: the days the learner worked in it. */
export interface ProgressSession {
	id: string;
	title: string;
	kind: SessionKind;
	trackTitle?: string;
	days: { day: string; minutes: number; /** last learner message, ms */ at: number }[];
}

export interface ProgressInput {
	now: Date;
	weeklyHours: number;
	sessions: readonly ProgressSession[];
	courses: readonly CourseView[];
	log: readonly LogEntry[];
	/** Other learner actions per day (reviews and practice started), counted as study days. */
	activity?: ReadonlyMap<string, number>;
}

export interface ProgressDay {
	day: string;
	minutes: number;
	lessons: number;
	practices: number;
	reviews: number;
	done: number;
	logs: number;
	level: 0 | 1 | 2 | 3 | 4;
}

export interface TrackProgress {
	summary: CourseSummary;
	/** The latest session, tick or log entry for this track (ISO), or null. */
	lastActivity: string | null;
	unit: "section" | "problem";
	/** Sections finished per week over the last 4 weeks. */
	pacePerWeek: number;
	weeksToFinish: number | null;
	paceLine: string | null;
	estimateLine: string | null;
	nudge: string | null;
	href: string;
}

export interface TimelineItem {
	id: string;
	kind: SessionKind | "finished" | "solved" | "log";
	/** "Lesson", "Practice", "Review", "Finished", "Solved" or the log kind ("Read"). */
	label: string;
	title: string;
	trackTitle?: string;
	href?: string;
	minutes?: number;
	takeaway?: string;
	/** Set on log entries, so they can be edited and deleted. */
	logId?: string;
	logEntry?: LogEntry;
	at: string;
}

export interface TimelineDay {
	day: string;
	label: string;
	items: TimelineItem[];
}

export interface ProgressView {
	today: string;
	week: { days: number; minutes: number; goalMinutes: number };
	streak: StreakSummary;
	calendar: { weeks: ProgressDay[][]; months: { week: number; label: string }[] };
	tracks: TrackProgress[];
	timeline: TimelineDay[];
	/** Nothing studied or logged yet. */
	empty: boolean;
}

export const CALENDAR_WEEKS = 26;
/** The most finished sections a single day adds to a track's pace. */
export const PACE_DAY_CAP = 5;
export const TIMELINE_DAYS = 30;
const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function parts(day: string): [number, number, number] {
	return day.split("-").map(Number) as [number, number, number];
}

/** "Tue 3 Nov". */
export function shortDayLabel(day: string): string {
	const [y, m, d] = parts(day);
	return `${DAY_NAMES[new Date(y, m - 1, d).getDay()]} ${d} ${MONTHS[m - 1]}`;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** "about 3 hours 20 minutes". Minutes over an hour are rounded to 5. */
export function aboutDuration(minutes: number): string {
	const m = minutes >= 60 ? Math.round(minutes / 5) * 5 : Math.max(1, Math.round(minutes));
	const h = Math.floor(m / 60);
	const rest = m % 60;
	if (h === 0) return `about ${plural(rest, "minute", "minutes")}`;
	return `about ${plural(h, "hour", "hours")}${rest ? ` ${plural(rest, "minute", "minutes")}` : ""}`;
}

/** "4 days and about 3 hours 20 minutes this week. Your goal is 5 hours." */
export function weekSentence(w: { days: number; minutes: number; goalHours: number }): string {
	const goal = `Your goal is ${plural(w.goalHours, "hour", "hours")}.`;
	if (w.days === 0 && w.minutes === 0) return `Nothing yet this week. ${goal}`;
	const time = w.minutes > 0 ? ` and ${aboutDuration(w.minutes)}` : "";
	return `${plural(w.days, "day", "days")}${time} this week. ${goal}`;
}

export function streakSentence(s: StreakSummary): string {
	if (s.longest === 0) return "No study days yet. One short session starts a streak.";
	if (s.current === 0) return `No streak right now. Your longest is ${s.longest}.`;
	return `${plural(s.current, "day", "days")} in a row. Your longest is ${s.longest}.`;
}

/** Calendar shade: 0 none, then by estimated minutes (any study with no time is 1). */
export function studyLevel(studied: boolean, minutes: number): 0 | 1 | 2 | 3 | 4 {
	if (!studied) return 0;
	if (minutes >= 90) return 4;
	if (minutes >= 45) return 3;
	if (minutes >= 20) return 2;
	return 1;
}

/** "Tue 3 Nov: 2 lessons, 1 practice, about 45 minutes". */
export function daySummary(d: Omit<ProgressDay, "level"> & { level?: number }): string {
	const bits = [
		d.lessons ? plural(d.lessons, "lesson", "lessons") : "",
		d.practices ? plural(d.practices, "practice", "practices") : "",
		d.reviews ? plural(d.reviews, "review", "reviews") : "",
		d.done ? `${d.done} ${d.done === 1 ? "section" : "sections"} finished` : "",
		d.logs ? plural(d.logs, "log entry", "log entries") : "",
		d.minutes ? aboutDuration(d.minutes) : "",
	].filter(Boolean);
	return `${shortDayLabel(d.day)}: ${bits.length ? bits.join(", ") : "nothing"}`;
}

/** Pace wording: "about 3 sections a week lately", or the count when slower. */
export function trackPaceLine(finishedLast4Weeks: number, unit: "section" | "problem", _done: boolean): string | null {
	if (finishedLast4Weeks <= 0) return null;
	const pace = finishedLast4Weeks / 4;
	const noun = unit === "problem" ? ["problem", "problems"] : ["section", "sections"];
	if (pace >= 1) {
		const n = Math.round(pace);
		return `about ${n} ${n === 1 ? noun[0] : noun[1]} a week lately`;
	}
	return `${finishedLast4Weeks} ${finishedLast4Weeks === 1 ? noun[0] : noun[1]} in the last 4 weeks`;
}

function sectionsOf(c: CourseView): CourseSectionView[] {
	return c.chapters.flatMap((ch) => ch.sections);
}

function daysBetween(from: string, to: string): number {
	const [fy, fm, fd] = parts(from);
	const [ty, tm, td] = parts(to);
	return Math.round((new Date(ty, tm - 1, td).getTime() - new Date(fy, fm - 1, fd).getTime()) / 86_400_000);
}

function trackRow(view: CourseView, log: readonly LogEntry[], today: string): TrackProgress {
	const summary = summarizeCourse(view);
	const sections = sectionsOf(view);
	const unit = sections.length > 0 && sections.every((s) => s.kind === "problem") ? "problem" : "section";
	const since = addDays(today, -27);
	// A backlog ticked in one sitting is not a pace: at most PACE_DAY_CAP a day count.
	const perDay = new Map<string, number>();
	for (const s of sections) {
		if (!s.doneAt) continue;
		const day = localDay(s.doneAt);
		if (day >= since) perDay.set(day, (perDay.get(day) ?? 0) + 1);
	}
	const finished = [...perDay.values()].reduce((sum, n) => sum + Math.min(PACE_DAY_CAP, n), 0);
	const pacePerWeek = finished / 4;
	const remaining = summary.total - summary.done;
	let weeks: number | null = remaining > 0 && pacePerWeek > 0 ? Math.ceil(remaining / pacePerWeek) : null;
	if (weeks !== null && weeks > 104) weeks = null;
	let last = summary.lastActive;
	for (const e of log) if (e.trackId === view.id && (!last || e.at > last)) last = e.at;
	const quiet = last ? daysBetween(localDay(last), today) : null;
	const nudge = remaining > 0 && quiet !== null && quiet >= 14 ? `No study in ${plural(Math.floor(quiet / 7), "week", "weeks")}` : null;
	return {
		summary,
		lastActivity: last ?? null,
		unit,
		pacePerWeek,
		weeksToFinish: weeks,
		paceLine: remaining > 0 ? trackPaceLine(finished, unit, false) : null,
		estimateLine: weeks === null ? null : `About ${plural(weeks, "week", "weeks")} to go at this pace`,
		nudge,
		href: `/tracks/${encodeURIComponent(view.id)}`,
	};
}

export function buildProgressView(input: ProgressInput): ProgressView {
	const today = localDay(input.now);
	const bucket = new Map<string, Omit<ProgressDay, "level" | "day">>();
	const at = (day: string) => {
		let b = bucket.get(day);
		if (!b) bucket.set(day, (b = { minutes: 0, lessons: 0, practices: 0, reviews: 0, done: 0, logs: 0 }));
		return b;
	};
	const studied = new Set<string>();
	for (const [day, n] of input.activity ?? []) if (n > 0) studied.add(day);

	const items: TimelineItem[] = [];
	const trackTitleOf = new Map(input.courses.map((c) => [c.id, c.title]));

	for (const s of input.sessions) {
		for (const d of s.days) {
			const b = at(d.day);
			b.minutes += d.minutes;
			if (s.kind === "lesson") b.lessons++;
			else if (s.kind === "review") b.reviews++;
			else b.practices++;
			studied.add(d.day);
			items.push({
				id: `session:${s.id}:${d.day}`,
				kind: s.kind,
				label: s.kind === "lesson" ? "Lesson" : s.kind === "review" ? "Review" : "Practice",
				title: s.title,
				...(s.trackTitle ? { trackTitle: s.trackTitle } : {}),
				href: `/chat/${s.id}`,
				...(d.minutes > 0 ? { minutes: d.minutes } : {}),
				at: new Date(d.at).toISOString(),
			});
		}
	}
	for (const view of input.courses) {
		for (const s of sectionsOf(view)) {
			if (!s.doneAt) continue;
			const day = localDay(s.doneAt);
			at(day).done++;
			studied.add(day);
			const problem = s.kind === "problem";
			items.push({
				id: `done:${view.id}:${s.id}`,
				kind: problem ? "solved" : "finished",
				label: problem ? "Solved" : "Finished",
				title: sectionLabel(s),
				trackTitle: view.title,
				href: `/tracks/${encodeURIComponent(view.id)}`,
				...(s.takeaway ? { takeaway: s.takeaway } : {}),
				at: s.doneAt,
			});
		}
	}
	for (const e of input.log) {
		const b = at(e.day);
		b.logs++;
		b.minutes += e.minutes ?? 0;
		studied.add(e.day);
		const trackTitle = e.trackId ? trackTitleOf.get(e.trackId) : undefined;
		items.push({
			id: `log:${e.id}`,
			kind: "log",
			label: LOG_KIND_LABELS[e.kind],
			title: e.what,
			...(trackTitle ? { trackTitle } : {}),
			...(e.trackId && trackTitle ? { href: `/tracks/${encodeURIComponent(e.trackId)}` } : {}),
			...(e.minutes ? { minutes: e.minutes } : {}),
			...(e.takeaway ? { takeaway: e.takeaway } : {}),
			logId: e.id,
			logEntry: e,
			at: e.at,
		});
	}

	// Calendar: Monday-first weeks, the last 26, no days after today.
	const [ty, tm, td] = parts(today);
	const mondayOffset = (new Date(ty, tm - 1, td).getDay() + 6) % 7;
	const first = addDays(today, -mondayOffset - (CALENDAR_WEEKS - 1) * 7);
	const weeks: ProgressDay[][] = [];
	const months: { week: number; label: string }[] = [];
	let lastMonth = -1;
	for (let w = 0; w < CALENDAR_WEEKS; w++) {
		const week: ProgressDay[] = [];
		for (let i = 0; i < 7; i++) {
			const day = addDays(first, w * 7 + i);
			if (day > today) break;
			const b = bucket.get(day) ?? { minutes: 0, lessons: 0, practices: 0, reviews: 0, done: 0, logs: 0 };
			week.push({ day, ...b, level: studyLevel(studied.has(day), b.minutes) });
		}
		const month = parts(addDays(first, w * 7))[1];
		if (month !== lastMonth) {
			// Labels closer than three columns overlap: the newer month wins.
			const previous = months.at(-1);
			if (previous && w - previous.week < 3) months.pop();
			months.push({ week: w, label: MONTHS[month - 1]! });
		}
		lastMonth = month;
		weeks.push(week);
	}

	const streak = streakSummary(studied, today);
	let weekMins = 0;
	for (let i = 0; i < 7; i++) weekMins += bucket.get(addDays(today, -i))?.minutes ?? 0;

	const oldest = addDays(today, -(TIMELINE_DAYS - 1));
	const byDay = new Map<string, TimelineItem[]>();
	for (const item of items) {
		const day = localDay(item.at);
		if (day < oldest || day > today) continue;
		byDay.set(day, [...(byDay.get(day) ?? []), item]);
	}
	const timeline: TimelineDay[] = [...byDay.entries()]
		.sort(([a], [b]) => b.localeCompare(a))
		.map(([day, list]) => ({
			day,
			label: day === today || day === addDays(today, -1) ? relativeDay(day, today).replace(/^./, (c) => c.toUpperCase()) : shortDayLabel(day),
			items: list.sort((a, b) => b.at.localeCompare(a.at)),
		}));

	const tracks = input.courses
		.filter((c) => c.available && !c.archived)
		.map((c) => trackRow(c, input.log, today))
		.sort((a, b) => (b.lastActivity ?? "").localeCompare(a.lastActivity ?? ""));

	return {
		today,
		week: { days: streak.lastSevenDays, minutes: weekMins, goalMinutes: input.weeklyHours * 60 },
		streak,
		calendar: { weeks, months },
		tracks,
		timeline,
		empty: studied.size === 0,
	};
}

/** The timeline cut to items with a takeaway (days left empty are dropped). */
export function takeawaysOnly(timeline: readonly TimelineDay[]): TimelineDay[] {
	return timeline.map((d) => ({ ...d, items: d.items.filter((i) => i.takeaway) })).filter((d) => d.items.length > 0);
}
