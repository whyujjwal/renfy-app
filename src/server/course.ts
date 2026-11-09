/**
 * The D2L course surface (personal "learning" branch): composes the book's
 * section list, the saved progress and the live chat list into the course
 * view (src/core/course.ts), and applies tick / session updates.
 */
import { applyCourseUpdate, buildCourseView, COURSE_TITLE, COURSE_URL, type CourseUpdate, type CourseView } from "../core/course.ts";
import { readCourseProgress, readCourseSections, writeCourseProgress } from "../store/course.ts";
import { stores } from "./stores.ts";

export function courseView(): CourseView {
	const { sections, error } = readCourseSections();
	if (error) {
		return { title: COURSE_TITLE, url: COURSE_URL, available: false, error, total: 0, done: 0, next: null, chapters: [], dueReviews: [], minutesLeft: 0 };
	}
	const chats = stores.chatStore.listChats().map(({ id, title, updatedAt, kind }) => ({ id, title, updatedAt, kind }));
	return buildCourseView(sections, readCourseProgress(), chats);
}

export type CourseUpdateOutcome = { ok: true; view: CourseView } | { ok: false; status: 400 | 404; error: string };

/** Validate and apply one update from PUT /api/course. */
export function updateCourse(body: unknown): CourseUpdateOutcome {
	const b = (typeof body === "object" && body !== null ? body : {}) as Record<string, unknown>;
	if (typeof b.sectionId !== "string" || b.sectionId === "") return { ok: false, status: 400, error: "sectionId is required" };
	if (b.done !== undefined && typeof b.done !== "boolean") return { ok: false, status: 400, error: "done must be true or false" };
	if (b.chatId !== undefined && (typeof b.chatId !== "string" || !/^[A-Za-z0-9_-]+$/.test(b.chatId))) {
		return { ok: false, status: 400, error: "chatId is not a session id" };
	}
	if (b.reviewChatId !== undefined && (typeof b.reviewChatId !== "string" || !/^[A-Za-z0-9_-]+$/.test(b.reviewChatId))) {
		return { ok: false, status: 400, error: "reviewChatId is not a session id" };
	}
	if (b.done === undefined && b.chatId === undefined && b.reviewChatId === undefined) {
		return { ok: false, status: 400, error: "nothing to update" };
	}
	const { sections, error } = readCourseSections();
	if (error) return { ok: false, status: 404, error };
	if (!sections.some((s) => s.id === b.sectionId)) return { ok: false, status: 404, error: "No such section" };
	for (const id of [b.chatId, b.reviewChatId]) {
		if (typeof id === "string" && !stores.chatStore.getChat(id)) return { ok: false, status: 404, error: "No such session" };
	}
	const update: CourseUpdate = {
		sectionId: b.sectionId,
		...(typeof b.done === "boolean" ? { done: b.done } : {}),
		...(typeof b.chatId === "string" ? { chatId: b.chatId } : {}),
		...(typeof b.reviewChatId === "string" ? { reviewChatId: b.reviewChatId } : {}),
	};
	writeCourseProgress(applyCourseUpdate(readCourseProgress(), update, new Date()));
	return { ok: true, view: courseView() };
}
