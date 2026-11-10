/**
 * Course design jobs (Renfy platform, Task 7): start, run in the background,
 * review, cancel, accept; restart recovery and the concurrency cap. The run is
 * injected, so no model and no network; the data root is a temp folder.
 */
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { describe, it } from "node:test";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "renfy-course-designs-"));
process.env.RENFY_DATA_DIR = path.join(tmp, "data");
process.env.RENFY_COURSE_FILE = path.join(tmp, "no-sections.json"); // D2L absent

const designs = await import("../src/server/course-designs.ts");
const store = await import("../src/store/course-designs.ts");
const courses = await import("../src/store/courses.ts");
const { parseCourseDefinition } = await import("../src/core/course.ts");
type Deps = import("../src/server/course-designs.ts").DesignDeps;
type PlanSubmission = import("../src/core/course-design.ts").PlanSubmission;

const BOOK = "https://mml-book.github.io/";

function plan(sections: string[] = ["Vectors", "Matrices"]): PlanSubmission {
	return {
		title: "Linear Algebra",
		code: "LA",
		summary: "Vectors and matrices.",
		materials: [{ id: "mml", title: "MML", url: BOOK, kind: "book", free: true, why: "Free and clear." }],
		units: [{ title: "Basics", sections: sections.map((title) => ({ title, minutes: 30, objectives: ["Do it"], materialId: "mml", where: "Chapter 2" })) }],
	};
}

const fakeEngine = { model: {} as never, streamFn: (() => {}) as never };
let counter = 0;

function deps(over: Partial<Deps> = {}): Deps {
	return {
		run: async (opts) => {
			opts.onActivity?.("Reading: mml-book.github.io");
			opts.onActivity?.("Planning the units");
			return { plan: plan(), seen: [BOOK] };
		},
		engine: () => fakeEngine,
		search: () => null,
		now: () => new Date("2026-11-09T10:00:00.000Z"),
		newId: () => `d-${++counter}`,
		...over,
	};
}

async function until(id: string, status: string) {
	for (let i = 0; i < 200; i++) {
		const d = designs.designById(id);
		if (d && d.status === status) return d;
		await new Promise((r) => setTimeout(r, 5));
	}
	throw new Error(`design ${id} never reached ${status}: ${JSON.stringify(designs.designById(id))}`);
}

function started(result: ReturnType<typeof designs.startDesign>) {
	assert.ok(result.ok, JSON.stringify(result));
	return result.design;
}

const INPUT = { goal: "Learn linear algebra", hoursPerWeek: 4 };

describe("course designs", () => {
	it("a running design moves to ready with a plan and its activity", async () => {
		const d = started(designs.startDesign({ input: INPUT }, deps()));
		assert.equal(d.status, "running");
		const ready = await until(d.id, "ready");
		assert.equal(ready.plan?.title, "Linear Algebra");
		assert.deepEqual(ready.plan?.sections.map((s) => s.id), ["1.1", "1.2"]);
		assert.deepEqual(ready.activity.map((a) => a.text), ["Reading: mml-book.github.io", "Planning the units"]);
		assert.equal(designs.runningDesignCount(), 0);
	});

	it("accept writes the course and marks the design accepted", async () => {
		const d = started(designs.startDesign({ input: INPUT }, deps()));
		await until(d.id, "ready");
		const course = designs.acceptDesign(d.id);
		assert.equal(course.origin, "designed");
		assert.deepEqual(courses.readStoredCourse(course.id), course);
		const after = designs.designById(d.id);
		assert.equal(after?.status, "accepted");
		assert.equal(after?.courseId, course.id);
		assert.throws(() => designs.acceptDesign(d.id), /already/);
	});

	it("a new course gets a code that does not clash with a saved one", async () => {
		const d = started(designs.startDesign({ input: INPUT }, deps()));
		await until(d.id, "ready");
		const course = designs.acceptDesign(d.id);
		assert.notEqual(course.code, "LA", "the first LA course from the previous test already holds the code");
	});

	it("a revision replaces the course and keeps progress only for sections that still exist", async () => {
		const old = parseCourseDefinition({
			id: "c-revise01",
			code: "REV",
			title: "Old plan",
			origin: "designed",
			createdAt: "2026-10-01T00:00:00.000Z",
			materials: [{ id: "mml", title: "MML", url: BOOK, kind: "book", free: true, why: "x" }],
			sections: [
				{ id: "1.1", chapter: 1, chapterTitle: "Basics", title: "Vectors", isIntro: false, words: 0, minutes: 30, materialId: "mml" },
				{ id: "3.4", chapter: 3, chapterTitle: "Late", title: "Removed", isIntro: false, words: 0, minutes: 30, materialId: "mml" },
			],
		});
		courses.writeStoredCourse(old);
		courses.writeCourseProgressFor(old.id, { version: 1, sections: { "1.1": { done: true }, "3.4": { done: true } } });
		let sawPrevious = "";
		const d = started(
			designs.startDesign(
				{ input: INPUT, reviseCourseId: old.id, feedback: "Drop the late unit" },
				deps({ run: async (opts) => { sawPrevious = opts.previous?.feedback ?? ""; return { plan: plan(["Vectors"]), seen: [BOOK] }; } }),
			),
		);
		const ready = await until(d.id, "ready");
		assert.equal(ready.reviseCourseId, old.id);
		assert.equal(sawPrevious, "Drop the late unit");
		assert.equal(ready.plan?.id, old.id);
		const course = designs.acceptDesign(d.id);
		assert.equal(course.id, old.id);
		assert.equal(course.createdAt, "2026-10-01T00:00:00.000Z", "a revision keeps the original start date");
		assert.deepEqual(courses.readStoredCourse(old.id)?.sections.map((s) => s.id), ["1.1"]);
		assert.deepEqual(Object.keys(courses.readCourseProgressFor(old.id).sections), ["1.1"]);
		assert.equal(courses.readCourseProgressFor(old.id).sections["1.1"]?.done, true);
	});

	it("a change to a plan that is not started yet sends the old plan and the feedback to the designer", async () => {
		const first = started(designs.startDesign({ input: INPUT }, deps()));
		await until(first.id, "ready");
		let seen: { title: string; feedback: string } | undefined;
		const second = started(
			designs.startDesign(
				{ input: INPUT, reviseDesignId: first.id, feedback: "More practice" },
				deps({ run: async (opts) => { seen = { title: opts.previous?.course.title ?? "", feedback: opts.previous?.feedback ?? "" }; return { plan: plan(), seen: [BOOK] }; } }),
			),
		);
		await until(second.id, "ready");
		assert.deepEqual(seen, { title: "Linear Algebra", feedback: "More practice" });
		assert.equal(second.reviseCourseId, undefined, "nothing saved is being replaced");
		const bad = designs.startDesign({ input: INPUT, reviseDesignId: "d-missing" }, deps());
		assert.ok(!bad.ok && bad.status === 400);
	});

	it("refuses a revision of a course that is not there", () => {
		const r = designs.startDesign({ input: INPUT, reviseCourseId: "c-nothere" }, deps());
		assert.ok(!r.ok && r.status === 400);
	});

	it("refuses a bad request with 400 and a plain message", () => {
		const r = designs.startDesign({ input: { goal: "" } }, deps());
		assert.deepEqual(r, { ok: false, status: 400, error: "Say what you want to learn." });
		assert.equal(designs.startDesign(null, deps()).ok, false);
	});

	it("no model gives 412 with the tutor-model message; a missing key names the provider", () => {
		const none = designs.startDesign({ input: INPUT }, deps({ engine: () => undefined }));
		assert.deepEqual(none, { ok: false, status: 412, error: "Choose a tutor model in Settings → AI first." });
		const key = designs.startDesign({ input: INPUT }, deps({ engine: () => ({ error: "Add your OpenRouter key in Settings → AI first." }) }));
		assert.deepEqual(key, { ok: false, status: 412, error: "Add your OpenRouter key in Settings → AI first." });
	});

	it("with the real gate and an empty settings folder, the learner is asked to choose a tutor model", () => {
		const r = designs.startDesign({ input: INPUT });
		assert.deepEqual(r, { ok: false, status: 412, error: "Choose a tutor model in Settings → AI first." });
	});

	it("a third concurrent design gets 409", async () => {
		const release: Array<() => void> = [];
		const slow = deps({ run: (opts) => new Promise((resolve, reject) => {
			release.push(() => resolve({ plan: plan(), seen: [BOOK] }));
			opts.signal?.addEventListener("abort", () => reject(new Error("aborted")));
		}) });
		const a = started(designs.startDesign({ input: INPUT }, slow));
		const b = started(designs.startDesign({ input: INPUT }, slow));
		assert.equal(designs.runningDesignCount(), 2);
		const third = designs.startDesign({ input: INPUT }, slow);
		assert.ok(!third.ok && third.status === 409);
		release.forEach((r) => r());
		await until(a.id, "ready");
		await until(b.id, "ready");
		assert.equal(designs.runningDesignCount(), 0);
	});

	it("cancel stops a running design and it stays cancelled", async () => {
		const d = started(designs.startDesign({ input: INPUT }, deps({
			run: (opts) => new Promise((_resolve, reject) => opts.signal?.addEventListener("abort", () => reject(new Error("aborted")))),
		})));
		const cancelled = designs.cancelDesign(d.id);
		assert.equal(cancelled?.status, "cancelled");
		await new Promise((r) => setTimeout(r, 20));
		assert.equal(designs.designById(d.id)?.status, "cancelled");
		assert.equal(designs.runningDesignCount(), 0);
		assert.equal(designs.cancelDesign("d-missing"), null);
	});

	it("a run that fails reads as an error the learner can retry", async () => {
		const d = started(designs.startDesign({ input: INPUT }, deps({ run: async () => { throw new Error("the course designer never submitted a plan"); } })));
		const failed = await until(d.id, "error");
		assert.match(failed.error ?? "", /^Renfy couldn't build a plan/);
		assert.throws(() => designs.acceptDesign(d.id), /isn't ready/);
	});

	it("after a restart a design that was running reads as failed, never running forever", () => {
		const orphan = {
			id: "d-orphan",
			status: "running" as const,
			input: INPUT,
			activity: [],
			createdAt: "2026-11-09T09:00:00.000Z",
			updatedAt: "2026-11-09T09:00:00.000Z",
		};
		store.writeDesign(orphan);
		const seen = designs.designById("d-orphan");
		assert.equal(seen?.status, "error");
		assert.equal(seen?.error, "Renfy restarted while designing this track. Try again.");
		assert.equal(store.readDesign("d-orphan")?.status, "error", "the correction is saved");
		assert.equal(designs.designById("../etc/passwd"), null);
	});

	it("keeps only the last 40 activity lines", async () => {
		const d = started(designs.startDesign({ input: INPUT }, deps({
			run: async (opts) => {
				for (let i = 0; i < 60; i++) opts.onActivity?.(`Searching: topic ${i}`);
				return { plan: plan(), seen: [] };
			},
		})));
		const ready = await until(d.id, "ready");
		assert.equal(ready.activity.length, 40);
		assert.equal(ready.activity.at(-1)?.text, "Searching: topic 59");
	});

	it("changing a plan twice in a row updates the same course", async () => {
		const old = parseCourseDefinition({
			id: "c-twice0001", code: "TWI", title: "Old", origin: "designed", createdAt: "2026-10-01T00:00:00.000Z",
			materials: [{ id: "mml", title: "MML", url: BOOK, kind: "book", free: true, why: "x" }],
			sections: [{ id: "1.1", chapter: 1, chapterTitle: "Basics", title: "Vectors", isIntro: false, words: 0, minutes: 30, materialId: "mml" }],
		});
		courses.writeStoredCourse(old);
		const before = courses.listStoredCourses().length;
		const a = started(designs.startDesign({ input: INPUT, reviseCourseId: old.id, feedback: "one" }, deps()));
		await until(a.id, "ready");
		const b = started(designs.startDesign({ input: INPUT, reviseDesignId: a.id, feedback: "two" }, deps()));
		assert.equal(b.reviseCourseId, old.id);
		await until(b.id, "ready");
		const c = started(designs.startDesign({ input: INPUT, reviseDesignId: b.id, feedback: "three" }, deps()));
		await until(c.id, "ready");
		const course = designs.acceptDesign(c.id);
		assert.equal(course.id, old.id);
		assert.equal(course.code, "TWI", "the course keeps its code");
		assert.equal(courses.readStoredCourse(old.id)?.code, "TWI");
		assert.equal(courses.listStoredCourses().length, before);
	});

	it("progress follows a section to its new place and is dropped when the section changes", async () => {
		const sec = (id: string, title: string) => ({ id, chapter: 1, chapterTitle: "Basics", title, isIntro: false, words: 0, minutes: 30, materialId: "mml" });
		const old = parseCourseDefinition({
			id: "c-moved0001", code: "MOV", title: "Old", origin: "designed", createdAt: "2026-10-01T00:00:00.000Z",
			materials: [{ id: "mml", title: "MML", url: BOOK, kind: "book", free: true, why: "x" }],
			sections: [sec("1.1", "Vectors"), sec("1.2", "Gone")],
		});
		courses.writeStoredCourse(old);
		courses.writeCourseProgressFor(old.id, { version: 1, sections: { "1.1": { done: true }, "1.2": { done: true } } });
		const d = started(designs.startDesign({ input: INPUT, reviseCourseId: old.id }, deps({ run: async () => ({ plan: plan(["Prerequisites", " vectors"]), seen: [BOOK] }) })));
		await until(d.id, "ready");
		designs.acceptDesign(d.id);
		const progress = courses.readCourseProgressFor(old.id).sections;
		assert.equal(progress["1.2"]?.done, true);
		assert.equal(progress["1.1"], undefined);
		assert.deepEqual(Object.keys(progress), ["1.2"]);
	});

	it("an unchanged plan keeps every tick", async () => {
		const old = parseCourseDefinition({
			id: "c-same00001", code: "SAM", title: "Old", origin: "designed", createdAt: "2026-10-01T00:00:00.000Z",
			materials: [{ id: "mml", title: "MML", url: BOOK, kind: "book", free: true, why: "x" }],
			sections: [
				{ id: "1.1", chapter: 1, chapterTitle: "Basics", title: "Vectors", isIntro: false, words: 0, minutes: 30, materialId: "mml" },
				{ id: "1.2", chapter: 1, chapterTitle: "Basics", title: "Matrices", isIntro: false, words: 0, minutes: 30, materialId: "mml" },
			],
		});
		courses.writeStoredCourse(old);
		courses.writeCourseProgressFor(old.id, { version: 1, sections: { "1.1": { done: true }, "1.2": { done: true } } });
		const d = started(designs.startDesign({ input: INPUT, reviseCourseId: old.id }, deps()));
		await until(d.id, "ready");
		designs.acceptDesign(d.id);
		assert.deepEqual(Object.keys(courses.readCourseProgressFor(old.id).sections).sort(), ["1.1", "1.2"]);
	});

	it("a provider failure tells the learner what to fix and hides the raw text", async () => {
		const logged: unknown[][] = [];
		const orig = console.error;
		console.error = (...a: unknown[]) => { logged.push(a); };
		try {
			const d = started(designs.startDesign({ input: INPUT }, deps({ run: async () => { throw new Error("401 invalid api key sk-secret-123"); } })));
			const failed = await until(d.id, "error");
			assert.equal(failed.error, "Your AI provider refused the key. Check it in Settings → AI.");
			assert.ok(logged.some((a) => a.join(" ").includes("sk-secret-123")), "the raw reason is logged");
		} finally {
			console.error = orig;
		}
	});

	it("two designs that finish with the same code get different codes when accepted", async () => {
		const zq = () => ({ ...plan(), code: "ZQ" });
		const run = async () => ({ plan: zq(), seen: [BOOK] });
		const a = started(designs.startDesign({ input: INPUT }, deps({ run })));
		const b = started(designs.startDesign({ input: INPUT }, deps({ run })));
		const ra = await until(a.id, "ready");
		const rb = await until(b.id, "ready");
		assert.equal(ra.plan?.code, "ZQ");
		assert.equal(rb.plan?.code, "ZQ");
		assert.equal(designs.acceptDesign(a.id).code, "ZQ");
		assert.equal(designs.acceptDesign(b.id).code, "ZQ2");
	});
});
