/**
 * THE TODAY PAGE (Renfy): what a learner sees when they open the app — the
 * day's workout across every course (warm-up reviews, the main set, a
 * practice cool-down; src/core/workout.ts), the session they were in the
 * middle of, their courses, the week so far, and recent sessions. Pure:
 * summaries, activity and the course views in; the page model out.
 */
import { summarizeCourse, type CourseSectionView, type CourseSummary, type CourseView } from "./course.ts";
import { lastSevenDays, localDay, streakSummary, type StreakSummary, type WeekDay } from "./study.ts";
import { weekMinutes } from "./study-time.ts";
import { buildWorkout, type Workout } from "./workout.ts";

/** The slice of a chat summary the Today page shows. */
export interface TodaySession {
	id: string;
	title: string;
	updatedAt: string;
	kind: "teach" | "practice";
	messageCount: number;
	pendingQuestion: boolean;
	pendingProblem: boolean;
}

/** A session as Today shows it, with the course section it belongs to, if any. */
export interface TodayItem extends TodaySession {
	section: CourseSectionView | null;
	courseTitle: string | null;
}

export interface TodayStudy {
	workoutMinutes: number;
	reviews: boolean;
	focusCourseId: string | null;
	/** The weekly study goal in hours (Settings → Study). */
	weeklyHours?: number;
}

export interface TodayView {
	/** "Monday 9 November". */
	dateLabel: string;
	today: string;
	streak: StreakSummary;
	week: WeekDay[];
	/** The most recent session with any conversation in it. */
	continueSession: TodayItem | null;
	/** The next few recent sessions after it. */
	recent: TodayItem[];
	workout: Workout;
	/** The courses being taken (not archived), most recently used first. */
	courses: CourseSummary[];
	study: TodayStudy;
	/** Estimated minutes studied in the last 7 days, and the weekly goal in minutes. */
	weekMinutes: number;
	goalMinutes: number;
	counts: { lessons: number; practice: number; studyDays: number };
	/** Takeaways due for a Recall drill (src/core/recall.ts); absent or 0 when none. */
	recallDue?: number;
}

/** What a session is waiting on, as a sentence, or "" when nothing is. */
export function sessionNeeds(s: Pick<TodaySession, "pendingQuestion" | "pendingProblem">): string {
	if (s.pendingQuestion) return "Your tutor is waiting for your answer.";
	if (s.pendingProblem) return "A practice problem is waiting for you.";
	return "";
}

export function buildTodayView(input: {
	now: Date;
	sessions: readonly TodaySession[];
	/** Learner actions per local day. */
	activity: ReadonlyMap<string, number>;
	courses: readonly CourseView[];
	study: TodayStudy;
	/** Estimated minutes per local day (sessions plus the learning log). */
	minutesByDay?: ReadonlyMap<string, number>;
	/** How many Recall cards are due. */
	recallDue?: number;
}): TodayView {
	const today = localDay(input.now);
	const sectionOf = new Map<string, { section: CourseSectionView; courseTitle: string }>();
	for (const course of input.courses) {
		for (const chapter of course.chapters) {
			for (const section of chapter.sections) {
				for (const s of [...section.sessions, ...section.practiceSessions]) sectionOf.set(s.id, { section, courseTitle: course.title });
			}
		}
	}
	const item = (s: TodaySession): TodayItem => {
		const owner = sectionOf.get(s.id);
		return { ...s, section: owner?.section ?? null, courseTitle: owner?.courseTitle ?? null };
	};
	const active = [...input.sessions]
		.filter((s) => s.messageCount > 0)
		.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
		.map(item);
	const studyDays = [...input.activity.entries()].filter(([, n]) => n > 0).map(([day]) => day);
	const taking = input.courses.filter((c) => c.available && !c.archived);
	return {
		dateLabel: input.now.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" }),
		today,
		streak: streakSummary(studyDays, today),
		week: lastSevenDays(new Set(studyDays), today),
		continueSession: active[0] ?? null,
		recent: active.slice(1, 6),
		workout: buildWorkout({
			courses: taking,
			focusCourseId: input.study.focusCourseId,
			workoutMinutes: input.study.workoutMinutes,
			reviewsOn: input.study.reviews,
			today,
		}),
		courses: taking.map(summarizeCourse).sort((a, b) => (b.lastActive ?? "").localeCompare(a.lastActive ?? "")),
		study: input.study,
		weekMinutes: weekMinutes(input.minutesByDay ?? new Map(), today),
		goalMinutes: (input.study.weeklyHours ?? 5) * 60,
		...(input.recallDue ? { recallDue: input.recallDue } : {}),
		counts: {
			lessons: input.sessions.filter((s) => s.kind === "teach").length,
			practice: input.sessions.filter((s) => s.kind === "practice").length,
			studyDays: studyDays.length,
		},
	};
}
