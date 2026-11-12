import type { ProgressDay, TimelineDay } from "@renfy/core/progress";

export type Level = 0 | 1 | 2 | 3 | 4;

/** "#rrggbb" to an rgba() string. */
export function withAlpha(hex: string, alpha: number): string {
	const m = /^#([0-9a-f]{6})$/i.exec(hex);
	if (!m) return hex;
	const n = parseInt(m[1]!, 16);
	return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

const ALPHAS = [0, 0.28, 0.5, 0.74, 1] as const;

/** Four blues for a studied day, a quiet fill for a day with nothing. */
export function levelColor(level: number, primary: string, empty: string): string {
	const l = Math.max(0, Math.min(4, Math.round(level)));
	return l === 0 ? empty : withAlpha(primary, ALPHAS[l]!);
}

/** Pads every column to 7 cells (Monday first) so the grid lines up; days after today become null. */
export function gridColumns<T extends { day: string; level: number }>(weeks: readonly (readonly T[])[]): (T | null)[][] {
	return weeks.map((w) => Array.from({ length: 7 }, (_, i) => w[i] ?? null));
}

export interface Cell {
	day: string;
	level: Level;
}

/**
 * A list of studied days (Profile) as Monday-first columns ending with the week of `today`.
 * `weeks` columns; days after today are null.
 */
export function gridFromDays(days: readonly { day: string; level: number }[], today: string, weeks = 26): (Cell | null)[][] {
	const level = new Map(days.map((d) => [d.day, Math.max(0, Math.min(4, d.level)) as Level]));
	const [y, m, d] = today.split("-").map(Number) as [number, number, number];
	const todayDate = new Date(Date.UTC(y, m - 1, d));
	const mondayOffset = (todayDate.getUTCDay() + 6) % 7;
	const start = todayDate.getTime() - (mondayOffset + (weeks - 1) * 7) * 86_400_000;
	const out: (Cell | null)[][] = [];
	for (let w = 0; w < weeks; w++) {
		const col: (Cell | null)[] = [];
		for (let i = 0; i < 7; i++) {
			const t = new Date(start + (w * 7 + i) * 86_400_000);
			const day = t.toISOString().slice(0, 10);
			col.push(day > today ? null : { day, level: level.get(day) ?? 0 });
		}
		out.push(col);
	}
	return out;
}

export function weekLine(w: { days: number; minutes: number; goalMinutes: number }): string {
	const hours = (m: number) => (m < 60 ? `${m} min` : `${Math.round((m / 60) * 10) / 10} h`);
	const days = w.days === 1 ? "1 day" : `${w.days} days`;
	return `${days} studied, ${hours(w.minutes)} of ${hours(w.goalMinutes)} planned.`;
}

export function streakLine(s: { current: number; studiedToday: boolean }): string {
	if (s.current <= 0) return "Study today to start a run of days.";
	const run = s.current === 1 ? "1 day in a row" : `${s.current} days in a row`;
	return s.studiedToday ? `You have studied ${run}.` : `You studied ${run} up to yesterday. Today keeps it going.`;
}

/** The timeline with only takeaways, or everything. Empty days drop out. */
export function visibleTimeline(days: readonly TimelineDay[], takeawaysOnly: boolean): TimelineDay[] {
	if (!takeawaysOnly) return [...days];
	return days.map((d) => ({ ...d, items: d.items.filter((i) => Boolean(i.takeaway)) })).filter((d) => d.items.length > 0);
}

export function dayMinutes(d: Pick<ProgressDay, "minutes">): number {
	return d.minutes;
}

export const LOG_KINDS = [
	{ value: "read", label: "Read" },
	{ value: "watch", label: "Watched" },
	{ value: "practice", label: "Practised" },
	{ value: "build", label: "Built" },
	{ value: "other", label: "Other" },
] as const;

/** The body for a new log entry, or an error sentence. */
export function logBody(f: { kind: string; what: string; minutes: string; takeaway: string }):
	| { ok: true; body: { kind: "read" | "watch" | "practice" | "build" | "other"; what: string; minutes?: number; takeaway?: string } }
	| { ok: false; error: string } {
	const what = f.what.trim();
	if (!what) return { ok: false, error: "Say what you did." };
	const kind = LOG_KINDS.find((k) => k.value === f.kind)?.value ?? "other";
	const body: { kind: typeof kind; what: string; minutes?: number; takeaway?: string } = { kind, what: what.slice(0, 200) };
	if (f.minutes.trim()) {
		const n = Number(f.minutes);
		if (!Number.isInteger(n) || n < 1 || n > 600) return { ok: false, error: "Minutes should be a whole number from 1 to 600." };
		body.minutes = n;
	}
	const takeaway = f.takeaway.trim();
	if (takeaway) body.takeaway = takeaway.slice(0, 500);
	return { ok: true, body };
}

/** Joins sentences with a space, giving each a full stop when it has none. */
export function sentences(parts: readonly (string | null | undefined)[]): string {
	return parts
		.filter((p): p is string => Boolean(p && p.trim()))
		.map((p) => (/[.!?]$/.test(p.trim()) ? p.trim() : `${p.trim()}.`))
		.join(" ");
}
