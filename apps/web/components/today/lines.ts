import { trackColor, type TrackColorName } from "@renfy/tokens";
import type { CourseSectionView, CourseSummary } from "@renfy/core/course";
import { agoLabel } from "@renfy/core/sessions";
import type { StreakSummary } from "@renfy/core/study";
import type { SetKey, TodaySet } from "@renfy/core/today-sets";
import type { Workout } from "@renfy/core/workout";
import type { EquipmentKind } from "@/components/ui/equipment";

/** "about 45 minutes", "about 2 hours". */
export function readingLeft(minutes: number): string {
	if (minutes < 60) return `about ${minutes} ${minutes === 1 ? "minute" : "minutes"}`;
	const hours = Math.round(minutes / 60);
	return `about ${hours} ${hours === 1 ? "hour" : "hours"}`;
}

/** A section's name in a sentence: "Chapter 1, Introduction" or "2.1 Data Manipulation". */
export function sectionName(s: Pick<CourseSectionView, "id" | "chapter" | "title" | "isIntro">): string {
	if (s.chapter === 0) return s.title;
	return s.isIntro ? `Chapter ${s.chapter}, ${s.title}` : `${s.id} ${s.title}`;
}

/** "Good morning" before noon, "Good afternoon" before six, "Good evening" after. */
export function greetingFor(hour: number): "Good morning" | "Good afternoon" | "Good evening" {
	if (hour < 12) return "Good morning";
	if (hour < 18) return "Good afternoon";
	return "Good evening";
}

/** "Good morning, Maya. Tuesday 10 November." With no name: the date alone. */
export function greetingLine(name: string, hour: number, dateLabel: string): string {
	const who = name.trim();
	return who ? `${greetingFor(hour)}, ${who}. ${dateLabel}.` : dateLabel;
}

/** The week, said plainly. */
export function weekLine(streak: StreakSummary): string {
	const { current, lastSevenDays, studiedToday } = streak;
	const days = `You studied ${lastSevenDays} of the last 7 days.`;
	if (current >= 2) return `${days} That is ${current} days in a row${studiedToday ? "" : ". Study today to keep it going"}.`;
	if (lastSevenDays === 0) return "No study this week yet. One short workout starts a streak.";
	return days;
}

/** "About 45 minutes today." */
export function workoutLine(minutes: number): string {
	if (minutes === 0) return "Nothing planned yet.";
	const text = readingLeft(minutes);
	return `${text[0]!.toUpperCase()}${text.slice(1)} today.`;
}

/** Each set's planned minutes today; 0 for a set with nothing in it. */
export function setMinutes(workout: Pick<Workout, "warmup" | "main" | "cooldown">): Record<SetKey, number> {
	return { warmup: workout.warmup.minutes, main: workout.main?.minutes ?? 0, cooldown: workout.cooldown?.minutes ?? 0 };
}

/**
 * The day's planned minutes, and the planned minutes of the sets already done today. It is not
 * time spent: a set counts in full once it is done.
 */
export function plannedMinutes(workout: Pick<Workout, "warmup" | "main" | "cooldown">, sets: readonly Pick<TodaySet, "key" | "state">[]): { done: number; total: number } {
	const each = setMinutes(workout);
	const total = each.warmup + each.main + each.cooldown;
	const done = sets.filter((s) => s.state === "done").reduce((sum, s) => sum + each[s.key], 0);
	return { done, total };
}

/** "just now", "5m ago", "3h ago", "2d ago", "1w ago", "2mo ago": how long ago a session was. */
export function timeAgo(iso: string, now = new Date()): string {
	// The same labels as the sidebar's sessions list. Never a raw date.
	if (!Number.isFinite(new Date(iso).getTime())) return "just now";
	return agoLabel(iso, now);
}

/** The picture and colour that stand for a track, the same on every page. */
export function trackGear(track: Pick<CourseSummary, "id" | "unit">): { kind: EquipmentKind; color: TrackColorName } {
	const color = trackColor(track.id);
	return { kind: track.unit === "problem" ? "cube" : `book-closed-${color}`, color };
}

export const DIFFICULTY_LABEL = { easy: "Easy", medium: "Medium", hard: "Hard" } as const;
