/**
 * The D2L course at /api/course (kept for the desktop app's older pages and
 * links): the D2L book on this Mac through the general courses surface.
 */
import { D2L_COURSE_ID, d2lCourse, unavailableCourseView, type CourseView } from "../core/course.ts";
import { readCourseSections } from "../store/course.ts";
import { courseViewById, updateCourseById, type CourseUpdateOutcome } from "./courses.ts";

export function courseView(): CourseView {
	const { error } = readCourseSections();
	if (error) return unavailableCourseView(d2lCourse([]), error);
	return courseViewById(D2L_COURSE_ID) ?? unavailableCourseView(d2lCourse([]), "The D2L course is not available.");
}

/** Validate and apply one update from PUT /api/course. */
export function updateCourse(body: unknown): CourseUpdateOutcome {
	const { error } = readCourseSections();
	if (error) return { ok: false, status: 404, error };
	return updateCourseById(D2L_COURSE_ID, body);
}
