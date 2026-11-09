/**
 * Saved courses and their progress (Renfy).
 *
 *   <data>/courses/<id>.json           a designed or library course (CourseDefinition)
 *   <data>/courses/<id>.progress.json  its done ticks, sessions, reviews and practice
 *   <data>/course/d2l-progress.json    D2L's progress, where it has always lived
 *
 * Every function takes the data root last so tests can use a temp folder.
 */
import fs from "node:fs";
import path from "node:path";
import { PATHS } from "../../config.ts";
import {
	D2L_COURSE_ID,
	isCourseId,
	parseCourseDefinition,
	parseCourseProgress,
	type CourseDefinition,
	type CourseProgress,
} from "../core/course.ts";
import { writeFileAtomicSync } from "./atomic-write.ts";

const PROGRESS_SUFFIX = ".progress.json";

function checkedId(id: string): string {
	if (!isCourseId(id)) throw new Error("Not a course id");
	return id;
}

export function coursesDir(root: string = PATHS.data): string {
	return path.join(root, "courses");
}

function courseFile(id: string, root: string): string {
	return path.join(coursesDir(root), `${checkedId(id)}.json`);
}

function progressFile(id: string, root: string): string {
	return id === D2L_COURSE_ID
		? path.join(root, "course", "d2l-progress.json")
		: path.join(coursesDir(root), `${checkedId(id)}${PROGRESS_SUFFIX}`);
}

function writeJson(file: string, value: unknown): void {
	fs.mkdirSync(path.dirname(file), { recursive: true });
	writeFileAtomicSync(file, `${JSON.stringify(value, null, "\t")}\n`);
}

/** Every readable saved course, newest first. Broken files are skipped. */
export function listStoredCourses(root: string = PATHS.data): CourseDefinition[] {
	let names: string[];
	try {
		names = fs.readdirSync(coursesDir(root));
	} catch {
		return [];
	}
	const courses: CourseDefinition[] = [];
	for (const name of names) {
		if (!name.endsWith(".json") || name.endsWith(PROGRESS_SUFFIX)) continue;
		const id = name.slice(0, -".json".length);
		if (!isCourseId(id)) continue;
		const course = readStoredCourse(id, root);
		if (course) courses.push(course);
	}
	return courses.sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));
}

/** One saved course, or null when it is missing or unreadable. */
export function readStoredCourse(id: string, root: string = PATHS.data): CourseDefinition | null {
	const file = courseFile(id, root);
	try {
		const course = parseCourseDefinition(JSON.parse(fs.readFileSync(file, "utf-8")));
		return course.id === id ? course : null;
	} catch {
		return null;
	}
}

export function writeStoredCourse(course: CourseDefinition, root: string = PATHS.data): void {
	writeJson(courseFile(course.id, root), course);
}

/** Remove a saved course and its progress. */
export function deleteStoredCourse(id: string, root: string = PATHS.data): void {
	fs.rmSync(courseFile(id, root), { force: true });
	fs.rmSync(progressFile(id, root), { force: true });
}

export function readCourseProgressFor(courseId: string, root: string = PATHS.data): CourseProgress {
	try {
		return parseCourseProgress(JSON.parse(fs.readFileSync(progressFile(courseId, root), "utf-8")));
	} catch (err) {
		if (err instanceof Error && err.message === "Not a course id") throw err;
		return { version: 1, sections: {} };
	}
}

export function writeCourseProgressFor(courseId: string, progress: CourseProgress, root: string = PATHS.data): void {
	writeJson(progressFile(courseId, root), progress);
}
