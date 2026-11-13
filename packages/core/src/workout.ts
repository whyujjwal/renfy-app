/**
 * THE DAILY WORKOUT (Renfy, "a gym for thinking and learning"): what Today
 * asks of a learner, across every course they're taking —
 *
 *   warm-up    spaced reviews that are due, most overdue first, at most a
 *              third of the workout (5 minutes each)
 *   main set   the focus course's (Settings → Study) open lesson, else its
 *              first unfinished section; with no focus, the course used last.
 *              On a practice track it is a Solve step: the next unsolved
 *              problem plus up to two more that fit the time
 *   cool-down  practice problems on the section taught or finished last
 *
 * A step counts as done when it happened today. Pure: course views in, the
 * workout out.
 */
import type { CourseMaterial, CourseOrigin, CourseSectionView, CourseView, SectionKind } from "./course.ts";
import { localDay } from "./study.ts";

export const REVIEW_MINUTES = 5;
export const PRACTICE_MINUTES = 10;
/** The most problems one Solve step offers. */
export const MAX_PROBLEMS = 3;
/** The shortest stretch of new material worth sitting down for. */
export const MIN_SITTING_MINUTES = 25;

/** How long a learner studies new material in a day: their workout, less a full warm-up and the practice set. */
export function learnSitting(workoutMinutes: number): number {
	return Math.max(MIN_SITTING_MINUTES, workoutMinutes - Math.floor(workoutMinutes / 3) - PRACTICE_MINUTES);
}

export interface Sittings {
	/** How many days the section takes. 1 for a section that fits a day. */
	count: number;
	/** Minutes on each of those days. */
	minutes: number;
}

/**
 * A section much longer than a day's study (a paper, a long chapter) is spread over several
 * sittings of equal length, each at least a day's worth. A section that fits, or nearly fits,
 * stays whole.
 */
export function sittingsFor(sectionMinutes: number, workoutMinutes: number): Sittings {
	const sitting = learnSitting(workoutMinutes);
	if (sectionMinutes <= sitting * 1.5) return { count: 1, minutes: sectionMinutes };
	const count = Math.max(2, Math.floor(sectionMinutes / sitting));
	return { count, minutes: Math.round(sectionMinutes / count) };
}

/** "A long section: about 2 hours in all, over about 4 sittings." Null for a section that fits a day. */
export function longSectionLine(sittings: Sittings, sectionMinutes: number): string | null {
	if (sittings.count <= 1) return null;
	const hours = Math.round(sectionMinutes / 60);
	const all = sectionMinutes < 60 ? `about ${sectionMinutes} minutes` : `about ${hours} ${hours === 1 ? "hour" : "hours"}`;
	return `A long section: ${all} in all, over about ${sittings.count} sittings.`;
}

/** What starting a session needs to know about a course. */
export interface WorkoutCourse {
	id: string;
	code: string;
	title: string;
	url: string;
	origin: CourseOrigin;
	materials: CourseMaterial[];
	background?: string;
}

export interface WorkoutReview {
	courseId: string;
	section: CourseSectionView;
}

export interface WorkoutStep {
	courseId: string;
	courseTitle: string;
	section: CourseSectionView;
	minutes: number;
	/** Happened today. */
	done: boolean;
}

export interface Workout {
	warmup: { items: WorkoutReview[]; /** Due reviews beyond today's warm-up. */ more: number; minutes: number; done: boolean };
	/** finishedToday: the title of a section of this course ticked done today.
	 *  kind "problem": a Solve step; `more` holds the next problems that fit.
	 *  `minutes` is today's sitting; `sectionMinutes` is the whole section, over `sittings` days. */
	main: (WorkoutStep & { finishedToday: string | null; kind: SectionKind; more: CourseSectionView[]; sittings: number; sectionMinutes: number }) | null;
	cooldown: WorkoutStep | null;
	/** Planned minutes in all. */
	minutes: number;
	/** The courses the steps belong to, by id. */
	courses: Record<string, WorkoutCourse>;
}

function sectionsOf(course: CourseView): CourseSectionView[] {
	return course.chapters.flatMap((c) => c.sections);
}

function dayOf(iso: string | undefined): string {
	return iso ? localDay(iso) : "";
}

/** The latest session, workout or tick in a course (ISO), or "". */
function lastActivity(course: CourseView): string {
	let latest = "";
	for (const s of sectionsOf(course)) {
		for (const stamp of [...s.sessions.map((c) => c.updatedAt), ...s.practiceSessions.map((c) => c.updatedAt), s.doneAt ?? ""]) {
			if (stamp > latest) latest = stamp;
		}
	}
	return latest;
}

/** Up to two more unsolved problems after `first`, in order, that fit the minutes left. */
function moreProblems(course: CourseView, first: CourseSectionView, minutesLeft: number): CourseSectionView[] {
	const more: CourseSectionView[] = [];
	let left = minutesLeft;
	const sections = sectionsOf(course);
	for (const s of sections.slice(sections.findIndex((x) => x.id === first.id) + 1)) {
		if (more.length >= MAX_PROBLEMS - 1) break;
		if (s.done || s.kind !== "problem") continue;
		if (s.minutes > left) break;
		more.push(s);
		left -= s.minutes;
	}
	return more;
}

export function buildWorkout(input: {
	courses: readonly CourseView[];
	focusCourseId?: string | null;
	workoutMinutes: number;
	reviewsOn: boolean;
	today: string;
}): Workout {
	const { today } = input;
	const active = input.courses.filter((c) => c.available && !c.archived);

	// Warm-up: due reviews, most overdue first, at most a third of the workout.
	let warmup: Workout["warmup"] = { items: [], more: 0, minutes: 0, done: false };
	if (input.reviewsOn) {
		const due = active
			.flatMap((c) => c.dueReviews.map((section) => ({ courseId: c.id, section })))
			.sort((a, b) => (a.section.review?.dueOn ?? "").localeCompare(b.section.review?.dueOn ?? ""));
		const cap = Math.max(1, Math.floor(input.workoutMinutes / 3 / REVIEW_MINUTES));
		const items = due.slice(0, cap);
		warmup = {
			items,
			more: due.length - items.length,
			minutes: items.length * REVIEW_MINUTES,
			done: active.some((c) => sectionsOf(c).some((s) => s.lastReviewOn === today)),
		};
	}

	// Main set: the focus course first, then courses by how recently they were used.
	const byRecency = [...active].sort((a, b) => lastActivity(b).localeCompare(lastActivity(a)));
	const focus = active.find((c) => c.id === input.focusCourseId);
	const order = focus ? [focus, ...byRecency.filter((c) => c !== focus)] : byRecency;
	let main: Workout["main"] = null;
	for (const course of order) {
		// The lesson the learner has open (they may skip ahead), else the first unfinished section.
		const open = sectionsOf(course)
			.filter((s) => !s.done && s.sessions.length > 0)
			.sort((a, b) => b.sessions[0]!.updatedAt.localeCompare(a.sessions[0]!.updatedAt))[0];
		const next = open ?? course.next;
		if (!next) continue;
		const finished = sectionsOf(course)
			.filter((s) => dayOf(s.doneAt) === today)
			.sort((a, b) => (b.doneAt ?? "").localeCompare(a.doneAt ?? ""))[0];
		const touched = next.sessions.some((c) => dayOf(c.updatedAt) === today);
		const kind: SectionKind = next.kind === "problem" ? "problem" : "lesson";
		// A long lesson is planned one sitting at a time. It stays the open lesson until it is finished.
		const sit = kind === "problem" ? { count: 1, minutes: next.minutes } : sittingsFor(next.minutes, input.workoutMinutes);
		main = {
			courseId: course.id,
			courseTitle: course.title,
			section: next,
			minutes: sit.minutes,
			sittings: sit.count,
			sectionMinutes: next.minutes,
			done: Boolean(finished) || touched,
			finishedToday: finished?.title ?? null,
			kind,
			more: kind === "problem" ? moreProblems(course, next, input.workoutMinutes - warmup.minutes - PRACTICE_MINUTES - next.minutes) : [],
		};
		break;
	}

	// Cool-down: practice on the section taught or finished last.
	let target: { course: CourseView; section: CourseSectionView; at: string } | null = null;
	for (const course of active) {
		for (const section of sectionsOf(course)) {
			const at = [section.sessions[0]?.updatedAt ?? "", section.doneAt ?? ""].reduce((max, x) => (x > max ? x : max), "");
			if (at && (!target || at > target.at)) target = { course, section, at };
		}
	}
	const practicedToday = active.some((c) => sectionsOf(c).some((s) => s.practiceSessions.some((p) => dayOf(p.updatedAt) === today)));
	const cooldown: WorkoutStep | null = target
		? { courseId: target.course.id, courseTitle: target.course.title, section: target.section, minutes: PRACTICE_MINUTES, done: practicedToday }
		: null;

	const courses: Record<string, WorkoutCourse> = {};
	for (const c of active) {
		courses[c.id] = {
			id: c.id,
			code: c.code,
			title: c.title,
			url: c.url,
			origin: c.origin,
			materials: c.materials,
			...(c.background ? { background: c.background } : {}),
		};
	}
	return {
		warmup,
		main,
		cooldown,
		minutes: warmup.minutes + (main?.minutes ?? 0) + (cooldown?.minutes ?? 0),
		courses,
	};
}
