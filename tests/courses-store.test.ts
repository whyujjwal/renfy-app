/**
 * Saved courses and per-course progress (Renfy platform, Task 2), on temp
 * data roots. Nothing here reads or writes the learner's real data.
 */
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { describe, it } from "node:test";
import { applyCourseUpdate, EMPTY_COURSE_PROGRESS, parseCourseDefinition, type CourseDefinition } from "../src/core/course.ts";
import {
	coursesDir,
	deleteStoredCourse,
	listStoredCourses,
	readCourseProgressFor,
	readStoredCourse,
	writeCourseProgressFor,
	writeStoredCourse,
} from "../src/store/courses.ts";

const tmpRoot = () => fs.mkdtempSync(path.join(os.tmpdir(), "renfy-courses-"));

function course(id: string, createdAt: string): CourseDefinition {
	return parseCourseDefinition({
		id,
		code: "LA",
		title: `Course ${id}`,
		origin: "designed",
		createdAt,
		materials: [{ id: "m1", title: "Book", url: "https://example.com/book", kind: "book", free: true, why: "Good." }],
		sections: [{ id: "1.1", chapter: 1, chapterTitle: "Start", title: "Vectors", isIntro: false, url: "https://example.com/book", words: 0, minutes: 30, materialId: "m1" }],
	});
}

describe("courses store", () => {
	it("round-trips saved courses and lists them newest first, ignoring progress files", () => {
		const root = tmpRoot();
		const older = course("c_old", "2026-11-01T00:00:00.000Z");
		const newer = course("c_new", "2026-11-08T00:00:00.000Z");
		writeStoredCourse(older, root);
		writeStoredCourse(newer, root);
		writeCourseProgressFor("c_old", applyCourseUpdate(EMPTY_COURSE_PROGRESS, { sectionId: "1.1", done: true }, new Date()), root);
		assert.deepEqual(listStoredCourses(root).map((c) => c.id), ["c_new", "c_old"]);
		assert.deepEqual(readStoredCourse("c_old", root), older);
		assert.equal(readStoredCourse("c_missing", root), null);
		assert.ok(fs.existsSync(path.join(coursesDir(root), "c_old.json")));
	});

	it("deletes a course together with its progress", () => {
		const root = tmpRoot();
		writeStoredCourse(course("c_gone", "2026-11-01T00:00:00.000Z"), root);
		writeCourseProgressFor("c_gone", applyCourseUpdate(EMPTY_COURSE_PROGRESS, { sectionId: "1.1", done: true }, new Date()), root);
		deleteStoredCourse("c_gone", root);
		assert.equal(readStoredCourse("c_gone", root), null);
		assert.deepEqual(readCourseProgressFor("c_gone", root), EMPTY_COURSE_PROGRESS);
		assert.deepEqual(fs.readdirSync(coursesDir(root)), []);
	});

	it("keeps D2L progress in its original file", () => {
		const root = tmpRoot();
		fs.mkdirSync(path.join(root, "course"), { recursive: true });
		fs.writeFileSync(path.join(root, "course", "d2l-progress.json"), JSON.stringify({ version: 1, sections: { "2.1": { done: true, doneAt: "2026-11-02T00:00:00.000Z" } } }));
		assert.equal(readCourseProgressFor("d2l", root).sections["2.1"]?.done, true);
		writeCourseProgressFor("d2l", applyCourseUpdate(EMPTY_COURSE_PROGRESS, { sectionId: "3.1", done: true }, new Date()), root);
		const saved = JSON.parse(fs.readFileSync(path.join(root, "course", "d2l-progress.json"), "utf-8"));
		assert.equal(saved.sections["3.1"].done, true);
	});

	it("skips a broken course file", () => {
		const root = tmpRoot();
		writeStoredCourse(course("c_good", "2026-11-01T00:00:00.000Z"), root);
		fs.writeFileSync(path.join(coursesDir(root), "c_bad.json"), "{ not json");
		assert.deepEqual(listStoredCourses(root).map((c) => c.id), ["c_good"]);
		assert.equal(readStoredCourse("c_bad", root), null);
	});

	it("refuses anything that is not a course id", () => {
		const root = tmpRoot();
		assert.throws(() => readStoredCourse("../x", root), /Not a course id/);
		assert.throws(() => writeCourseProgressFor("../x", EMPTY_COURSE_PROGRESS, root), /Not a course id/);
		assert.throws(() => deleteStoredCourse("A B", root), /Not a course id/);
	});
});
