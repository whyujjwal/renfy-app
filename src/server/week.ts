/**
 * The week in review's data (Renfy): the same sessions, tracks and log the
 * Progress page reads, cut to one week, plus that week's reflection.
 */
import { buildWeekReview, resolveWeekStart, type WeekReview } from "../core/week-review.ts";
import { localDay } from "../core/study.ts";
import { readLogEntries } from "../store/learning-log.ts";
import { readReflection, writeReflection } from "../store/reflections.ts";
import { courseViews } from "./courses.ts";
import { collectStudyActivity } from "./study-activity.ts";
import { effectiveSettings, stores } from "./stores.ts";

export function weekReview(of?: string | null, now = new Date()): WeekReview {
	const summaries = stores.chatStore.listChats();
	const courses = courseViews({ includeArchived: true }, summaries);
	const { activity, sessions } = collectStudyActivity(now, courses, summaries);
	const weekStart = resolveWeekStart(of, localDay(now));
	return buildWeekReview({
		now,
		of: weekStart,
		weeklyHours: effectiveSettings().study.weeklyHours,
		sessions,
		courses,
		log: readLogEntries(),
		activity,
		reflection: readReflection(weekStart),
	});
}

/** Save the reflection for the week holding `of`; returns what was kept. */
export function saveWeekReflection(of: string | null | undefined, text: unknown, now = new Date()): { weekStart: string; reflection: string } {
	const weekStart = resolveWeekStart(of, localDay(now));
	return { weekStart, reflection: writeReflection(weekStart, text) };
}
