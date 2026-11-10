/**
 * Progress (Renfy learning centre): the time estimate, the streak with log
 * entries in it, the calendar levels, track pace, the timeline and its
 * Takeaways-only filter. Pure: no files, no clock.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { applyCourseUpdate, buildCourseView, EMPTY_COURSE_PROGRESS, parseCourseDefinition, type CourseProgress } from "../src/core/course.ts";
import type { LogEntry } from "../src/core/learning-log.ts";
import {
	aboutDuration,
	buildProgressView,
	daySummary,
	streakSentence,
	studyLevel,
	takeawaysOnly,
	trackPaceLine,
	weekSentence,
	type ProgressSession,
} from "../src/core/progress.ts";
import { estimateMinutesByDay, weekMinutes } from "../src/core/study-time.ts";

// Local times, so the tests hold in any timezone.
const at = (m: number, d: number, h = 10, min = 0) => new Date(2026, m - 1, d, h, min).getTime();
const NOW = new Date(2026, 10, 9, 12, 0); // Monday 9 Nov 2026
const TODAY = "2026-11-09";

const user = (t: number) => ({ role: "user", timestamp: t });
const tutor = (t: number) => ({ role: "assistant", timestamp: t });

describe("estimateMinutesByDay", () => {
	it("adds 2 minutes for the first message of a day and the gaps after it, each capped at 10", () => {
		const minutes = estimateMinutesByDay([user(at(11, 9, 10, 0)), tutor(at(11, 9, 10, 3)), user(at(11, 9, 10, 30)), tutor(at(11, 9, 10, 31))]);
		assert.equal(minutes.get("2026-11-09"), 2 + 3 + 10 + 1);
	});

	it("splits a session across the days it ran on", () => {
		const minutes = estimateMinutesByDay([user(at(11, 8, 23, 50)), tutor(at(11, 8, 23, 55)), user(at(11, 9, 0, 5)), tutor(at(11, 9, 0, 6))]);
		assert.equal(minutes.get("2026-11-08"), 2 + 5);
		assert.equal(minutes.get("2026-11-09"), 2 + 1);
	});

	it("counts a day only when the learner said something, and ignores messages with no time", () => {
		const minutes = estimateMinutesByDay([tutor(at(11, 7, 9, 0)), tutor(at(11, 7, 9, 5)), { role: "user" }, user(at(11, 8, 9, 0))]);
		assert.equal(minutes.has("2026-11-07"), false);
		assert.equal(minutes.get("2026-11-08"), 2);
	});

	it("sums the last seven days for the week", () => {
		const m = new Map([["2026-11-09", 30], ["2026-11-03", 40], ["2026-11-02", 500]]);
		assert.equal(weekMinutes(m, TODAY), 70);
	});
});

describe("wording", () => {
	it("says time as about", () => {
		assert.equal(aboutDuration(20), "about 20 minutes");
		assert.equal(aboutDuration(60), "about 1 hour");
		assert.equal(aboutDuration(200), "about 3 hours 20 minutes");
		assert.equal(aboutDuration(123), "about 2 hours 5 minutes");
		assert.equal(aboutDuration(1), "about 1 minute");
	});

	it("writes the week against the goal", () => {
		assert.equal(weekSentence({ days: 4, minutes: 200, goalHours: 5 }), "4 days and about 3 hours 20 minutes this week. Your goal is 5 hours.");
		assert.equal(weekSentence({ days: 1, minutes: 0, goalHours: 2 }), "1 day this week. Your goal is 2 hours.");
		assert.equal(weekSentence({ days: 0, minutes: 0, goalHours: 5 }), "Nothing yet this week. Your goal is 5 hours.");
	});

	it("writes the streak in words", () => {
		assert.equal(streakSentence({ current: 12, longest: 19, studiedToday: true, lastSevenDays: 7 }), "12 days in a row. Your longest is 19.");
		assert.equal(streakSentence({ current: 1, longest: 1, studiedToday: true, lastSevenDays: 1 }), "1 day in a row. Your longest is 1.");
		assert.equal(streakSentence({ current: 0, longest: 4, studiedToday: false, lastSevenDays: 0 }), "No streak right now. Your longest is 4.");
		assert.equal(streakSentence({ current: 0, longest: 0, studiedToday: false, lastSevenDays: 0 }), "No study days yet. One short session starts a streak.");
	});

	it("shades a day by the time studied", () => {
		assert.equal(studyLevel(false, 0), 0);
		assert.equal(studyLevel(true, 0), 1);
		assert.equal(studyLevel(true, 19), 1);
		assert.equal(studyLevel(true, 20), 2);
		assert.equal(studyLevel(true, 45), 3);
		assert.equal(studyLevel(true, 90), 4);
	});
});

const course = parseCourseDefinition({
	id: "c-la000001",
	code: "LA",
	title: "Linear Algebra",
	origin: "designed",
	materials: [],
	sections: Array.from({ length: 12 }, (_, i) => ({ id: `1.${i + 1}`, chapter: 1, chapterTitle: "Start", title: `Topic ${i + 1}`, isIntro: false, words: 0, minutes: 30 })),
});

function progressWith(done: { id: string; at: Date; takeaway?: string }[]): CourseProgress {
	let p = EMPTY_COURSE_PROGRESS;
	for (const d of done) {
		p = applyCourseUpdate(p, { sectionId: d.id, done: true, ...(d.takeaway ? { takeaway: d.takeaway } : {}) }, d.at);
	}
	return p;
}

const logEntry = (id: string, day: string, extra: Partial<LogEntry> = {}): LogEntry => ({
	id,
	at: `${day}T10:00:00.000`.replace(/^(.*)$/, (s) => new Date(s).toISOString()),
	day,
	kind: "read",
	what: `Entry ${id}`,
	...extra,
});

function build(over: Partial<Parameters<typeof buildProgressView>[0]> = {}) {
	return buildProgressView({ now: NOW, weeklyHours: 5, sessions: [], courses: [], log: [], ...over });
}

describe("buildProgressView", () => {
	it("counts log entries toward the streak, the longest run and this week", () => {
		const log = [
			logEntry("a", "2026-11-09", { minutes: 30 }),
			logEntry("b", "2026-11-08", { minutes: 20 }),
			logEntry("c", "2026-11-07"),
			logEntry("d", "2026-10-01"),
			logEntry("e", "2026-10-02"),
			logEntry("f", "2026-10-03"),
			logEntry("g", "2026-10-04"),
		];
		const view = build({ log });
		assert.equal(view.streak.current, 3);
		assert.equal(view.streak.longest, 4);
		assert.equal(view.week.days, 3);
		assert.equal(view.week.minutes, 50);
		assert.equal(view.week.goalMinutes, 300);
	});

	it("adds session minutes and log minutes for a day, and ticks add none", () => {
		const sessions: ProgressSession[] = [{ id: "s1", title: "Vectors", kind: "lesson", days: [{ day: TODAY, minutes: 25, at: at(11, 9, 10, 25) }] }];
		const view = build({
			sessions,
			log: [logEntry("a", TODAY, { minutes: 15 })],
			courses: [buildCourseView(course, progressWith([{ id: "1.1", at: new Date(2026, 10, 9, 11, 0) }]), [], TODAY)],
		});
		const day = view.calendar.weeks.flat().find((d) => d.day === TODAY)!;
		assert.equal(day.minutes, 40);
		assert.equal(day.lessons, 1);
		assert.equal(day.done, 1);
		assert.equal(day.logs, 1);
		assert.equal(day.level, 2);
		// A tick on its own counts as a study day with no time.
		const tickOnly = build({ courses: [buildCourseView(course, progressWith([{ id: "1.1", at: new Date(2026, 10, 9, 11, 0) }]), [], TODAY)] });
		const d2 = tickOnly.calendar.weeks.flat().find((d) => d.day === TODAY)!;
		assert.equal(d2.minutes, 0);
		assert.equal(d2.level, 1);
		assert.equal(tickOnly.week.minutes, 0);
		assert.equal(tickOnly.streak.current, 1);
	});

	it("lays out 26 weeks from Monday, with no days after today, and labels the months", () => {
		const view = build();
		assert.equal(view.calendar.weeks.length, 26);
		assert.equal(view.calendar.weeks[0]![0]!.day, "2026-05-18");
		const last = view.calendar.weeks.at(-1)!;
		assert.deepEqual(last.map((d) => d.day), ["2026-11-09"]);
		assert.ok(view.calendar.weeks.slice(0, -1).every((w) => w.length === 7));
		// The partial May at week 0 would overlap Jun at week 2, so Jun wins.
		assert.deepEqual(view.calendar.months.map((m) => m.label), ["Jun", "Jul", "Aug", "Sep", "Oct", "Nov"]);
		assert.equal(view.calendar.months[0]!.week, 2);
	});

	it("describes a day in a plain summary", () => {
		const day = { day: "2026-11-03", minutes: 45, lessons: 2, practices: 1, reviews: 0, done: 0, logs: 0, level: 3 as const };
		assert.equal(daySummary(day), "Tue 3 Nov: 2 lessons, 1 practice, about 45 minutes");
		assert.equal(daySummary({ ...day, minutes: 0, lessons: 0, practices: 0, done: 2, logs: 1, reviews: 1 }), "Tue 3 Nov: 1 review, 2 sections finished, 1 log entry");
		assert.equal(daySummary({ ...day, minutes: 0, lessons: 0, practices: 0, level: 0 }), "Tue 3 Nov: nothing");
	});

	it("works out each track's pace over the last 4 weeks and the weeks left", () => {
		// Four sections finished in the last 28 days; one older.
		const progress = progressWith([
			{ id: "1.1", at: new Date(2026, 8, 1) },
			{ id: "1.2", at: new Date(2026, 10, 2) },
			{ id: "1.3", at: new Date(2026, 10, 3) },
			{ id: "1.4", at: new Date(2026, 10, 4) },
			{ id: "1.5", at: new Date(2026, 10, 5) },
		]);
		const view = build({ courses: [buildCourseView(course, progress, [], TODAY)] });
		const track = view.tracks[0]!;
		assert.equal(track.summary.done, 5);
		assert.equal(track.pacePerWeek, 1);
		assert.equal(track.weeksToFinish, 7);
		assert.equal(track.paceLine, "about 1 section a week lately");
		assert.equal(track.estimateLine, "About 7 weeks to go at this pace");
		assert.equal(track.nudge, null);
	});

	it("gives no estimate with no recent pace, and nudges after two quiet weeks", () => {
		const progress = progressWith([{ id: "1.1", at: new Date(2026, 9, 10) }]); // 30 days ago
		const view = build({ courses: [buildCourseView(course, progress, [], TODAY)] });
		const track = view.tracks[0]!;
		assert.equal(track.pacePerWeek, 0);
		assert.equal(track.weeksToFinish, null);
		assert.equal(track.estimateLine, null);
		assert.equal(track.nudge, "No study in 4 weeks");
	});

	it("counts a log entry on a track as activity for it, and does not nudge a track with recent activity", () => {
		const progress = progressWith([{ id: "1.1", at: new Date(2026, 9, 10) }]);
		const view = build({
			courses: [buildCourseView(course, progress, [], TODAY)],
			log: [logEntry("a", "2026-11-05", { trackId: "c-la000001" })],
		});
		assert.equal(view.tracks[0]!.nudge, null);
	});

	it("leaves out archived tracks and words problem tracks as problems", () => {
		const problems = parseCourseDefinition({
			id: "c-dsa00001",
			code: "DSA",
			title: "DSA",
			origin: "imported",
			materials: [],
			sections: [1, 2, 3].map((n) => ({ id: `1.${n}`, chapter: 1, chapterTitle: "Arrays", title: `P${n}`, isIntro: false, words: 0, minutes: 20, kind: "problem" })),
		});
		const done = progressWith([{ id: "1.1", at: new Date(2026, 10, 3) }, { id: "1.2", at: new Date(2026, 10, 4) }]);
		const view = build({
			courses: [buildCourseView(problems, done, [], TODAY), buildCourseView({ ...course, archived: true }, EMPTY_COURSE_PROGRESS, [], TODAY)],
		});
		assert.equal(view.tracks.length, 1);
		assert.equal(trackPaceLine(2, "problem", false), "2 problems in the last 4 weeks");
		assert.equal(view.tracks[0]!.paceLine, "2 problems in the last 4 weeks");
	});

	it("builds the timeline: 30 days, newest first, with takeaways, titles, links and minutes", () => {
		const progress = progressWith([
			{ id: "1.1", at: new Date(2026, 10, 9, 11, 30), takeaway: "A vector is a list with rules." },
			{ id: "1.2", at: new Date(2026, 10, 7, 9, 0) },
			{ id: "1.3", at: new Date(2026, 8, 1) }, // outside 30 days
		]);
		const sessions: ProgressSession[] = [
			{ id: "chat1", title: "LA 1.1: Topic 1", kind: "lesson", trackTitle: "Linear Algebra", days: [{ day: TODAY, minutes: 25, at: at(11, 9, 10, 25) }] },
			{ id: "chat2", title: "Review of LA 1.2", kind: "review", days: [{ day: "2026-11-08", minutes: 5, at: at(11, 8, 9, 5) }] },
			{ id: "chat3", title: "Old", kind: "practice", days: [{ day: "2026-09-01", minutes: 5, at: at(9, 1, 9, 5) }] },
		];
		const log = [logEntry("l1", TODAY, { what: "Watched a lecture", kind: "watch", minutes: 45, trackId: "c-la000001", takeaway: "Eigenvectors keep their direction." })];
		const view = build({ sessions, log, courses: [buildCourseView(course, progress, [], TODAY)] });
		assert.deepEqual(view.timeline.map((g) => [g.day, g.label]), [[TODAY, "Today"], ["2026-11-08", "Yesterday"], ["2026-11-07", "Sat 7 Nov"]]);
		const today = view.timeline[0]!.items;
		assert.deepEqual(today.map((i) => i.label), ["Finished", "Lesson", "Watched"]);
		const finished = today[0]!;
		assert.equal(finished.title, "Section 1.1: Topic 1");
		assert.equal(finished.takeaway, "A vector is a list with rules.");
		assert.equal(finished.href, "/tracks/c-la000001");
		assert.equal(finished.trackTitle, "Linear Algebra");
		const watched = today[2]!;
		assert.equal(watched.title, "Watched a lecture");
		assert.equal(watched.minutes, 45);
		assert.equal(watched.logId, "l1");
		assert.equal(watched.href, "/tracks/c-la000001");
		const lesson = today[1]!;
		assert.equal(lesson.href, "/chat/chat1");
		assert.equal(lesson.minutes, 25);
		assert.equal(view.timeline[1]!.items[0]!.label, "Review");
	});

	it("filters the timeline to takeaways only and drops empty days", () => {
		const log = [
			logEntry("l1", TODAY, { takeaway: "Keep this." }),
			logEntry("l2", TODAY),
			logEntry("l3", "2026-11-08"),
		];
		const view = build({ log });
		const only = takeawaysOnly(view.timeline);
		assert.equal(only.length, 1);
		assert.deepEqual(only[0]!.items.map((i) => i.logId), ["l1"]);
	});

	it("is empty when nothing has happened", () => {
		const view = build();
		assert.equal(view.empty, true);
		assert.equal(view.timeline.length, 0);
		assert.equal(view.week.days, 0);
	});
});

describe("progress: review polish", () => {
	it("counts at most five finished sections a day toward pace", () => {
		const burst = progressWith(Array.from({ length: 12 }, (_, i) => ({ id: `1.${i + 1}`, at: new Date(2026, 10, 9, 9, i) })));
		const view = build({ courses: [buildCourseView({ ...course, sections: [...course.sections, { ...course.sections[0]!, id: "2.1", chapter: 2, title: "Later" }] }, burst, [], TODAY)] });
		assert.equal(view.tracks[0]!.pacePerWeek, 5 / 4, "a 12-section burst counts as 5");
	});

	it("orders tracks by their latest activity, log entries included", () => {
		const other = parseCourseDefinition({ id: "c-other0001", code: "OT", title: "Other", origin: "designed", materials: [], sections: course.sections });
		const view = build({
			courses: [
				buildCourseView(course, progressWith([{ id: "1.1", at: new Date(2026, 10, 5, 10, 0) }]), [], TODAY),
				buildCourseView(other, EMPTY_COURSE_PROGRESS, [], TODAY),
			],
			log: [logEntry("l1", "2026-11-08", { trackId: "c-other0001" })],
		});
		assert.deepEqual(view.tracks.map((t) => t.summary.id), ["c-other0001", "c-la000001"]);
	});

	it("never puts two month labels within three weeks of each other", () => {
		const { months } = build().calendar;
		for (let i = 1; i < months.length; i++) assert.ok(months[i]!.week - months[i - 1]!.week >= 3, `${months[i - 1]!.label} and ${months[i]!.label} collide`);
		assert.equal(months.at(-1)!.label, "Nov");
	});
});
