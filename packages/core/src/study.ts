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
 * practice session 1, 3, 7, 14, 30 and 60 days later, each gap counted from the
 * previous review (or the tick) and picked by the ladder step. At step 6 it rests.
 */
export const REVIEW_INTERVAL_DAYS = [1, 3, 7, 14, 30, 60] as const;

export type ReviewVerdict = "got" | "shaky" | "lost";
export type Sure = 1 | 2 | 3; // Not sure, Fairly sure, Very sure
/** One per entry in `reviews`, same order. null = a review from before results existed. */
export type ReviewResult = { sure?: Sure; verdict?: ReviewVerdict; note?: string; early?: true } | null;
export const REVIEW_STEPS = 6;

export interface ReviewState {
	dueOn: string | null;
	due: boolean;
	/** How far up the review ladder the section is, 0 to 6. */
	step: number;
	total: number;
	/** The same as `step`, for the "Review N of 6" label. */
	completed: number;
}

/**
 * Where a ticked section sits on the review ladder. Each review moves it by its
 * result: got it goes up a step, shaky stays, lost goes down. A review with no
 * result (from before results existed) counts as one step; an early one counts
 * for nothing. The step picks the gap to the next review.
 */
export function reviewState(
	doneAt: string | undefined,
	reviews: readonly string[],
	results: readonly ReviewResult[],
	today: string,
): ReviewState | null {
	if (!doneAt) return null;
	let step = 0;
	let latest: { at: string; verdict?: ReviewVerdict } | null = null;
	reviews.forEach((at, i) => {
		const result = results[i] ?? null;
		if (result === null) step += 1;
		else if (result.early === true) return;
		else if (result.verdict === "got") step += 1;
		else if (result.verdict === "lost") step -= 1;
		step = Math.min(REVIEW_STEPS, Math.max(0, step));
		latest = { at, verdict: result?.verdict };
	});
	const total = REVIEW_INTERVAL_DAYS.length;
	if (step >= REVIEW_STEPS) return { dueOn: null, due: false, step, total, completed: step };
	const last = latest as { at: string; verdict?: ReviewVerdict } | null;
	const from = localDay(last ? last.at : doneAt);
	const dueOn = last?.verdict === "lost" ? addDays(from, 1) : addDays(from, REVIEW_INTERVAL_DAYS[step]!);
	return { dueOn, due: dueOn <= today, step, total, completed: step };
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
