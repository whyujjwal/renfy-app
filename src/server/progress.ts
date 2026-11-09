/**
 * The Progress page's data (Renfy learning centre): sessions, tracks, the
 * learning log and the weekly goal, composed into the pure view
 * (src/core/progress.ts).
 */
import { buildProgressView, type ProgressView } from "../core/progress.ts";
import { readLogEntries } from "../store/learning-log.ts";
import { courseViews } from "./courses.ts";
import { collectStudyActivity } from "./study-activity.ts";
import { effectiveSettings, stores } from "./stores.ts";

export function progressView(now = new Date()): ProgressView {
	const summaries = stores.chatStore.listChats();
	const courses = courseViews({ includeArchived: true }, summaries);
	const { activity, sessions } = collectStudyActivity(now, courses, summaries);
	return buildProgressView({
		now,
		weeklyHours: effectiveSettings().study.weeklyHours,
		sessions,
		courses,
		log: readLogEntries(),
		activity,
	});
}
