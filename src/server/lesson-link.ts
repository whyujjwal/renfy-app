/**
 * The lesson link for one session (Renfy mind gym): every track being taken
 * and the Today view, composed into the pure link (src/core/lesson-link.ts)
 * that the session's header shows. Review sessions come from the saved
 * progress, because the track view does not list them.
 */
import { lessonLink, type LessonLink, type ReviewSessionRef } from "../core/lesson-link.ts";
import { lessonFacts, type LessonFacts } from "../core/lesson-facts.ts";
import { readCourseProgressFor } from "../store/courses.ts";
import { courseViews } from "./courses.ts";
import { stores } from "./stores.ts";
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

/**
 * The lesson link of a session, and, only when asked for, the numbers the finish
 * panel adds (minutes, checks, first ever, next review). The track views and the
 * Today view are built once and shared; the session itself is read only for the facts.
 */
export function lessonLinkWithFacts(chatId: string, opts: { facts?: boolean } = {}): { link: LessonLink | null; facts: LessonFacts | null } {
	const courses = courseViews();
	const today = todayView();
	const link = lessonLink(chatId, { courses, today, reviewSessions: reviewSessionsOf(courses.map((c) => c.id)) });
	if (!link || !opts.facts) return { link, facts: null };
	const messages = (stores.chatStore.getChat(chatId)?.messages ?? []) as Parameters<typeof lessonFacts>[0]["messages"];
	return { link, facts: lessonFacts({ today: today.today, messages, courses, courseId: link.track.id, sectionId: link.section.id }) };
}

/** The track and section this session belongs to, or null when it belongs to none. */
export function lessonLinkFor(chatId: string): LessonLink | null {
	return lessonLinkWithFacts(chatId).link;
}
