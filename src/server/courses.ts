/**
 * The courses surface (Renfy): the D2L book on this Mac plus every saved
 * course, the ready-made library, progress updates, and archive / rename /
 * remove. Composes src/core/course.ts with src/store/courses.ts and the live
 * chat list.
 */
import { randomInt } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { PATHS } from "../../config.ts";
import d2lLibrary from "../../courses/library/d2l.json" with { type: "json" };
import pythonLibrary from "../../courses/library/python.json" with { type: "json" };
import sqlLibrary from "../../courses/library/sql.json" with { type: "json" };
import linalgLibrary from "../../courses/library/linalg.json" with { type: "json" };
import algosLibrary from "../../courses/library/algos.json" with { type: "json" };
import jsLibrary from "../../courses/library/js.json" with { type: "json" };
import gitLibrary from "../../courses/library/git.json" with { type: "json" };
import calculusLibrary from "../../courses/library/calculus.json" with { type: "json" };
import statsLibrary from "../../courses/library/stats.json" with { type: "json" };
import mlLibrary from "../../courses/library/ml.json" with { type: "json" };
import econLibrary from "../../courses/library/econ.json" with { type: "json" };
import {
	applyCourseUpdate,
	buildCourseView,
	EMPTY_COURSE_PROGRESS,
	D2L_COURSE_ID,
	d2lCourse,
	isCourseId,
	parseCourseDefinition,
	summarizeCourse,
	uniqueCourseCode,
	type CourseChatRef,
	type CourseDefinition,
	type CourseSummary,
	type CourseUpdate,
	type CourseView,
} from "../core/course.ts";
import { libraryEntryOf, type LibraryEntry } from "../core/course-library.ts";
import { importToCourse, parseTrackList } from "../core/track-import.ts";
import { writeFileAtomicSync } from "../store/atomic-write.ts";
import { readCourseSections } from "../store/course.ts";
import {
	deleteStoredCourse,
	listStoredCourses,
	readCourseProgressFor,
	readStoredCourse,
	writeCourseProgressFor,
	writeStoredCourse,
} from "../store/courses.ts";
import { republishProfile } from "./profile.ts"; // a cycle (profile.ts reads the courses); only called at run time
import { stores } from "./stores.ts";

export type { CourseSummary } from "../core/course.ts";

export type CourseUpdateOutcome = { ok: true; view: CourseView } | { ok: false; status: 400 | 404; error: string };
export type CourseEditOutcome = { ok: true; course: CourseDefinition } | { ok: false; status: 400 | 404; error: string };
export type CourseImportOutcome = { ok: true; course: CourseDefinition } | { ok: false; status: 400; error: string };
export type CourseRemoveOutcome = { ok: true } | { ok: false; status: 400 | 404; error: string };

// The ready-made courses, bundled with the app (courses/library/*.json).
const LIBRARY_SOURCES: readonly unknown[] = [pythonLibrary, jsLibrary, sqlLibrary, gitLibrary, algosLibrary, linalgLibrary, calculusLibrary, statsLibrary, mlLibrary, d2lLibrary, econLibrary];
const SESSION_ID = /^[A-Za-z0-9_-]+$/;

function isRecord(v: unknown): v is Record<string, unknown> {
	return typeof v === "object" && v !== null && !Array.isArray(v);
}

// D2L lives in the book's sections.json, so its "archived" flag sits beside its progress.
function d2lMetaFile(): string {
	return path.join(PATHS.data, "course", "d2l-meta.json");
}

function d2lArchived(): boolean {
	try {
		return JSON.parse(fs.readFileSync(d2lMetaFile(), "utf-8")).archived === true;
	} catch {
		return false;
	}
}

function setD2lArchived(archived: boolean): void {
	fs.mkdirSync(path.dirname(d2lMetaFile()), { recursive: true });
	writeFileAtomicSync(d2lMetaFile(), `${JSON.stringify({ archived }, null, "\t")}\n`);
}

/** The D2L book on this Mac, or null where its section list isn't readable. */
function d2lDefinition(): CourseDefinition | null {
	const { sections, error } = readCourseSections();
	if (error) return null;
	return { ...d2lCourse(sections), ...(d2lArchived() ? { archived: true } : {}) };
}

export function courseById(id: string): CourseDefinition | null {
	if (id === D2L_COURSE_ID) return d2lDefinition();
	return isCourseId(id) ? readStoredCourse(id) : null;
}

/** D2L first (where it exists here), then saved courses newest first. */
export function availableCourses(opts: { includeArchived?: boolean } = {}): CourseDefinition[] {
	const all = [d2lDefinition(), ...listStoredCourses()].filter((c): c is CourseDefinition => c !== null);
	return opts.includeArchived ? all : all.filter((c) => !c.archived);
}

function chatRefs(chats: readonly CourseChatRef[] = stores.chatStore.listChats()): CourseChatRef[] {
	return chats.map(({ id, title, updatedAt, kind }) => ({ id, title, updatedAt, kind }));
}

function viewOf(course: CourseDefinition, chats: readonly CourseChatRef[] = chatRefs()): CourseView {
	return buildCourseView(course, readCourseProgressFor(course.id), chats);
}

export function courseViewById(id: string): CourseView | null {
	const course = courseById(id);
	return course ? viewOf(course) : null;
}

/**
 * Views of every course (archived ones on request), sharing one chat listing.
 * A caller that already listed the chats passes them, so the page reads them once.
 */
export function courseViews(opts: { includeArchived?: boolean } = {}, summaries?: readonly CourseChatRef[]): CourseView[] {
	const chats = chatRefs(summaries);
	return availableCourses(opts).map((c) => viewOf(c, chats));
}

/** Every course for the courses list, archived ones flagged. */
export function courseSummaries(): CourseSummary[] {
	return courseViews({ includeArchived: true }).map(summarizeCourse);
}

/** Validate and apply one progress update from PUT /api/courses/<id>. */
export function updateCourseById(id: string, body: unknown): CourseUpdateOutcome {
	const course = courseById(id);
	if (!course) return { ok: false, status: 404, error: "No such track" };
	const b = isRecord(body) ? body : {};
	if (typeof b.sectionId !== "string" || b.sectionId === "") return { ok: false, status: 400, error: "sectionId is required" };
	if (b.done !== undefined && typeof b.done !== "boolean") return { ok: false, status: 400, error: "done must be true or false" };
	for (const key of ["chatId", "reviewChatId", "practiceChatId"] as const) {
		const value = b[key];
		if (value !== undefined && (typeof value !== "string" || !SESSION_ID.test(value))) {
			return { ok: false, status: 400, error: `${key} is not a session id` };
		}
	}
	if (b.reviewSure !== undefined && (typeof b.reviewChatId !== "string" || (b.reviewSure !== 1 && b.reviewSure !== 2 && b.reviewSure !== 3))) {
		return { ok: false, status: 400, error: "Pick how sure you are." };
	}
	if (b.takeaway !== undefined && typeof b.takeaway !== "string") return { ok: false, status: 400, error: "takeaway must be text" };
	if (b.done === undefined && b.chatId === undefined && b.reviewChatId === undefined && b.practiceChatId === undefined && b.takeaway === undefined) {
		return { ok: false, status: 400, error: "nothing to update" };
	}
	if (!course.sections.some((s) => s.id === b.sectionId)) return { ok: false, status: 404, error: "No such section" };
	for (const chatId of [b.chatId, b.reviewChatId, b.practiceChatId]) {
		if (typeof chatId === "string" && !stores.chatStore.getChat(chatId)) return { ok: false, status: 404, error: "No such session" };
	}
	const update: CourseUpdate = {
		sectionId: b.sectionId,
		...(typeof b.done === "boolean" ? { done: b.done } : {}),
		...(typeof b.chatId === "string" ? { chatId: b.chatId } : {}),
		...(typeof b.reviewChatId === "string" ? { reviewChatId: b.reviewChatId } : {}),
		...(b.reviewSure === 1 || b.reviewSure === 2 || b.reviewSure === 3 ? { reviewSure: b.reviewSure } : {}),
		...(typeof b.practiceChatId === "string" ? { practiceChatId: b.practiceChatId } : {}),
		...(typeof b.takeaway === "string" ? { takeaway: b.takeaway } : {}),
	};
	writeCourseProgressFor(course.id, applyCourseUpdate(readCourseProgressFor(course.id), update, new Date()));
	republishProfile();
	return { ok: true, view: viewOf(course) };
}

/** Rename or archive a course (PATCH /api/courses/<id>). */
export function editCourse(id: string, body: unknown): CourseEditOutcome {
	const b = isRecord(body) ? body : {};
	const { title, archived } = b;
	if (title !== undefined && (typeof title !== "string" || !title.trim() || title.trim().length > 120)) {
		return { ok: false, status: 400, error: "title must be 1 to 120 characters" };
	}
	if (archived !== undefined && typeof archived !== "boolean") return { ok: false, status: 400, error: "archived must be true or false" };
	if (title === undefined && archived === undefined) return { ok: false, status: 400, error: "nothing to change" };
	const course = courseById(id);
	if (!course) return { ok: false, status: 404, error: "No such track" };
	if (id === D2L_COURSE_ID) {
		if (title !== undefined) return { ok: false, status: 400, error: "The D2L book track can't be renamed." };
		setD2lArchived(archived === true);
		republishProfile();
		const { archived: _was, ...rest } = course;
		return { ok: true, course: archived ? { ...rest, archived: true } : rest };
	}
	const { archived: _was, ...rest } = course;
	const next: CourseDefinition = {
		...rest,
		...(typeof title === "string" ? { title: title.trim() } : {}),
		...((archived ?? course.archived) ? { archived: true } : {}),
	};
	writeStoredCourse(next);
	republishProfile();
	return { ok: true, course: next };
}

/** Delete a saved course and its progress (DELETE /api/courses/<id>). */
export function removeCourse(id: string): CourseRemoveOutcome {
	if (id === D2L_COURSE_ID) return { ok: false, status: 400, error: "The D2L book track can't be removed. You can archive it." };
	if (!isCourseId(id) || !readStoredCourse(id)) return { ok: false, status: 404, error: "No such track" };
	deleteStoredCourse(id);
	republishProfile();
	return { ok: true };
}

/** A fresh course id: "<prefix>-" plus random letters and digits. */
export function newCourseId(prefix: string, length = 4): string {
	for (;;) {
		let tail = "";
		while (tail.length < length) tail += randomInt(36).toString(36);
		const id = `${prefix}-${tail}`;
		if (isCourseId(id) && id !== D2L_COURSE_ID && !readStoredCourse(id)) return id;
	}
}

function readLibrary(): CourseDefinition[] {
	return LIBRARY_SOURCES.flatMap((raw) => {
		try {
			return [parseCourseDefinition(raw)];
		} catch {
			return [];
		}
	});
}

/** The ready-made courses shipped with the app. */
export function listLibrary(): LibraryEntry[] {
	return readLibrary().map(libraryEntryOf);
}

/** The ready-made courses the learner doesn't have yet (the D2L book counts as D2L). */
export function libraryToAdd(): LibraryEntry[] {
	const have = availableCourses({ includeArchived: true }).map((c) => c.id);
	return listLibrary().filter((entry) => !have.some((id) => id === entry.id || id.startsWith(`${entry.id}-`)));
}

/** Add a ready-made course as the learner's own copy, or null when there is no such entry. */
export function addLibraryCourse(libraryId: string): CourseDefinition | null {
	const template = readLibrary().find((c) => c.id === libraryId);
	if (!template) return null;
	const taken = availableCourses({ includeArchived: true }).map((c) => c.code);
	const { archived: _archived, ...rest } = template;
	const course: CourseDefinition = {
		...rest,
		id: newCourseId(libraryId),
		code: uniqueCourseCode(template.code, taken),
		origin: "library",
		createdAt: new Date().toISOString(),
	};
	writeStoredCourse(course);
	return course;
}

const IMPORT_TEXT_MAX_BYTES = 200 * 1024;

/** Turn a pasted list into a saved track (POST /api/courses/import). Ticked items start out done. */
export function importTrack(body: unknown): CourseImportOutcome {
	const b = isRecord(body) ? body : {};
	const fail = (error: string): CourseImportOutcome => ({ ok: false, status: 400, error });
	const title = typeof b.title === "string" ? b.title.trim() : "";
	if (!title || title.length > 120) return fail("Give the track a name of 1 to 120 characters.");
	if (b.kind !== "problem" && b.kind !== "lesson") return fail("kind must be problem or lesson");
	if (typeof b.text !== "string" || !b.text.trim()) return fail("Paste the list you want to import.");
	if (Buffer.byteLength(b.text, "utf-8") > IMPORT_TEXT_MAX_BYTES) return fail("That list is too long. The most Renfy can read is 200 KB.");
	const parsed = parseTrackList(b.text, b.kind);
	if (parsed.units.length === 0) return fail("Renfy found nothing to import. Paste one item per line.");
	const now = new Date();
	const { course, doneIds } = importToCourse(parsed, {
		title,
		kind: b.kind,
		id: newCourseId("imp", 6),
		existingCodes: availableCourses({ includeArchived: true }).map((c) => c.code),
		now,
	});
	writeStoredCourse(course);
	if (doneIds.length > 0) {
		// Ticked before Renfy: done, but undated, so they are not counted as
		// study today and do not all come back as reviews at once.
		writeCourseProgressFor(course.id, {
			version: 1,
			sections: Object.fromEntries(doneIds.map((sectionId) => [sectionId, { done: true }])),
		});
	}
	republishProfile();
	return { ok: true, course };
}
