/**
 * The week in review (Renfy): week boundaries (Monday to Sunday, as the
 * Progress calendar draws them), the one-sentence summary, goal maths, an
 * empty week, a week in progress, what slipped and the Markdown copy. Pure.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { applyCourseUpdate, buildCourseView, EMPTY_COURSE_PROGRESS, parseCourseDefinition } from "../src/core/course.ts";
import type { LogEntry } from "../src/core/learning-log.ts";
import type { ProgressSession } from "../src/core/progress.ts";
import { buildWeekReview, cleanReflection, REFLECTION_MAX, resolveWeekStart, weekMarkdown, weekStartOf } from "../src/core/week-review.ts";

const at = (m: number, d: number, h = 10, min = 0) => new Date(2026, m - 1, d, h, min);
const NOW = at(11, 12, 12); // Thursday 12 Nov 2026; its week starts Monday 9 Nov
const course = parseCourseDefinition({
	id: "c-la000001",
	code: "LA",
	title: "Linear Algebra",
	origin: "designed",
	materials: [],
	sections: [1, 2, 3, 4].map((n) => ({ id: `1.${n}`, chapter: 1, chapterTitle: "Start", title: `Topic ${n}`, isIntro: false, words: 0, minutes: 30 })),
});
function view(steps: { id: string; when: Date; takeaway?: string }[], today = "2026-11-12") {
	let p = EMPTY_COURSE_PROGRESS;
	for (const s of steps) p = applyCourseUpdate(p, { sectionId: s.id, done: true, ...(s.takeaway ? { takeaway: s.takeaway } : {}) }, s.when);
	return buildCourseView(course, p, [], today);
}
const session = (id: string, kind: ProgressSession["kind"], title: string, days: [Date, number][], trackTitle = "Linear Algebra"): ProgressSession => ({
	id, title, kind, trackTitle, days: days.map(([d, minutes]) => ({ day: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`, minutes, at: d.getTime() })),
});
const input = (over: Partial<Parameters<typeof buildWeekReview>[0]> = {}) => ({ now: NOW, weeklyHours: 5, sessions: [], courses: [view([])], log: [], ...over });

describe("week boundaries", () => {
	it("starts on Monday, as the Progress calendar does", () => {
		assert.equal(weekStartOf("2026-11-12"), "2026-11-09");
		assert.equal(weekStartOf("2026-11-09"), "2026-11-09");
		assert.equal(weekStartOf("2026-11-15"), "2026-11-09"); // Sunday belongs to the week before it
		assert.equal(weekStartOf("2026-11-16"), "2026-11-16");
		assert.equal(weekStartOf("2026-03-01"), "2026-02-23"); // across a month end
	});
	it("resolves ?of= to a week no later than this one, and falls back to this week", () => {
		assert.equal(resolveWeekStart("2026-11-03", "2026-11-12"), "2026-11-02");
		assert.equal(resolveWeekStart(undefined, "2026-11-12"), "2026-11-09");
		assert.equal(resolveWeekStart("nonsense", "2026-11-12"), "2026-11-09");
		assert.equal(resolveWeekStart("2026-13-45", "2026-11-12"), "2026-11-09");
		assert.equal(resolveWeekStart("2027-01-05", "2026-11-12"), "2026-11-09");
	});
});

describe("a week in progress", () => {
	const sessions = [session("s1", "lesson", "Section 1.1: Topic 1", [[at(11, 9), 40], [at(11, 10), 20]]), session("s2", "review", "Section 1.1: Topic 1", [[at(11, 11), 15]])];
	const r = buildWeekReview(input({ sessions, courses: [view([{ id: "1.1", when: at(11, 9, 11), takeaway: "Vectors add tip to tail." }])], log: [{ id: "l1", at: at(11, 11, 9).toISOString(), day: "2026-11-11", kind: "watch", what: "A lecture", minutes: 25 } satisfies LogEntry] }));
	it("covers Monday to Sunday and knows it is not over", () => {
		assert.equal(r.weekStart, "2026-11-09");
		assert.equal(r.weekEnd, "2026-11-15");
		assert.equal(r.isCurrent, true);
		assert.equal(r.nextHref, null);
		assert.equal(r.prevHref, "/week?of=2026-11-02");
		assert.deepEqual(r.days.map((d) => d.letter), ["M", "T", "W", "T", "F", "S", "S"]);
		assert.deepEqual(r.days.map((d) => d.future), [false, false, false, false, true, true, true]);
	});
	it("adds up days, minutes and the goal", () => {
		assert.equal(r.minutes, 40 + 20 + 15 + 25);
		assert.equal(r.studyDays, 3);
		assert.equal(r.goalPct, Math.round((100 / 300) * 100));
		assert.equal(r.summary, "So far this week you have trained on 3 days for about 1 hour 40 minutes, 33% of your 5 hour goal.");
	});
	it("lists what was finished by track, and the takeaway", () => {
		assert.equal(r.groups.length, 2);
		assert.equal(r.groups[0]!.trackTitle, "Linear Algebra");
		const labels = r.groups[0]!.items.map((i) => i.label);
		assert.ok(labels.includes("Finished") && labels.includes("Review"));
		assert.ok(r.groups.some((g) => g.trackTitle === null && g.items.some((i) => i.title === "A lecture")));
		assert.deepEqual(r.takeaways.map((t) => t.text), ["Vectors add tip to tail."]);
	});
});

describe("a finished week", () => {
	it("words the summary in the past and only counts that week", () => {
		const sessions = [session("s1", "lesson", "Section 1.2: Topic 2", [[at(11, 3), 60], [at(11, 4), 60], [at(11, 5), 60], [at(11, 6), 60]]), session("s9", "lesson", "Section 1.3: Topic 3", [[at(11, 9), 90]])];
		const r = buildWeekReview(input({ of: "2026-11-02", sessions }));
		assert.equal(r.isCurrent, false);
		assert.equal(r.nextHref, "/week?of=2026-11-09");
		assert.equal(r.summary, "You trained on 4 days for about 4 hours, 80% of your 5 hour goal.");
	});
	it("counts a Sunday night in its own week and Monday morning in the next", () => {
		const sessions = [session("a", "lesson", "x", [[at(11, 8, 23, 30), 10]]), session("b", "lesson", "y", [[at(11, 9, 0, 30), 10]])];
		assert.equal(buildWeekReview(input({ of: "2026-11-02", sessions })).minutes, 10);
		assert.equal(buildWeekReview(input({ sessions })).minutes, 10);
	});
	it("shows a goal past 100 percent as it is, and no goal part when there is no time", () => {
		const long = buildWeekReview(input({ of: "2026-11-02", sessions: [session("a", "lesson", "x", [[at(11, 3), 400]])] }));
		assert.match(long.summary, /133% of your 5 hour goal\.$/);
		const ticksOnly = buildWeekReview(input({ of: "2026-11-02", courses: [view([{ id: "1.1", when: at(11, 3) }, { id: "1.2", when: at(11, 4) }])] }));
		assert.equal(ticksOnly.summary, "You trained on 2 days.");
	});
});

describe("an empty week", () => {
	it("is plain and kind", () => {
		const past = buildWeekReview(input({ of: "2026-10-26" }));
		assert.equal(past.empty, true);
		assert.match(past.summary, /^No study this week\./);
		assert.equal(past.groups.length, 0);
		const now = buildWeekReview(input());
		assert.match(now.summary, /^Nothing yet this week\./);
		assert.equal(now.days.every((d) => !d.studied), true);
	});
});

describe("what is slipping", () => {
	it("lists due reviews and quiet tracks for this week and last week only, one link each", () => {
		const done = view([{ id: "1.1", when: at(10, 20) }, { id: "1.2", when: at(10, 21) }]);
		const r = buildWeekReview(input({ courses: [done] }));
		assert.equal(r.showSlipping, true);
		const kinds = r.slipping.map((s) => s.kind);
		assert.ok(kinds.includes("reviews") && kinds.includes("quiet"));
		for (const s of r.slipping) assert.equal(s.href, "/tracks/c-la000001");
		assert.match(r.slipping.find((s) => s.kind === "reviews")!.text, /^2 reviews are waiting in Linear Algebra/);
		assert.match(r.slipping.find((s) => s.kind === "quiet")!.text, /^Linear Algebra has had no study for 22 days/);
		assert.equal(buildWeekReview(input({ courses: [done], of: "2026-10-26" })).showSlipping, false);
		assert.equal(buildWeekReview(input({ courses: [done], of: "2026-11-02" })).showSlipping, true);
	});
	it("leaves a track alone that was studied this week, one never started, and a finished one", () => {
		const fresh = buildWeekReview(input());
		assert.deepEqual(fresh.slipping, []);
		const studied = buildWeekReview(input({ courses: [view([{ id: "1.1", when: at(11, 10) }])] }));
		assert.equal(studied.slipping.some((s) => s.kind === "quiet"), false);
	});
});

describe("reflections and the copy", () => {
	it("cleans a reflection: trims, caps, and ignores what is not text", () => {
		assert.equal(cleanReflection("  hello \n"), "hello");
		assert.equal(cleanReflection(42), "");
		assert.equal(cleanReflection("x".repeat(REFLECTION_MAX + 50)).length, REFLECTION_MAX);
	});
	it("writes Markdown a learner can paste into notes", () => {
		const r = buildWeekReview(input({ sessions: [session("s1", "lesson", "Section 1.1: Topic 1", [[at(11, 9), 30]])], courses: [view([{ id: "1.1", when: at(11, 9, 11), takeaway: "Tip to tail." }])], reflection: "Short sessions worked." }));
		const md = weekMarkdown(r);
		assert.match(md, /^# Week of 9 to 15 Nov 2026/);
		assert.match(md, /So far this week you have trained/);
		assert.match(md, /## What I finished/);
		assert.match(md, /### Linear Algebra\n- Finished: Section 1\.1: Topic 1/);
		assert.match(md, /## What I wrote down\n- Tip to tail\./);
		assert.match(md, /## What worked, and what will I change next week\?\nShort sessions worked\./);
	});
});
