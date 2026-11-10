/**
 * The Profile page's data (Renfy): the tracks, the progress view and the
 * profile settings, composed into the pure view (src/core/profile.ts).
 */
import type { CourseView } from "../core/course.ts";
import { buildProfile, type ProfileSettings, type ProfileView } from "../core/profile.ts";
import { localDay } from "../core/study.ts";
import { readLogEntries } from "../store/learning-log.ts";
import { readProfileSettings } from "../store/profile.ts";
import { courseViews } from "./courses.ts";
import { isHosted } from "./platform.ts";
import { progressView } from "./progress.ts";
import { stores } from "./stores.ts";

/** The earliest of any section's finish day, chat start day or log day. */
export function earliestDay(courses: readonly CourseView[], chatCreatedAt: readonly string[], logDays: readonly string[]): string | null {
	const days: string[] = [...logDays];
	for (const c of courses) for (const ch of c.chapters) for (const s of ch.sections) if (s.doneAt) days.push(localDay(s.doneAt));
	for (const at of chatCreatedAt) if (at) days.push(localDay(at));
	return days.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort()[0] ?? null;
}

export function profileView(now = new Date()): { view: ProfileView; settings: ProfileSettings; hosted: boolean } {
	const summaries = stores.chatStore.listChats();
	const courses = courseViews({ includeArchived: true }, summaries);
	const log = readLogEntries();
	const firstDay = earliestDay(courses, summaries.map((c) => c.createdAt), log.map((e) => e.day));
	const view = buildProfile({ courses, progress: progressView(now), today: localDay(now), firstDay });
	return { view, settings: readProfileSettings(), hosted: isHosted() };
}
