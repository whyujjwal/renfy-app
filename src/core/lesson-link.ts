/**
 * THE LESSON LINK (Renfy mind gym): what a session's header needs to close
 * the loop inside the lesson. Which track and section the session belongs
 * to, whether it is the lesson, a practice workout or a spaced review, where
 * it sits in today's workout, and what to do next. Pure: the track views and
 * the Today view in, the link out (or null for a session of no section).
 *
 * A lesson or a practice session is found on its section in the track view.
 * Review sessions are not in the view: they live in the saved progress
 * (`reviewChatIds`), so the caller passes them in `reviewSessions`.
 *
 * Starting a review, or finishing the day's lesson, moves the workout on
 * (the review is no longer due; the main set becomes the next section). Such
 * a session still counts as its set when that happened today.
 */
import { sectionLabel, summarizeCourse, type CourseSectionView, type CourseView } from "./course.ts";
import { localDay, type ReviewVerdict } from "./study.ts";
import { todaySets, type SetState } from "./today-sets.ts";
import type { TodayView } from "./today.ts";

export type LessonRole = "lesson" | "practice" | "review";

export interface LessonLink {
	track: { id: string; title: string; unit: "section" | "problem" };
	section: { id: string; label: string; title: string; done: boolean; kind: "lesson" | "problem" };
	role: LessonRole;
	/** Where this session sits in today's workout, when it is part of it. */
	workout: { index: 0 | 1 | 2; states: [SetState, SetState, SetState] } | null;
	/** The next thing to do today after this session, if any. */
	next: { label: string; href: string | null; action: "practice" | null; courseId: string; sectionId: string } | null;
	/** For a review session that has a result: how it went (verdict null = closed ungraded). */
	reviewResult?: { verdict: ReviewVerdict | null; note: string };
}

/** A spaced-review session, as the saved progress records it. */
export interface ReviewSessionRef {
	chatId: string;
	courseId: string;
	sectionId: string;
	/** When the review started (ISO), when known. */
	startedAt?: string;
}

interface Found {
	course: CourseView;
	section: CourseSectionView;
	role: LessonRole;
	review?: ReviewSessionRef;
}

function findSession(chatId: string, courses: readonly CourseView[], reviewSessions: readonly ReviewSessionRef[]): Found | null {
	for (const course of courses) {
		for (const chapter of course.chapters) {
			for (const section of chapter.sections) {
				if (section.sessions.some((c) => c.id === chatId)) return { course, section, role: "lesson" };
				if (section.practiceSessions.some((c) => c.id === chatId)) return { course, section, role: "practice" };
			}
		}
	}
	const review = reviewSessions.find((r) => r.chatId === chatId);
	const course = review && courses.find((c) => c.id === review.courseId);
	const section = course?.chapters.flatMap((c) => c.sections).find((s) => s.id === review!.sectionId);
	return review && course && section ? { course, section, role: "review", review } : null;
}

/** The set of today's workout this session is, or null when it is not part of it. */
function setIndex({ course, section, role, review }: Found, today: TodayView): 0 | 1 | 2 | null {
	const { warmup, main, cooldown } = today.workout;
	if (role === "lesson") {
		if (!main || main.courseId !== course.id) return null;
		const finishedToday = section.done && section.doneAt !== undefined && localDay(section.doneAt) === today.today;
		return main.section.id === section.id || finishedToday ? 1 : null;
	}
	if (role === "practice") {
		return cooldown && cooldown.courseId === course.id && cooldown.section.id === section.id ? 2 : null;
	}
	const due = warmup.items.some((item) => item.courseId === course.id && item.section.id === section.id);
	const startedToday = review?.startedAt ? localDay(review.startedAt) === today.today : section.lastReviewOn === today.today;
	return due || startedToday ? 0 : null;
}

export function lessonLink(
	chatId: string,
	input: { courses: readonly CourseView[]; today: TodayView; reviewSessions?: readonly ReviewSessionRef[] },
): LessonLink | null {
	const { today } = input;
	const found = findSession(chatId, input.courses, input.reviewSessions ?? []);
	if (!found) return null;
	const { course, section, role } = found;

	// A set with nothing in it today (reviews switched off, say) is not a place to be.
	const sets = todaySets(today).sets;
	const at = sets.length === 3 ? setIndex(found, today) : null;
	const index = at !== null && sets[at]!.state !== "rest" ? at : null;

	const { main, cooldown } = today.workout;
	let next: LessonLink["next"] = null;
	if (role === "lesson" && index === 1 && cooldown && !cooldown.done) {
		next = { label: `Practise ${sectionLabel(cooldown.section)}`, href: null, action: "practice", courseId: cooldown.courseId, sectionId: cooldown.section.id };
	} else if (role === "review" && index === 0 && main && !main.done) {
		// Continue the lesson that is open; a lesson not started yet is started from Today.
		const open = main.section.sessions[0];
		next = { label: sectionLabel(main.section), href: open ? `/chat/${open.id}` : "/", action: null, courseId: main.courseId, sectionId: main.section.id };
	}

	// This review's result: reviews of a section are listed oldest first, like its `reviewResults`.
	let reviewResult: LessonLink["reviewResult"];
	if (role === "review") {
		const mine = (input.reviewSessions ?? []).filter((r) => r.courseId === course.id && r.sectionId === section.id);
		const saved = section.reviewResults?.[mine.findIndex((r) => r.chatId === chatId)];
		if (saved && (saved.verdict || saved.note)) reviewResult = { verdict: saved.verdict ?? null, note: saved.note ?? "" };
	}

	return {
		track: { id: course.id, title: course.title, unit: summarizeCourse(course).unit },
		section: { id: section.id, label: sectionLabel(section), title: section.title, done: section.done, kind: section.kind === "problem" ? "problem" : "lesson" },
		role,
		workout: index === null ? null : { index, states: [sets[0]!.state, sets[1]!.state, sets[2]!.state] },
		next,
		...(reviewResult ? { reviewResult } : {}),
	};
}
