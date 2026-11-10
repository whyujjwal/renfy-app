/**
 * D2L course storage (personal "learning" branch).
 *
 *   sections  read-only: the converted book's sections.json, by default
 *             ~/Learning/d2l/sections.json (RENFY_COURSE_FILE overrides).
 *   progress  <data root>/course/d2l-progress.json — the done ticks and the
 *             sessions the course started, saved with the learner's other
 *             records (so it moves, backs up and survives updates with them).
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { PATHS } from "../../config.ts";
import { parseCourseProgress, parseCourseSections, type CourseProgress, type CourseSection } from "../core/course.ts";
import { writeFileAtomicSync } from "./atomic-write.ts";

export function courseSectionsFile(): string {
	return process.env.RENFY_COURSE_FILE
		? path.resolve(process.env.RENFY_COURSE_FILE)
		: path.join(os.homedir(), "Learning", "d2l", "sections.json");
}

export function courseProgressFile(): string {
	return path.join(PATHS.data, "course", "d2l-progress.json");
}

/** The book's sections, or a plain reason they could not be read. */
export function readCourseSections(): { sections: CourseSection[]; error?: undefined } | { sections: []; error: string } {
	const file = courseSectionsFile();
	try {
		return { sections: parseCourseSections(JSON.parse(fs.readFileSync(file, "utf-8"))) };
	} catch (err) {
		const reason = (err as NodeJS.ErrnoException).code === "ENOENT"
			? `No section list at ${file}.`
			: `Could not read ${file}: ${err instanceof Error ? err.message : String(err)}.`;
		return { sections: [], error: reason };
	}
}

export function readCourseProgress(): CourseProgress {
	try {
		return parseCourseProgress(JSON.parse(fs.readFileSync(courseProgressFile(), "utf-8")));
	} catch {
		return { version: 1, sections: {} };
	}
}

export function writeCourseProgress(progress: CourseProgress): void {
	const file = courseProgressFile();
	fs.mkdirSync(path.dirname(file), { recursive: true });
	writeFileAtomicSync(file, `${JSON.stringify(progress, null, "\t")}\n`);
}
