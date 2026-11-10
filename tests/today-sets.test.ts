/**
 * Today's three sets (Renfy mind gym): which equipment each set uses, what it
 * says, and which one the learner picks up now.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { applyCourseUpdate, buildCourseView, EMPTY_COURSE_PROGRESS, parseCourseDefinition, type CourseProgress } from "../src/core/course.ts";
import { defaultSet, todaySets } from "../src/core/today-sets.ts";
import { buildTodayView } from "../src/core/today.ts";

const NOW = new Date("2026-11-09T12:00:00.000Z");
const TODAY = "2026-11-09";

const lessons = parseCourseDefinition({
	id: "c-la01",
	code: "LA",
	title: "Linear Algebra",
	origin: "designed",
	materials: [{ id: "m1", title: "Book", url: "https://example.com/", kind: "book", free: true, why: "Good." }],
	sections: [1, 2, 3].map((n) => ({ id: `1.${n}`, chapter: 1, chapterTitle: "Vectors", title: `Topic ${n}`, isIntro: false, url: "https://example.com/", words: 0, minutes: 30, materialId: "m1" })),
});

const problems = parseCourseDefinition({
	id: "c-dsa00001",
	code: "DSA",
	title: "DSA sheet",
	origin: "imported",
	materials: [],
	sections: [
		{ id: "1.1", chapter: 1, chapterTitle: "Arrays", title: "Two Sum", isIntro: false, words: 0, minutes: 20, kind: "problem", difficulty: "easy" },
		{ id: "1.2", chapter: 1, chapterTitle: "Arrays", title: "3Sum", isIntro: false, words: 0, minutes: 30, kind: "problem", difficulty: "medium" },
	],
});

function sets(course: typeof lessons | null, progress: CourseProgress = EMPTY_COURSE_PROGRESS, reviews = true) {
	const view = buildTodayView({
		now: NOW,
		sessions: [],
		activity: new Map(),
		courses: course ? [buildCourseView(course, progress, [], TODAY)] : [],
		study: { workoutMinutes: 30, reviews, focusCourseId: null },
	});
	return todaySets(view);
}
const tick = (progress: CourseProgress, sectionId: string, at: string) => applyCourseUpdate(progress, { sectionId, done: true }, new Date(at));

describe("today's sets", () => {
	it("is empty until there is a track", () => {
		const s = sets(null);
		assert.deepEqual(s, { sets: [], current: null, allDone: false });
		assert.equal(defaultSet(s), null);
	});

	it("a fresh track: nothing to warm up with, the lesson is now, practice waits for a first lesson", () => {
		const s = sets(lessons);
		assert.deepEqual(s.sets.map((x) => [x.key, x.equipment, x.title, x.state]), [
			["warmup", "cards", "Warm up", "rest"],
			["main", "book", "Learn", "now"],
			["cooldown", "dumbbell", "Practise", "rest"],
		]);
		assert.equal(s.sets[0]!.line, "nothing due today");
		assert.equal(s.sets[1]!.line, "about 30 minutes");
		assert.equal(s.sets[2]!.line, "after your first lesson");
		assert.equal(s.current, "main");
		assert.equal(s.allDone, false);
		assert.equal(defaultSet(s), "main");
	});

	it("a review that is due comes first; the lesson and practice are next", () => {
		const s = sets(lessons, tick(EMPTY_COURSE_PROGRESS, "1.1", "2026-11-07T10:00:00.000Z"));
		assert.deepEqual(s.sets.map((x) => x.state), ["now", "next", "next"]);
		assert.match(s.sets[0]!.line, /^one review, about \d+ minutes$/);
		assert.equal(s.current, "warmup");
	});

	it("counts several reviews in words a person would say", () => {
		const two = tick(tick(EMPTY_COURSE_PROGRESS, "1.1", "2026-11-07T10:00:00.000Z"), "1.2", "2026-11-07T11:00:00.000Z");
		assert.match(sets(lessons, two).sets[0]!.line, /^2 reviews, about \d+ minutes$/);
	});

	it("says reviews are off instead of nothing due", () => {
		assert.equal(sets(lessons, EMPTY_COURSE_PROGRESS, false).sets[0]!.line, "reviews are off");
	});

	it("a problem track puts the cube on the rack and calls the set Solve", () => {
		const s = sets(problems);
		assert.equal(s.sets[1]!.equipment, "cube");
		assert.equal(s.sets[1]!.title, "Solve");
		assert.equal(s.sets[1]!.line, "about 20 minutes");
	});

	it("a section finished today marks the main set done and moves on to practice", () => {
		const s = sets(lessons, tick(EMPTY_COURSE_PROGRESS, "1.1", "2026-11-09T09:00:00.000Z"));
		assert.equal(s.sets[1]!.state, "done");
		assert.equal(s.sets[1]!.line, "done today");
		assert.equal(s.sets[2]!.state, "now");
		assert.equal(s.current, "cooldown");
	});

	it("a finished track rests the main set and lands the learner on the first set", () => {
		let p = EMPTY_COURSE_PROGRESS;
		for (const id of ["1.1", "1.2", "1.3"]) p = tick(p, id, "2026-10-01T10:00:00.000Z");
		const s = sets(lessons, p, false);
		assert.equal(s.sets[1]!.state, "rest");
		assert.equal(s.sets[1]!.line, "every track is finished");
		assert.equal(s.sets[1]!.equipment, "book");
	});
});
