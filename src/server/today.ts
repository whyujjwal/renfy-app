/**
 * The Today page's data (Renfy): sessions, learner activity per day, every
 * course being taken and the study settings, composed into the pure page
 * model (src/core/today.ts) with the day's workout.
 *
 * Activity = the learner's own actions: messages they sent (user turns and
 * answers to the tutor's questions), section ticks, reviews and practice
 * started. Sessions untouched for longer than the calendar window are skipped.
 */
import { buildTodayView, type TodaySession, type TodayView } from "../core/today.ts";
import { localDay } from "../core/study.ts";
import { readCourseProgressFor } from "../store/courses.ts";
import { courseViews } from "./courses.ts";
import { effectiveSettings, stores } from "./stores.ts";

// A year of history feeds the streak; older sessions are skipped.
const WINDOW_DAYS = 365;

export function todayView(now = new Date()): TodayView {
	const summaries = stores.chatStore.listChats();
	const sessions: TodaySession[] = summaries.map((c) => ({
		id: c.id,
		title: c.title,
		updatedAt: c.updatedAt,
		kind: c.kind === "practice" ? "practice" : "teach",
		messageCount: c.messageCount,
		pendingQuestion: c.pendingQuestion,
		pendingProblem: c.pendingProblem,
	}));

	const activity = new Map<string, number>();
	const bump = (at: number | string) => {
		const day = localDay(at);
		activity.set(day, (activity.get(day) ?? 0) + 1);
	};
	const cutoff = now.getTime() - WINDOW_DAYS * 86_400_000;
	for (const summary of summaries) {
		if (Date.parse(summary.updatedAt) < cutoff) continue;
		const record = stores.chatStore.getChat(summary.id);
		for (const message of record?.messages ?? []) {
			const m = message as { role?: string; timestamp?: unknown };
			if ((m.role === "user" || m.role === "toolResult") && typeof m.timestamp === "number") bump(m.timestamp);
		}
	}
	const courses = courseViews();
	for (const course of courses) {
		for (const entry of Object.values(readCourseProgressFor(course.id).sections)) {
			if (entry.doneAt) bump(entry.doneAt);
			for (const at of [...(entry.reviews ?? []), ...(entry.practices ?? [])]) bump(at);
		}
	}

	const { study } = effectiveSettings();
	return buildTodayView({ now, sessions, activity, courses, study });
}
