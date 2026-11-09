/**
 * Starting D2L sessions from the course page and the Today page (personal
 * "learning" branch): create the session under its short course title, hand
 * the full prompt to the chat page as its opening message, and remember the
 * session on the section. Returns the chat URL to navigate to.
 */
import { clearOpeningPrompt, stashOpeningPrompt } from "@/components/opening-prompt";
import { lessonPrompt, lessonTitle, reviewPrompt, reviewTitle, type CourseSection } from "@/src/core";

export const START_FAILURE = "Couldn’t start the session. Try again.";

async function startSession(
	section: CourseSection,
	session: { title: string; kind?: "practice"; opening: string },
	linkAs: "chatId" | "reviewChatId",
	fetchLike: typeof fetch,
): Promise<string> {
	const res = await fetchLike("/api/chats", {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({ title: session.title, ...(session.kind ? { kind: session.kind } : {}) }),
	});
	if (!res.ok) throw new Error(START_FAILURE);
	const { id } = (await res.json()) as { id?: unknown };
	if (typeof id !== "string" || !/^[A-Za-z0-9_-]+$/.test(id)) throw new Error(START_FAILURE);
	if (!stashOpeningPrompt(id, session.opening)) {
		clearOpeningPrompt(id);
		throw new Error(START_FAILURE);
	}
	// Remember the session on its section. Best effort for lessons (the
	// title ties them too); for reviews this is what records the review.
	await fetchLike("/api/course", {
		method: "PUT",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({ sectionId: section.id, [linkAs]: id }),
	}).catch(() => undefined);
	return `/chat/${id}`;
}

/** A Teach session for one section. */
export function startCourseLesson(section: CourseSection, fetchLike: typeof fetch = fetch): Promise<string> {
	return startSession(section, { title: lessonTitle(section), opening: lessonPrompt(section) }, "chatId", fetchLike);
}

/** A Practice session that reviews a finished section (spaced review). */
export function startCourseReview(section: CourseSection, fetchLike: typeof fetch = fetch): Promise<string> {
	return startSession(
		section,
		{ title: reviewTitle(section), kind: "practice", opening: reviewPrompt(section) },
		"reviewChatId",
		fetchLike,
	);
}
