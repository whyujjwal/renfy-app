/**
 * The Today page's data (LAMPLIGHT redesign, learning fork): sessions,
 * learner activity per day, and the D2L course, composed into the pure
 * page model (src/core/today.ts).
 *
 * Activity = the learner's own actions: messages they sent (user turns and
 * answers to the tutor's questions), section ticks and reviews started.
 * Sessions untouched for longer than the calendar window are skipped.
 */
import { buildTodayView, type TodaySession, type TodayView } from "../core/today.ts";
import { localDay } from "../core/study.ts";
import { readCourseProgress } from "../store/course.ts";
import { courseView } from "./course.ts";
import { stores } from "./stores.ts";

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
	for (const entry of Object.values(readCourseProgress().sections)) {
		if (entry.doneAt) bump(entry.doneAt);
		for (const at of entry.reviews ?? []) bump(at);
	}

	return buildTodayView({ now, sessions, activity, course: courseView() });
}
