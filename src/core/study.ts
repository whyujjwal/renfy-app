/**
 * STUDY HABITS (LAMPLIGHT redesign, learning fork): the pure half of the
 * Today page — which days the learner studied, the streak those days make,
 * the activity calendar, and when a finished D2L section is due for review.
 *
 * Days are local calendar dates ("YYYY-MM-DD"); callers convert timestamps
 * with `localDay` so a late-night session counts for the night it happened.
 */

/** A local calendar day for a timestamp (ms since epoch or ISO string). */
export function localDay(at: number | string | Date): string {
	const d = at instanceof Date ? at : new Date(at);
	const y = d.getFullYear();
	const m = String(d.getMonth() + 1).padStart(2, "0");
	const day = String(d.getDate()).padStart(2, "0");
	return `${y}-${m}-${day}`;
}

/** The local day `n` days after `day` (negative goes back). */
export function addDays(day: string, n: number): string {
	const [y, m, d] = day.split("-").map(Number) as [number, number, number];
	return localDay(new Date(y, m - 1, d + n));
}

export interface StreakSummary {
	/** Consecutive study days ending today, or ending yesterday when today
	 *  has nothing yet (the streak is still alive until today ends). */
	current: number;
	longest: number;
	studiedToday: boolean;
	/** Distinct study days in the last 7 days, today included. */
	lastSevenDays: number;
}

export function streakSummary(days: Iterable<string>, today: string): StreakSummary {
	const set = new Set(days);
	const studiedToday = set.has(today);
	let current = 0;
	for (let day = studiedToday ? today : addDays(today, -1); set.has(day); day = addDays(day, -1)) current++;
	let longest = 0;
	for (const day of set) {
		if (set.has(addDays(day, -1))) continue; // not the start of a run
		let run = 0;
		for (let d = day; set.has(d); d = addDays(d, 1)) run++;
		longest = Math.max(longest, run);
	}
	let lastSevenDays = 0;
	for (let i = 0; i < 7; i++) if (set.has(addDays(today, -i))) lastSevenDays++;
	return { current, longest, studiedToday, lastSevenDays };
}

export interface WeekDay {
	day: string;
	/** "M", "T", … for the day of the week. */
	letter: string;
	studied: boolean;
	isToday: boolean;
}

const WEEKDAY_LETTERS = ["M", "T", "W", "T", "F", "S", "S"];

/** The last seven days, oldest first, ending today: which ones had study. */
export function lastSevenDays(studied: ReadonlySet<string>, today: string): WeekDay[] {
	return Array.from({ length: 7 }, (_, i) => {
		const day = addDays(today, i - 6);
		const [y, m, d] = day.split("-").map(Number) as [number, number, number];
		return {
			day,
			letter: WEEKDAY_LETTERS[(new Date(y, m - 1, d).getDay() + 6) % 7]!,
			studied: studied.has(day),
			isToday: day === today,
		};
	});
}

/**
 * Spaced review: after a section is ticked done, it comes back for a short
 * practice session 1, 3, 7, 14, 30 and 60 days later — each interval counted
 * from the previous review (or the tick). After the last one it rests.
 */
export const REVIEW_INTERVAL_DAYS = [1, 3, 7, 14, 30, 60] as const;

export interface ReviewState {
	/** Local day the next review is due, or null when every review is done. */
	dueOn: string | null;
	due: boolean;
	/** Reviews completed so far (sessions started). */
	completed: number;
	total: number;
}

export function reviewState(doneAt: string | undefined, reviews: readonly string[], today: string): ReviewState | null {
	if (!doneAt) return null;
	const total = REVIEW_INTERVAL_DAYS.length;
	const completed = reviews.length;
	if (completed >= total) return { dueOn: null, due: false, completed, total };
	const from = completed === 0 ? localDay(doneAt) : localDay(reviews[completed - 1]!);
	const dueOn = addDays(from, REVIEW_INTERVAL_DAYS[completed]!);
	return { dueOn, due: dueOn <= today, completed, total };
}

/** "today", "yesterday", "3 days ago", "in 2 days", or a short date. */
export function relativeDay(day: string, today: string): string {
	if (day === today) return "today";
	if (day === addDays(today, -1)) return "yesterday";
	if (day === addDays(today, 1)) return "tomorrow";
	const [y, m, d] = day.split("-").map(Number) as [number, number, number];
	const [ty, tm, td] = today.split("-").map(Number) as [number, number, number];
	const diff = Math.round((new Date(y, m - 1, d).getTime() - new Date(ty, tm - 1, td).getTime()) / 86_400_000);
	if (diff < 0 && diff >= -13) return `${-diff} days ago`;
	if (diff > 0 && diff <= 13) return `in ${diff} days`;
	return new Date(y, m - 1, d).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}
