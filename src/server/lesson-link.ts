/**
 * The lesson link for one session (Renfy mind gym): every track being taken
 * and the Today view, composed into the pure link (src/core/lesson-link.ts)
 * that the session's header shows. Review sessions come from the saved
 * progress, because the track view does not list them.
 */
import { lessonLink, type LessonLink, type ReviewSessionRef } from "../core/lesson-link.ts";
import { readCourseProgressFor } from "../store/courses.ts";
import { courseViews } from "./courses.ts";
import { todayView } from "./today.ts";

/** Every spaced-review session the saved progress of these tracks records. */
function reviewSessionsOf(courseIds: readonly string[]): ReviewSessionRef[] {
	const found: ReviewSessionRef[] = [];
	for (const courseId of courseIds) {
		for (const [sectionId, entry] of Object.entries(readCourseProgressFor(courseId).sections)) {
			// `reviews` holds when each session in `reviewChatIds` started, in the same order.
			(entry.reviewChatIds ?? []).forEach((chatId, i) => {
				const startedAt = entry.reviews?.[i];
				found.push({ chatId, courseId, sectionId, ...(startedAt ? { startedAt } : {}) });
			});
		}
	}
	return found;
}

/** The track and section this session belongs to, or null when it belongs to none. */
export function lessonLinkFor(chatId: string): LessonLink | null {
	const courses = courseViews();
	return lessonLink(chatId, { courses, today: todayView(), reviewSessions: reviewSessionsOf(courses.map((c) => c.id)) });
}
