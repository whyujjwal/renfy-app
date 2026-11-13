/**
 * A section much longer than a day's study (a paper, a long chapter) is spread over several sittings.
 * Today plans one sitting, never the whole section; the tutor is told to teach it over several days.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildCourseView, courseLessonPrompt, EMPTY_COURSE_PROGRESS, parseCourseDefinition, type CourseChatRef } from "../src/course.ts";
import { buildWorkout, learnSitting, longSectionLine, sittingsFor } from "../src/workout.ts";

const TODAY = "2026-11-09";

function paperTrack(minutes: number, origin: "library" | "designed" = "library") {
	return parseCourseDefinition({
		id: "papers",
		code: "DLP",
		title: "Deep learning, paper by paper",
		origin,
		materials: [{ id: "m1", title: "Papers on the transformer", url: "https://example.org/", kind: "paper", free: true, why: "The founding papers." }],
		sections: [
			{ id: "1.1", chapter: 1, chapterTitle: "The transformer", title: "Attention Is All You Need", isIntro: false, url: "https://example.org/attention", words: 0, minutes, where: "Paper, 15 pages", materialId: "m1" },
			{ id: "1.2", chapter: 1, chapterTitle: "The transformer", title: "BERT", isIntro: false, url: "https://example.org/bert", words: 0, minutes: 30, materialId: "m1" },
		],
	});
}

describe("how much new material fits a day", () => {
	it("is the workout less a full warm-up and the practice set, and never under 25 minutes", () => {
		assert.equal(learnSitting(60), 30);
		assert.equal(learnSitting(45), 25);
		assert.equal(learnSitting(30), 25);
		assert.equal(learnSitting(15), 25);
	});

	it("keeps a section that fits, or nearly fits, as one sitting", () => {
		assert.deepEqual(sittingsFor(24, 30), { count: 1, minutes: 24 });
		assert.deepEqual(sittingsFor(36, 30), { count: 1, minutes: 36 });
	});

	it("spreads a long section over equal sittings, each at least a day's worth", () => {
		assert.deepEqual(sittingsFor(45, 30), { count: 2, minutes: 23 });
		assert.deepEqual(sittingsFor(60, 30), { count: 2, minutes: 30 });
		assert.deepEqual(sittingsFor(116, 30), { count: 4, minutes: 29 });
		assert.deepEqual(sittingsFor(240, 30), { count: 9, minutes: 27 });
		// A longer workout means longer sittings and fewer of them.
		assert.deepEqual(sittingsFor(116, 60), { count: 3, minutes: 39 });
	});

	it("says so in a sentence, and says nothing for a section that fits", () => {
		assert.equal(longSectionLine({ count: 4, minutes: 29 }, 116), "A long section: about 2 hours in all, over about 4 sittings.");
		assert.equal(longSectionLine({ count: 2, minutes: 23 }, 45), "A long section: about 45 minutes in all, over about 2 sittings.");
		assert.equal(longSectionLine({ count: 1, minutes: 24 }, 24), null);
	});
});

describe("Today with a long section", () => {
	it("plans one sitting of it, not the whole section", () => {
		const w = buildWorkout({ courses: [buildCourseView(paperTrack(116), EMPTY_COURSE_PROGRESS, [], TODAY)], workoutMinutes: 30, reviewsOn: true, today: TODAY });
		assert.equal(w.main?.section.id, "1.1");
		assert.equal(w.main?.minutes, 29);
		assert.equal(w.main?.sittings, 4);
		assert.equal(w.main?.sectionMinutes, 116);
		// The day is one sitting, not two hours.
		assert.equal(w.minutes, 29);
	});

	it("leaves an ordinary section exactly as it was", () => {
		const w = buildWorkout({ courses: [buildCourseView(paperTrack(30), EMPTY_COURSE_PROGRESS, [], TODAY)], workoutMinutes: 30, reviewsOn: true, today: TODAY });
		assert.equal(w.main?.minutes, 30);
		assert.equal(w.main?.sittings, 1);
		assert.equal(w.main?.sectionMinutes, 30);
	});

	it("keeps the open long section as the next day's Learn set, done once it was worked on that day", () => {
		const yesterday: CourseChatRef[] = [{ id: "c1", title: "DLP 1.1: Attention Is All You Need", updatedAt: "2026-11-08T10:00:00.000Z", kind: "teach" }];
		const before = buildWorkout({ courses: [buildCourseView(paperTrack(116), EMPTY_COURSE_PROGRESS, yesterday, TODAY)], workoutMinutes: 30, reviewsOn: true, today: TODAY });
		assert.equal(before.main?.section.id, "1.1");
		assert.equal(before.main?.done, false);
		const today: CourseChatRef[] = [{ ...yesterday[0]!, updatedAt: "2026-11-09T09:00:00.000Z" }];
		const after = buildWorkout({ courses: [buildCourseView(paperTrack(116), EMPTY_COURSE_PROGRESS, today, TODAY)], workoutMinutes: 30, reviewsOn: true, today: TODAY });
		assert.equal(after.main?.section.id, "1.1");
		assert.equal(after.main?.done, true);
	});
});

describe("the tutor and a long section", () => {
	it("is told how long the section is, how long a sitting is, and to stop and pick up again", () => {
		const t = paperTrack(116);
		const prompt = courseLessonPrompt(t, t.sections[0]!, { sittingMinutes: 29, sittings: 4 });
		assert.match(prompt, /about 116 minutes of material/);
		assert.match(prompt, /about 29 minutes at a time/);
		assert.match(prompt, /where we stopped/);
	});

	it("is told nothing extra for a section that fits a day", () => {
		const t = paperTrack(30);
		assert.equal(courseLessonPrompt(t, t.sections[1]!, { sittingMinutes: 30, sittings: 1 }), courseLessonPrompt(t, t.sections[1]!));
		assert.doesNotMatch(courseLessonPrompt(t, t.sections[1]!), /at a time/);
	});
});
