/**
 * Ready-made courses (Renfy): course definitions shipped with the app in
 * courses/library/*.json that anyone can add with one click.
 */
import type { CourseDefinition, TrackArea, TrackLevel } from "./course.ts";

export interface LibraryEntry {
	id: string;
	title: string;
	summary: string;
	sections: number;
	/** Rough hours of material to read or watch (solving time for problems), at least 1. */
	hours: number;
	/** "problem" when every section is a problem (a practice track), else "section". */
	unit: "section" | "problem";
	/** How hard it is, and the shelf it sits on. */
	level?: TrackLevel;
	area?: TrackArea;
	/** What a learner should know before starting, in a sentence. */
	prerequisites?: string;
}

export function libraryEntryOf(course: CourseDefinition): LibraryEntry {
	const minutes = course.sections.reduce((sum, s) => sum + (s.minutes ?? Math.max(1, Math.round(s.words / 200))), 0);
	return {
		id: course.id,
		title: course.title,
		summary: course.summary ?? "",
		sections: course.sections.length,
		hours: Math.max(1, Math.round(minutes / 60)),
		unit: course.sections.length > 0 && course.sections.every((s) => s.kind === "problem") ? "problem" : "section",
		...(course.level ? { level: course.level } : {}),
		...(course.area ? { area: course.area } : {}),
		...(course.prerequisites ? { prerequisites: course.prerequisites } : {}),
	};
}
