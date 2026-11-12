/**
 * Learner days. The API process runs with TZ=UTC, so @renfy/core's localDay
 * (which uses the host zone) would give UTC days. Everything a learner sees is
 * converted here, with their own time zone.
 *
 *   learnerToday("Asia/Kolkata", now)  -> "2026-03-11"
 *   dayInZone(isoTimestamp, tz)        -> the day that timestamp fell on for that learner
 *   wallClockIso(isoTimestamp, tz)     -> an ISO string whose UTC fields read as the learner's wall
 *                                         clock, so core's localDay() on it gives the learner's day
 */

const formatters = new Map<string, Intl.DateTimeFormat>();

export function isValidTimeZone(tz: unknown): tz is string {
	if (typeof tz !== "string" || tz.length === 0 || tz.length > 64) return false;
	try {
		new Intl.DateTimeFormat("en-US", { timeZone: tz });
		return true;
	} catch {
		return false;
	}
}

function formatter(tz: string): Intl.DateTimeFormat {
	const zone = isValidTimeZone(tz) ? tz : "UTC";
	let f = formatters.get(zone);
	if (!f) {
		f = new Intl.DateTimeFormat("en-US", {
			timeZone: zone,
			hourCycle: "h23",
			year: "numeric",
			month: "2-digit",
			day: "2-digit",
			hour: "2-digit",
			minute: "2-digit",
			second: "2-digit",
		});
		formatters.set(zone, f);
	}
	return f;
}

interface Parts {
	y: number;
	m: number;
	d: number;
	h: number;
	min: number;
	s: number;
}

function partsOf(ms: number, tz: string): Parts {
	const out: Record<string, number> = {};
	for (const p of formatter(tz).formatToParts(new Date(ms))) {
		if (p.type !== "literal") out[p.type] = Number(p.value);
	}
	return { y: out.year!, m: out.month!, d: out.day!, h: out.hour! % 24, min: out.minute!, s: out.second! };
}

const pad = (n: number, width = 2) => String(n).padStart(width, "0");

function msOf(at: Date | string): number {
	const ms = at instanceof Date ? at.getTime() : Date.parse(at);
	if (!Number.isFinite(ms)) throw new RangeError(`not a date: ${String(at)}`);
	return ms;
}

/** The learner's calendar day (YYYY-MM-DD) for a moment. */
export function dayInZone(at: Date | string, timeZone: string): string {
	const p = partsOf(msOf(at), timeZone);
	return `${pad(p.y, 4)}-${pad(p.m)}-${pad(p.d)}`;
}

/** What day it is for this learner right now. */
export function learnerToday(timeZone: string, now: Date): string {
	return dayInZone(now, timeZone);
}

/** Milliseconds to add to a UTC instant to read the learner's wall clock as if it were UTC. */
function offsetMs(ms: number, tz: string): number {
	const p = partsOf(ms, tz);
	return Date.UTC(p.y, p.m - 1, p.d, p.h, p.min, p.s) - Math.floor(ms / 1000) * 1000;
}

/**
 * The moment shifted so its UTC date and time equal the learner's local date and time.
 * Hand these to core functions that call localDay() on a timestamp.
 */
export function wallClockIso(at: Date | string, timeZone: string): string {
	const ms = msOf(at);
	return new Date(ms + offsetMs(ms, timeZone)).toISOString();
}

export function wallClockDate(at: Date | string, timeZone: string): Date {
	return new Date(wallClockIso(at, timeZone));
}

/** "12 December" in the learner's zone. */
export function dayAndMonth(at: Date, timeZone: string): string {
	const zone = isValidTimeZone(timeZone) ? timeZone : "UTC";
	return new Intl.DateTimeFormat("en-GB", { timeZone: zone, day: "numeric", month: "long" }).format(at);
}
