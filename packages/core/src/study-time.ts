/**
 * STUDY TIME (Renfy learning centre): an estimate, never a measurement.
 * A session's time on a day is 2 minutes for the first message plus the gaps
 * between consecutive messages that day, each gap capped at 10 minutes (a
 * tab left open is not study). Ticks add no time and nothing invents any:
 * a day counts only if the learner said something. Present it as "about".
 */
import { addDays, localDay } from "./study.ts";

export const FIRST_MESSAGE_MINUTES = 2;
export const GAP_CAP_MINUTES = 10;

/** The slice of a message the estimate reads. */
export interface TimedMessage {
	role?: string;
	timestamp?: unknown;
}

/** Estimated minutes per local day for one session's messages. */
export function estimateMinutesByDay(messages: readonly TimedMessage[]): Map<string, number> {
	const stamps = messages
		.flatMap((m) => (typeof m.timestamp === "number" && Number.isFinite(m.timestamp) ? [{ t: m.timestamp, learner: m.role === "user" || m.role === "toolResult" }] : []))
		.sort((a, b) => a.t - b.t);
	const byDay = new Map<string, { minutes: number; last: number; learner: boolean }>();
	for (const { t, learner } of stamps) {
		const day = localDay(t);
		const run = byDay.get(day);
		if (!run) {
			byDay.set(day, { minutes: FIRST_MESSAGE_MINUTES, last: t, learner });
			continue;
		}
		run.minutes += Math.min((t - run.last) / 60_000, GAP_CAP_MINUTES);
		run.last = t;
		run.learner ||= learner;
	}
	const out = new Map<string, number>();
	for (const [day, run] of byDay) if (run.learner) out.set(day, Math.round(run.minutes));
	return out;
}

/** Minutes over the 7 days ending today. */
export function weekMinutes(minutesByDay: ReadonlyMap<string, number>, today: string): number {
	let total = 0;
	for (let i = 0; i < 7; i++) total += minutesByDay.get(addDays(today, -i)) ?? 0;
	return total;
}
