import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { CourseSectionView, CourseView } from "../src/course.ts";
import type { ProgressView } from "../src/progress.ts";
import type { ReviewResult, ReviewState } from "../src/study.ts";
import { AVATAR_PATTERN, PROFILE_BACKDROPS, buildProfile, calibration, cleanLink, hoursLine, labelOn, sectionOverdue, sectionStrength, newAvatarKey, parseProfileSettings, showedUp, TOPIC_LABELS } from "../src/profile.ts";

const st = (step: number, dueOn: string | null = null): ReviewState => ({ dueOn, due: false, step, total: 6, completed: step });

function sec(id: string, o: Partial<CourseSectionView> & { chapter?: number } = {}): CourseSectionView {
	return {
		id, chapter: o.chapter ?? 1, chapterTitle: "Ch", title: `T${id}`, isIntro: false, words: 0,
		done: false, sessions: [], practiceSessions: [], minutes: 10, review: null, reviewResults: [], reviewDates: [],
		worked: false, imported: false, ...o,
	} as CourseSectionView;
}
/** A finished, worked section on the given ladder step. */
const fin = (id: string, step: number, dueOn: string | null, o: Partial<CourseSectionView> = {}) =>
	sec(id, { done: true, doneAt: "2026-10-01T10:00:00Z", worked: true, review: st(step, dueOn), ...o });

function course(sections: CourseSectionView[], o: Partial<CourseView> = {}): CourseView {
	const chapters = new Map<number, CourseSectionView[]>();
	for (const s of sections) chapters.set(s.chapter, [...(chapters.get(s.chapter) ?? []), s]);
	return {
		id: "t", code: "T", title: "Track", url: "", origin: "designed", materials: [], available: true,
		total: sections.length, done: sections.filter((s) => s.done).length, next: null, dueReviews: [], minutesLeft: 0,
		chapters: [...chapters.entries()].map(([chapter, list]) => ({ chapter, title: list[0]!.chapterTitle, sections: list, done: list.filter((s) => s.done).length, total: list.length })),
		...o,
	} as CourseView;
}

function progress(o: Partial<ProgressView> = {}, trackLines: { id: string; paceLine: string | null; lastActivity: string | null }[] = []): ProgressView {
	return {
		today: "2026-11-10", week: { days: 0, minutes: 0, goalMinutes: 300 }, streak: {} as never,
		calendar: { weeks: [], months: [] }, timeline: [], empty: false,
		tracks: trackLines.map((t) => ({ summary: { id: t.id }, lastActivity: t.lastActivity, paceLine: t.paceLine })) as never,
		...o,
	};
}

describe("sectionStrength", () => {
	it("ticked with nothing behind it is worth nothing; worked and six got-its is 1", () => {
		assert.equal(sectionStrength({ done: true, imported: false, worked: false, review: st(0) }), 0);
		assert.equal(sectionStrength({ done: true, imported: true, worked: true, review: st(6) }), 0);
		assert.equal(sectionStrength({ done: true, imported: false, worked: true, review: st(0) }), 0.3);
		assert.equal(sectionStrength({ done: true, imported: false, worked: true, review: st(6) }), 1);
	});
	it("is 0 when not done", () => {
		assert.equal(sectionStrength({ done: false, imported: false, worked: true, review: null }), 0);
	});
});

describe("sectionOverdue", () => {
	it("is overdue a week after the due day", () => {
		assert.equal(sectionOverdue({ done: true, review: st(1, "2026-11-01") }, "2026-11-08"), false);
		assert.equal(sectionOverdue({ done: true, review: st(1, "2026-11-01") }, "2026-11-09"), true);
		assert.equal(sectionOverdue({ done: true, review: st(6, null) }, "2027-01-01"), false);
		assert.equal(sectionOverdue({ done: false, review: null }, "2027-01-01"), false);
	});
});

describe("calibration", () => {
	it("ten very-sure reviews, eight right", () => {
		const r = [...Array(8).fill({ sure: 3, verdict: "got" }), { sure: 3, verdict: "lost" }, { sure: 3, verdict: "shaky" }] as ReviewResult[];
		assert.equal(calibration(r)!.sentence, "Well calibrated: when I say I'm very sure, I'm right about 8 times in 10.");
		assert.equal(calibration(r.slice(0, 9)), null);
	});
	it("prefixes by score and ignores other results", () => {
		const mk = (got: number) => [
			...Array(got).fill({ sure: 3, verdict: "got" }), ...Array(10 - got).fill({ sure: 3, verdict: "lost" }),
			{ sure: 1, verdict: "got" }, { sure: 3 }, null,
		] as ReviewResult[];
		assert.match(calibration(mk(5))!.sentence, /^Fairly well calibrated: .* 5 times in 10\.$/);
		assert.match(calibration(mk(7))!.sentence, /^Fairly well calibrated: /);
		assert.match(calibration(mk(4))!.sentence, /^Often surer than the results: .* 4 times in 10\.$/);
	});
});

describe("labelOn", () => {
	it("a topic fades by date alone", () => {
		const t = { label: "solid" as const, fadesOn: "2026-12-01" };
		assert.equal(labelOn(t, "2026-11-30"), "solid");
		assert.equal(labelOn(t, "2026-12-01"), "fading");
		assert.equal(labelOn({ label: "just-started", fadesOn: "2026-12-01" }, "2027-01-01"), "just-started");
		assert.equal(labelOn({ label: "building", fadesOn: null }, "2030-01-01"), "building");
	});
	it("has display names", () => {
		assert.deepEqual(Object.values(TOPIC_LABELS), ["Solid", "Paused", "Building", "Just started"]);
	});
});

describe("showedUp and hoursLine", () => {
	it("counts only the last 21 days", () => {
		const days = [{ day: "2026-11-10" }, { day: "2026-10-21" }, { day: "2026-10-20" }, { day: "2026-09-01" }];
		assert.equal(showedUp(days, "2026-11-10"), "Showed up 2 of the last 21 days.");
	});
	it("words hours", () => {
		assert.equal(hoursLine(0.4), "Under an hour a week.");
		assert.equal(hoursLine(5.2), "About 5 hours a week.");
		assert.equal(hoursLine(1), "About 1 hour a week.");
	});
});

describe("buildProfile", () => {
	const base = { today: "2026-11-10", firstDay: "2026-09-03" };

	it("an imported-only track yields no topics", () => {
		const c = course([sec("1", { done: true, imported: true, review: st(0) }), sec("2", { done: true, imported: true, review: st(0) })]);
		const p = buildProfile({ courses: [c], progress: progress(), ...base });
		assert.deepEqual(p.topics, []);
		assert.equal(p.since, "2026-09");
	});

	it("topic strength, name and id", () => {
		const c = course([fin("1.1", 6, null), sec("1.2"), sec("1.3"), sec("1.4")]);
		const [t] = buildProfile({ courses: [c], progress: progress(), ...base }).topics;
		assert.equal(t!.id, "t:1");
		assert.equal(t!.name, "Ch");
		assert.equal(t!.sections, 4);
		assert.equal(t!.finished, 1);
		assert.equal(t!.strength, 0.25);
	});

	it("label order: under a quarter finished and overdue is just-started", () => {
		const secs = [fin("1", 1, "2026-10-01"), ...Array.from({ length: 11 }, (_, i) => sec(`x${i}`))];
		const [t] = buildProfile({ courses: [course(secs)], progress: progress(), ...base }).topics;
		assert.equal(t!.label, "just-started");
	});

	it("fading, solid and building", () => {
		const fading = course([1, 2, 3].map((i) => fin(`${i}`, 1, "2026-10-01")), { id: "a" });
		const solid = course([1, 2, 3].map((i) => fin(`${i}`, 5, "2026-12-01")), { id: "b" });
		const building = course([1, 2, 3].map((i) => fin(`${i}`, 2, "2026-12-01")), { id: "c" });
		const p = buildProfile({ courses: [fading, solid, building], progress: progress(), ...base });
		const by = Object.fromEntries(p.topics.map((t) => [t.trackId, t]));
		assert.equal(by.a!.label, "fading");
		assert.equal(by.b!.label, "solid");
		assert.equal(by.c!.label, "building");
		assert.deepEqual(p.topics.map((t) => t.trackId), ["b", "c", "a"]);
	});

	it("fadesOn is the k-th overdue day", () => {
		const three = course([fin("1", 2, "2026-12-10"), fin("2", 2, "2026-12-01"), fin("3", 2, "2026-12-20")]);
		assert.equal(buildProfile({ courses: [three], progress: progress(), ...base }).topics[0]!.fadesOn, "2026-12-09");
		const four = course([fin("1", 2, "2026-12-10"), fin("2", 2, "2026-12-01"), fin("3", 2, "2026-12-20"), fin("4", 2, "2026-12-05")]);
		assert.equal(buildProfile({ courses: [four], progress: progress(), ...base }).topics[0]!.fadesOn, "2026-12-13");
		const few = course([fin("1", 2, "2026-12-10"), fin("2", 2, null), fin("3", 2, null), fin("4", 2, null)]);
		assert.equal(buildProfile({ courses: [few], progress: progress(), ...base }).topics[0]!.fadesOn, null);
	});

	it("marker: null under three answers, 0.66 for answers 1, 2, 3, skipping a skipped latest", () => {
		const r = (...sure: (1 | 2 | 3 | null)[]) => sure.map((s) => (s ? { sure: s, verdict: "got" as const } : null));
		const two = course([fin("1", 2, "2026-12-01", { reviewResults: r(1) }), fin("2", 2, "2026-12-01", { reviewResults: r(2) }), fin("3", 2, "2026-12-01")]);
		assert.equal(buildProfile({ courses: [two], progress: progress(), ...base }).topics[0]!.marker, null);
		const three = course([fin("1", 2, "2026-12-01", { reviewResults: r(1) }), fin("2", 2, "2026-12-01", { reviewResults: r(2) }), fin("3", 2, "2026-12-01", { reviewResults: r(3) })]);
		assert.equal(buildProfile({ courses: [three], progress: progress(), ...base }).topics[0]!.marker, 0.66);
		const skipped = course([fin("1", 2, "2026-12-01", { reviewResults: [{ sure: 1 }, null] }), fin("2", 2, "2026-12-01", { reviewResults: r(2) }), fin("3", 2, "2026-12-01", { reviewResults: r(3) })]);
		assert.equal(buildProfile({ courses: [skipped], progress: progress(), ...base }).topics[0]!.marker, 0.66);
	});

	it("calibration hint appears only when there is no sentence", () => {
		const p = buildProfile({ courses: [course([fin("1", 2, "2026-12-01")])], progress: progress(), ...base });
		assert.equal(p.calibration, null);
		assert.equal(p.calibrationHint, "Answer 'how sure' on a few more reviews to see how well your confidence matches your results.");
		const results = Array.from({ length: 10 }, () => ({ sure: 3 as const, verdict: "got" as const }));
		const q = buildProfile({ courses: [course([fin("1", 2, "2026-12-01", { reviewResults: results })])], progress: progress(), ...base });
		assert.ok(q.calibration);
		assert.equal(q.calibrationHint, null);
	});

	it("track lines for learning and practice tracks", () => {
		const learn = course([fin("1", 2, "2026-12-01"), sec("2"), sec("3")], { id: "l", title: "Learn" });
		const prac = course(
			[fin("1", 2, "2026-12-01", { kind: "problem", reviewResults: [{ verdict: "got" }] }), fin("2", 2, "2026-12-01", { kind: "problem" }), sec("3", { kind: "problem" })],
			{ id: "p", title: "Prac" },
		);
		const pr = progress({}, [
			{ id: "l", paceLine: "about 2 sections a week lately", lastActivity: "2026-11-08T09:00:00Z" },
			{ id: "p", paceLine: null, lastActivity: null },
		]);
		const p = buildProfile({ courses: [learn, prac], progress: pr, ...base });
		assert.equal(p.tracks[0]!.line, "Section 2 of 3. About 2 sections a week lately.");
		assert.equal(p.tracks[0]!.lastActiveOn, "2026-11-08");
		assert.equal(p.tracks[1]!.line, "2 solved, 1 solved again from memory.");
		assert.equal(p.tracks[1]!.lastActiveOn, null);
	});

	it("a track with no sections is neutral; imported ticks are not solves", () => {
		const empty = course([], { id: "e", title: "Empty" });
		const prac = course(
			[fin("1", 2, "2026-12-01", { kind: "problem" }), sec("2", { kind: "problem", done: true, imported: true, review: st(0) })],
			{ id: "p", title: "Prac" },
		);
		const p = buildProfile({ courses: [empty, prac], progress: progress(), ...base });
		assert.equal(p.tracks[0]!.line, "No sections yet.");
		assert.equal(p.tracks[1]!.line, "1 solved, 0 solved again from memory.");
	});

	it("takeaways newest first, days and hours from the progress calendar", () => {
		const c = course([
			fin("1", 2, "2026-12-01", { takeaway: "old", takeawayAt: "2026-10-02T10:00:00Z" }),
			fin("2", 2, "2026-12-01", { takeaway: "new", takeawayAt: "2026-11-02T10:00:00Z" }),
		]);
		const day = (d: string, level: 0 | 1 | 2 | 3 | 4, minutes = 0) => ({ day: d, level, minutes });
		const pr = progress({ calendar: { weeks: [[day("2026-05-01", 4), day("2026-11-05", 1, 120), day("2026-11-06", 3, 120), day("2026-11-07", 0)]], months: [] } } as never);
		const p = buildProfile({ courses: [c], progress: pr, ...base });
		assert.deepEqual(p.takeaways.map((t) => t.text), ["new", "old"]);
		assert.equal(p.takeaways[0]!.on, "2026-11-02");
		assert.deepEqual(p.days, [{ day: "2026-11-05", level: 1 }, { day: "2026-11-06", level: 2 }]);
		assert.equal(p.hoursPerWeek, 1);
	});
});

describe("parseProfileSettings (version 2)", () => {
	it("reads the old block names into the new ones and drops the rest", () => {
		assert.deepEqual(
			parseProfileSettings({ hide: ["tracks", "map", "calendar", "calibration", "topics", "nope"] }).hide,
			["shelf", "graph", "days", "topics"],
		);
	});
	it("keeps an avatar only when it matches the pattern", () => {
		assert.equal(parseProfileSettings({ avatar: "abc123xyz0" }).avatar, "abc123xyz0");
		for (const bad of ["", "ABC123xyz0", "short", "a".repeat(17), "abc 123 xy", 5, null]) assert.equal(parseProfileSettings({ avatar: bad }).avatar, "");
		assert.equal(parseProfileSettings({}).avatar, "");
		assert.equal(parseProfileSettings("junk").avatar, "");
	});
	it("cleans links, drops the bad ones, de-duplicates and keeps at most three", () => {
		const s = parseProfileSettings({ links: ["github.com/a", "http://github.com/a", "javascript:alert(1)", "https://b.com", "c.org", "d.net", 7] });
		assert.deepEqual(s.links, ["https://github.com/a", "https://b.com", "https://c.org"]);
		assert.deepEqual(parseProfileSettings({ links: "github.com/a" }).links, []);
	});
	it("reads argumentId and keeps it null otherwise", () => {
		assert.equal(parseProfileSettings({ argumentId: "arg_1" }).argumentId, "arg_1");
		assert.equal(parseProfileSettings({ argumentId: "" }).argumentId, null);
		assert.equal(parseProfileSettings({ argumentId: 4 }).argumentId, null);
		assert.equal(parseProfileSettings(null).argumentId, null);
	});
});

describe("cleanLink", () => {
	it("makes a web address https", () => {
		assert.equal(cleanLink("github.com/maya"), "https://github.com/maya");
		assert.equal(cleanLink("http://github.com/maya"), "https://github.com/maya");
		assert.equal(cleanLink("  https://github.com/maya  "), "https://github.com/maya");
	});
	it("rejects anything else", () => {
		for (const bad of ["javascript:alert(1)", "https://a@b.com", "https://x", "https://e.com/<b>", "", "   ", "data:text/html,hi", "ftp://e.com", "https://e.com/a b", 3, null])
			assert.equal(cleanLink(bad), null, String(bad));
	});
	it("a 201-character address is rejected and a 200-character one is kept", () => {
		const base = "https://e.com/";
		assert.equal(cleanLink(base + "a".repeat(200 - base.length)), base + "a".repeat(200 - base.length));
		assert.equal(cleanLink(base + "a".repeat(201 - base.length)), null);
	});
});

describe("newAvatarKey", () => {
	it("is ten lower-case characters and matches the pattern", () => {
		assert.equal(newAvatarKey(() => 0), "aaaaaaaaaa");
		assert.equal(newAvatarKey(() => 0.999999), "9999999999");
		assert.match(newAvatarKey(), AVATAR_PATTERN);
		assert.match(newAvatarKey(() => 0), AVATAR_PATTERN);
	});
});

describe("the header background setting", () => {
	it("is one of four, the plain page unless the learner chose another", () => {
		assert.deepEqual([...PROFILE_BACKDROPS], ["plain", "paper", "sky", "glass"]);
		assert.equal(parseProfileSettings({}).backdrop, "plain");
		for (const b of PROFILE_BACKDROPS) assert.equal(parseProfileSettings({ backdrop: b }).backdrop, b);
		for (const bad of ["neon", "", "GLASS", 3, null, ["sky"]]) assert.equal(parseProfileSettings({ backdrop: bad }).backdrop, "plain");
	});
});

