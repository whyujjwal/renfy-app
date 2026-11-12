/**
 * Dates for the demo data, all relative to "now" and to the learner's own time zone, the way the app reads them.
 * `day(3)` is the learner's calendar day three days ago; `at(3, 19, 40)` is 19:40 on that day, as a real instant.
 */
import { addDays } from "@renfy/core/study";
import { dayInZone, isValidTimeZone, wallClockIso } from "../../src/lib/time.ts";

export class Clock {
	readonly timeZone: string;
	/** The learner's calendar day right now. */
	readonly today: string;

	constructor(
		readonly now: Date,
		timeZone: string,
	) {
		this.timeZone = isValidTimeZone(timeZone) ? timeZone : "UTC";
		this.today = dayInZone(now, this.timeZone);
	}

	/** The learner's day `n` days ago (0 is today). */
	day(n: number): string {
		return addDays(this.today, -n);
	}

	/** A wall-clock time on a learner's day, as an instant. Never later than now. */
	at(daysAgo: number, hour: number, minute = 0): Date {
		const d = instantOf(this.day(daysAgo), hour, minute, this.timeZone);
		return d.getTime() > this.now.getTime() ? this.now : d;
	}

	/** Midnight at the start of the learner's today. */
	get startOfToday(): Date {
		return instantOf(this.today, 0, 0, this.timeZone);
	}
}

/** The instant at which the clocks in `timeZone` read `day` `hour`:`minute`. */
export function instantOf(day: string, hour: number, minute: number, timeZone: string): Date {
	const [y, m, d] = day.split("-").map(Number) as [number, number, number];
	const wanted = Date.UTC(y, m - 1, d, hour, minute);
	let ms = wanted;
	// The zone's offset depends on the instant, so settle on it in a couple of steps.
	for (let i = 0; i < 3; i++) ms += wanted - Date.parse(wallClockIso(new Date(ms), timeZone));
	return new Date(ms);
}
