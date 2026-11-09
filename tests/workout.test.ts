/**
 * The daily workout (Renfy platform, Task 5): a warm-up of spaced reviews,
 * the main set (the focus course's next section) and a cool-down (practice
 * on the last section taught), across every course. Pure.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
	applyCourseUpdate,
	buildCourseView,
	EMPTY_COURSE_PROGRESS,
	parseCourseDefinition,
	type CourseChatRef,
	type CourseProgress,
	type CourseView,
} from "../src/core/course.ts";
import { buildWorkout } from "../src/core/workout.ts";

const TODAY = "2026-11-09";

function course(id: string, code: string, sections: number) {
	return parseCourseDefinition({
		id,
		code,
		title: `Course ${code}`,
		origin: "designed",
		materials: [{ id: "m1", title: "Book", url: "https://example.com/", kind: "book", free: true, why: "Good." }],
		sections: Array.from({ length: sections }, (_, i) => ({
			id: `1.${i + 1}`, chapter: 1, chapterTitle: "Unit", title: `${code} section ${i + 1}`, isIntro: false,
			url: "https://example.com/", words: 0, minutes: 30, materialId: "m1",
		})),
	});
}

/** Sections ticked three days ago with no reviews yet: all due today. */
function ticked(ids: string[], at = "2026-11-06T10:00:00.000Z"): CourseProgress {
	let p = EMPTY_COURSE_PROGRESS;
	for (const id of ids) p = applyCourseUpdate(p, { sectionId: id, done: true }, new Date(at));
	return p;
}

function view(id: string, code: string, progress: CourseProgress = EMPTY_COURSE_PROGRESS, chats: CourseChatRef[] = [], n = 6): CourseView {
	return buildCourseView(course(id, code, n), progress, chats, TODAY);
}

describe("daily workout", () => {
	it("fits two reviews into a 30-minute workout's warm-up", () => {
		const a = view("c-a", "A", ticked(["1.1", "1.2", "1.3", "1.4"]));
		const w = buildWorkout({ courses: [a], workoutMinutes: 30, reviewsOn: true, today: TODAY });
		assert.equal(w.warmup.items.length, 2);
		assert.equal(w.warmup.more, 2);
		assert.equal(w.warmup.minutes, 10);
		assert.equal(w.main?.section.id, "1.5");
	});

	it("skips the warm-up when reviews are off", () => {
		const a = view("c-a", "A", ticked(["1.1", "1.2"]));
		const w = buildWorkout({ courses: [a], workoutMinutes: 30, reviewsOn: false, today: TODAY });
		assert.deepEqual(w.warmup.items, []);
		assert.equal(w.warmup.minutes, 0);
	});

	it("takes the main set from the focus course, even when another was used more recently", () => {
		const a = view("c-a", "A");
		const b = view("c-b", "B", EMPTY_COURSE_PROGRESS, [{ id: "t1", title: "B 1.1: B section 1", updatedAt: "2026-11-09T08:00:00.000Z", kind: "teach" }]);
		assert.equal(buildWorkout({ courses: [a, b], focusCourseId: "c-a", workoutMinutes: 30, reviewsOn: true, today: TODAY }).main?.courseId, "c-a");
		assert.equal(buildWorkout({ courses: [a, b], workoutMinutes: 30, reviewsOn: true, today: TODAY }).main?.courseId, "c-b", "no focus: the course used last");
	});

	it("follows the lesson you have open rather than the first unread section", () => {
		const a = view("c-a", "A", EMPTY_COURSE_PROGRESS, [
			{ id: "t1", title: "A 1.3: A section 3", updatedAt: "2026-11-08T08:00:00.000Z", kind: "teach" },
		]);
		const w = buildWorkout({ courses: [a], workoutMinutes: 30, reviewsOn: true, today: TODAY });
		assert.equal(w.main?.section.id, "1.3");
	});

	it("cools down on the last section you were taught", () => {
		const a = view("c-a", "A", EMPTY_COURSE_PROGRESS, [{ id: "t1", title: "A 1.2: A section 2", updatedAt: "2026-11-08T08:00:00.000Z", kind: "teach" }]);
		const b = view("c-b", "B", EMPTY_COURSE_PROGRESS, [{ id: "t2", title: "B 1.1: B section 1", updatedAt: "2026-11-02T08:00:00.000Z", kind: "teach" }]);
		const w = buildWorkout({ courses: [a, b], workoutMinutes: 30, reviewsOn: true, today: TODAY });
		assert.equal(w.cooldown?.courseId, "c-a");
		assert.equal(w.cooldown?.section.id, "1.2");
		assert.equal(w.cooldown?.done, false);
	});

	it("marks steps done when they happened today", () => {
		const chats: CourseChatRef[] = [
			{ id: "t1", title: "A 1.1: A section 1", updatedAt: `${TODAY}T09:00:00.000Z`, kind: "teach" },
			{ id: "p1", title: "Practice: A 1.1: A section 1", updatedAt: `${TODAY}T10:00:00.000Z`, kind: "practice" },
		];
		const w = buildWorkout({ courses: [view("c-a", "A", EMPTY_COURSE_PROGRESS, chats)], workoutMinutes: 30, reviewsOn: true, today: TODAY });
		assert.equal(w.main?.done, true);
		assert.equal(w.cooldown?.done, true);
	});

	it("counts a section finished today as the main set done", () => {
		const a = view("c-a", "A", ticked(["1.1"], `${TODAY}T09:00:00.000Z`));
		const w = buildWorkout({ courses: [a], workoutMinutes: 30, reviewsOn: true, today: TODAY });
		assert.equal(w.main?.section.id, "1.2");
		assert.equal(w.main?.done, true);
		assert.equal(w.main?.finishedToday, "A section 1");
	});

	it("leaves archived courses out", () => {
		const archived = { ...view("c-a", "A", ticked(["1.1", "1.2"])), archived: true };
		const w = buildWorkout({ courses: [archived], workoutMinutes: 30, reviewsOn: true, today: TODAY });
		assert.deepEqual(w.warmup.items, []);
		assert.equal(w.main, null);
	});
});

describe("daily workout: practice tracks", () => {
	function practiceView(progress: CourseProgress = EMPTY_COURSE_PROGRESS): CourseView {
		const track = parseCourseDefinition({
			id: "c-dsa", code: "DSA", title: "DSA sheet", origin: "imported", materials: [],
			sections: [
				{ id: "1.1", chapter: 1, chapterTitle: "Arrays", title: "Two Sum", isIntro: false, url: "https://leetcode.com/problems/two-sum/", words: 0, minutes: 20, kind: "problem", difficulty: "easy" },
				{ id: "1.2", chapter: 1, chapterTitle: "Arrays", title: "3Sum", isIntro: false, url: "https://leetcode.com/problems/3sum/", words: 0, minutes: 30, kind: "problem", difficulty: "medium" },
				{ id: "1.3", chapter: 1, chapterTitle: "Arrays", title: "4Sum", isIntro: false, url: "https://leetcode.com/problems/4sum/", words: 0, minutes: 30, kind: "problem", difficulty: "medium" },
				{ id: "1.4", chapter: 1, chapterTitle: "Arrays", title: "Trapping Rain Water", isIntro: false, url: "https://leetcode.com/problems/trapping-rain-water/", words: 0, minutes: 40, kind: "problem", difficulty: "hard" },
			],
		});
		return buildCourseView(track, progress, [], TODAY);
	}

	it("makes the main step a Solve step with the next problems that fit the time", () => {
		const w = buildWorkout({ courses: [practiceView()], workoutMinutes: 60, reviewsOn: true, today: TODAY });
		assert.equal(w.main?.kind, "problem");
		assert.equal(w.main?.section.id, "1.1");
		assert.deepEqual(w.main?.more.map((s) => s.id), ["1.2"], "20 + 30 fit in the time left; 4Sum would not");
	});

	it("never offers more than three problems, and none on a lesson track", () => {
		const long = buildWorkout({ courses: [practiceView()], workoutMinutes: 240, reviewsOn: true, today: TODAY });
		assert.equal(1 + (long.main?.more.length ?? 0), 3);
		const lesson = buildWorkout({ courses: [view("c-a", "A")], workoutMinutes: 240, reviewsOn: true, today: TODAY });
		assert.equal(lesson.main?.kind, "lesson");
		assert.deepEqual(lesson.main?.more, []);
	});
});
