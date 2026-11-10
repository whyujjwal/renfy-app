/**
 * Starting course sessions from the course pages and the Today page (Renfy):
 * create the session under its short course title, hand the full prompt to
 * the chat page as its opening message, and remember the session on its
 * section. Returns the chat URL to navigate to.
 */
import { startFailure } from "@/components/budget-refusal";
import { clearOpeningPrompt, stashOpeningPrompt } from "@/components/opening-prompt";
import {
	courseLessonPrompt,
	coursePracticePrompt,
	coursePracticeTitle,
	courseReviewPrompt,
	courseReviewTitle,
	courseSessionTitle,
	type CourseSection,
	type CourseView,
	type Sure,
} from "@/src/core";

export const START_FAILURE = "Couldn’t start the session. Try again.";

/** What starting a session needs to know about its course. */
export type CourseRef = Pick<CourseView, "id" | "code" | "title" | "url" | "origin" | "materials" | "background">;

async function startSession(
	course: CourseRef,
	section: CourseSection,
	session: { title: string; kind?: "practice"; opening: string },
	linkAs: "chatId" | "reviewChatId" | "practiceChatId",
	fetchLike: typeof fetch,
	extra: { reviewSure?: Sure } = {},
): Promise<string> {
	const res = await fetchLike("/api/chats", {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({ title: session.title, ...(session.kind ? { kind: session.kind } : {}) }),
	});
	if (!res.ok) throw await startFailure(res, START_FAILURE);
	const { id } = (await res.json()) as { id?: unknown };
	if (typeof id !== "string" || !/^[A-Za-z0-9_-]+$/.test(id)) throw new Error(START_FAILURE);
	if (!stashOpeningPrompt(id, session.opening)) {
		clearOpeningPrompt(id);
		throw new Error(START_FAILURE);
	}
	// Remember the session on its section. Best effort for lessons (the
	// title ties them too); for reviews and practice this is the record.
	await fetchLike(`/api/courses/${encodeURIComponent(course.id)}`, {
		method: "PUT",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({ sectionId: section.id, [linkAs]: id, ...extra }),
	}).catch(() => undefined);
	return `/chat/${id}`;
}

/** A Teach session for one section. */
export function startCourseLesson(course: CourseRef, section: CourseSection, fetchLike: typeof fetch = fetch): Promise<string> {
	return startSession(course, section, { title: courseSessionTitle(course, section), opening: courseLessonPrompt(course, section) }, "chatId", fetchLike);
}

/** A Practice session that reviews a finished section (spaced review). */
export function startCourseReview(course: CourseRef, section: CourseSection, fetchLike: typeof fetch = fetch, sure: Sure | null = null): Promise<string> {
	return startSession(
		course,
		section,
		{ title: courseReviewTitle(course, section), kind: "practice", opening: courseReviewPrompt(course, section) },
		"reviewChatId",
		fetchLike,
		sure ? { reviewSure: sure } : {},
	);
}

/** A Practice workout on a section (the daily cool-down). */
export function startCoursePractice(course: CourseRef, section: CourseSection, fetchLike: typeof fetch = fetch): Promise<string> {
	return startSession(
		course,
		section,
		{ title: coursePracticeTitle(course, section), kind: "practice", opening: coursePracticePrompt(course, section) },
		"practiceChatId",
		fetchLike,
	);
}
