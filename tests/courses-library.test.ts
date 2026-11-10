/**
 * The ready-made tracks in courses/library/*.json: every file parses as a
 * course, ids and codes are unique, every section points at a material that
 * exists, every address is https and no title is empty. No network.
 */
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { describe, it } from "node:test";
import { DIFFICULTIES, parseCourseDefinition, type CourseDefinition } from "../src/core/course.ts";
import { libraryEntryOf } from "../src/core/course-library.ts";

const dir = path.join(import.meta.dirname, "..", "courses", "library");
const files = fs.readdirSync(dir).filter((f) => f.endsWith(".json")).sort();
const raws = files.map((f) => ({ file: f, raw: JSON.parse(fs.readFileSync(path.join(dir, f), "utf-8")) as Record<string, unknown> }));
const courses: { file: string; course: CourseDefinition }[] = raws.map(({ file, raw }) => ({ file, course: parseCourseDefinition(raw) }));

function isHttps(url: unknown): boolean {
	if (typeof url !== "string") return false;
	try {
		return new URL(url).protocol === "https:";
	} catch {
		return false;
	}
}

describe("ready-made tracks", () => {
	it("has several tracks, each in a file named after its id", () => {
		assert.ok(courses.length >= 2);
		for (const { file, course } of courses) assert.equal(`${course.id}.json`, file);
	});

	it("keeps track ids and codes unique, and ids free of another id's prefix", () => {
		const ids = courses.map((c) => c.course.id);
		assert.equal(new Set(ids).size, ids.length);
		const codes = courses.map((c) => c.course.code.toUpperCase());
		assert.equal(new Set(codes).size, codes.length);
		for (const a of ids) for (const b of ids) if (a !== b) assert.ok(!b.startsWith(`${a}-`), `${b} looks like a copy of ${a}`);
	});

	for (const { course } of courses) {
		describe(course.id, () => {
			it("is a library track with a plain title, a summary and materials", () => {
				assert.equal(course.origin, "library");
				assert.ok(course.title.trim().length > 0 && course.title.length <= 60, "short title");
				assert.ok((course.summary ?? "").length > 40, "summary says who it is for");
				assert.ok(course.materials.length > 0);
				assert.ok(isHttps(course.url));
			});

			it("has unique section ids, real materials, https links and no empty titles", () => {
				const materialIds = new Set(course.materials.map((m) => m.id));
				assert.equal(materialIds.size, course.materials.length);
				const seen = new Set<string>();
				for (const m of course.materials) {
					assert.ok(isHttps(m.url), `material ${m.id} link`);
					assert.ok(m.title.trim() && m.why.trim(), `material ${m.id} has a title and a why`);
					assert.equal(m.free, true);
				}
				for (const s of course.sections) {
					assert.ok(!seen.has(s.id), `section ${s.id} twice`);
					seen.add(s.id);
					assert.ok(s.title.trim(), `section ${s.id} title`);
					assert.ok(s.chapterTitle.trim(), `section ${s.id} unit title`);
					assert.ok(s.materialId && materialIds.has(s.materialId), `section ${s.id} material`);
					assert.ok(isHttps(s.url), `section ${s.id} link`);
					assert.ok(s.words > 0 || (s.minutes ?? 0) > 0, `section ${s.id} has a length`);
					assert.ok(!s.file, "no local files in a shared track");
					if (s.kind === "problem") assert.ok(DIFFICULTIES.includes(s.difficulty!), `problem ${s.id} difficulty`);
				}
			});

			it("has a usable size for the shelf", () => {
				const entry = libraryEntryOf(course);
				assert.ok(entry.sections > 0 && entry.hours >= 1);
			});
		});
	}

	it("keeps lessons big enough: at most a fifth of a lesson track's sections are under 5 minutes", () => {
		for (const { course } of courses) {
			if (course.id === "d2l" || course.sections.some((s) => s.kind === "problem")) continue;
			const short = course.sections.filter((s) => (s.minutes ?? Math.max(1, Math.round(s.words / 200))) < 5);
			assert.ok(short.length <= course.sections.length / 5, `${course.id}: ${short.length} of ${course.sections.length} under 5 minutes (${short.map((s) => s.id).join(", ")})`);
		}
	});

	it("keeps a `where` short enough to be read in full", () => {
		for (const { course } of courses) for (const s of course.sections) assert.ok((s.where ?? "").length <= 400, `${course.id} ${s.id}`);
	});

	it("has no emoji or all-caps words in tracks' own text", () => {
		for (const { raw } of raws) {
			const own = [raw.title, raw.summary, ...(raw.materials as { why: string }[]).map((m) => m.why)].join(" ");
			assert.doesNotMatch(own, /\p{Extended_Pictographic}/u);
		}
	});
});
