/**
 * The Today page's data (Renfy): sessions, learner activity per day, every
 * course being taken and the study settings, composed into the pure page
 * model (src/core/today.ts) with the day's workout.
 *
 * Activity = the learner's own actions (src/server/study-activity.ts):
 * messages they sent, section ticks, reviews and practice started, and
 * learning log entries.
 */
import { buildTodayView, type TodaySession, type TodayView } from "../core/today.ts";
import { courseViews } from "./courses.ts";
import { collectStudyActivity } from "./study-activity.ts";
import { recallView } from "./recall.ts";
import { effectiveSettings, stores } from "./stores.ts";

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

	const courses = courseViews({}, summaries);
	const { activity, minutes } = collectStudyActivity(now, courses, summaries);

	const { study } = effectiveSettings();
	return buildTodayView({ now, sessions, activity, courses, study, minutesByDay: minutes, recallDue: recallView(now, undefined, summaries).due });
}
