/**
 * THE TODAY PAGE (Lamplight redesign, learning fork): what a learner sees
 * when they open the app — the next step (the lesson in progress, or the
 * next section of the book), the reviews due today, where they are in the
 * book, and the week so far. Pure: summaries, activity and the course view
 * in; the page model out.
 */
import type { CourseSectionView, CourseView } from "./course.ts";
import { lastSevenDays, localDay, streakSummary, type StreakSummary, type WeekDay } from "./study.ts";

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

/** A session as Today shows it, with the book section it teaches, if any. */
export interface TodayItem extends TodaySession {
	section: CourseSectionView | null;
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
	course: CourseView;
	counts: { lessons: number; practice: number; studyDays: number };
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
	course: CourseView;
}): TodayView {
	const today = localDay(input.now);
	const sectionOf = new Map<string, CourseSectionView>();
	for (const chapter of input.course.chapters) {
		for (const section of chapter.sections) for (const s of section.sessions) sectionOf.set(s.id, section);
	}
	const item = (s: TodaySession): TodayItem => ({ ...s, section: sectionOf.get(s.id) ?? null });
	const active = [...input.sessions]
		.filter((s) => s.messageCount > 0)
		.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
		.map(item);
	const studyDays = [...input.activity.entries()].filter(([, n]) => n > 0).map(([day]) => day);
	return {
		dateLabel: input.now.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" }),
		today,
		streak: streakSummary(studyDays, today),
		week: lastSevenDays(new Set(studyDays), today),
		continueSession: active[0] ?? null,
		recent: active.slice(1, 6),
		course: input.course,
		counts: {
			lessons: input.sessions.filter((s) => s.kind === "teach").length,
			practice: input.sessions.filter((s) => s.kind === "practice").length,
			studyDays: studyDays.length,
		},
	};
}
