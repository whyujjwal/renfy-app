/**
 * The Progress page's data (Renfy learning centre): sessions, tracks, the
 * learning log and the weekly goal, composed into the pure view
 * (src/core/progress.ts).
 */
import { buildProgressView, type ProgressView } from "../core/progress.ts";
import { readLogEntries } from "../store/learning-log.ts";
import { courseViews } from "./courses.ts";
import { collectStudyActivity } from "./study-activity.ts";
import { effectiveSettings } from "./stores.ts";

export function progressView(now = new Date()): ProgressView {
	const courses = courseViews({ includeArchived: true });
	const { activity, sessions } = collectStudyActivity(now, courses);
	return buildProgressView({
		now,
		weeklyHours: effectiveSettings().study.weeklyHours,
		sessions,
		courses,
		log: readLogEntries(),
		activity,
	});
}
