/**
 * Ready-made courses (Renfy): course definitions shipped with the app in
 * courses/library/*.json that anyone can add with one click.
 */
import type { CourseDefinition } from "./course.ts";

export interface LibraryEntry {
	id: string;
	title: string;
	summary: string;
	sections: number;
	/** Rough total study time, at least 1. */
	hours: number;
}

export function libraryEntryOf(course: CourseDefinition): LibraryEntry {
	const minutes = course.sections.reduce((sum, s) => sum + (s.minutes ?? Math.max(1, Math.round(s.words / 200))), 0);
	return {
		id: course.id,
		title: course.title,
		summary: course.summary ?? "",
		sections: course.sections.length,
		hours: Math.max(1, Math.round(minutes / 60)),
	};
}
