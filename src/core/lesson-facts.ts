/**
 * WHAT A FINISHED SET CAN SAY (Renfy coach): the numbers behind the "Set
 * complete" panel for one session, beyond what the lesson link holds. Pure:
 * the session's messages and the track views in, the facts out.
 *
 *  - minutes: the app's own estimate (src/core/study-time.ts), all days of the session.
 *  - checks: check questions the learner answered in the session (the quiz
 *    tool, not predictions, not probes, not dismissed); rightFirst: how many
 *    of them were right (each question is answered once).
 *  - firstEver: this is the only dated finished section the learner has.
 *  - nextReviewOn: when the section is next due for review (local day), or null.
 */
import type { CourseView } from "./course.ts";
import { estimateMinutesByDay, type TimedMessage } from "./study-time.ts";

export interface LessonFacts {
	/** Local day, "YYYY-MM-DD". */
	today: string;
	minutes: number | null;
	checks: number;
	rightFirst: number;
	firstEver: boolean;
	nextReviewOn: string | null;
}

/** The slice of a stored message the facts read. */
export interface FactMessage extends TimedMessage {
	toolName?: string;
	isError?: boolean;
	details?: unknown;
}

/** Check questions answered, and how many were right. */
export function checkStats(messages: readonly FactMessage[]): { checks: number; rightFirst: number } {
	let checks = 0;
	let rightFirst = 0;
	for (const m of messages) {
		if (m.role !== "toolResult" || m.toolName !== "quiz" || m.isError) continue;
		const d = m.details as { kind?: string; questionType?: string; dismissed?: boolean; correct?: boolean } | null | undefined;
		if (!d || d.kind !== "quiz" || d.dismissed || d.questionType === "predict") continue;
		checks++;
		if (d.correct === true) rightFirst++;
	}
	return { checks, rightFirst };
}

export function lessonFacts(input: {
	today: string;
	messages: readonly FactMessage[];
	courses: readonly CourseView[];
	courseId: string;
	sectionId: string;
}): LessonFacts {
	const total = [...estimateMinutesByDay(input.messages).values()].reduce((a, b) => a + b, 0);
	const sections = input.courses.flatMap((c) => c.chapters.flatMap((ch) => ch.sections.map((s) => ({ courseId: c.id, section: s }))));
	const here = sections.find((x) => x.courseId === input.courseId && x.section.id === input.sectionId)?.section;
	const dated = sections.filter((x) => x.section.done && x.section.doneAt).length;
	return {
		today: input.today,
		minutes: total >= 1 ? Math.round(total) : null,
		...checkStats(input.messages),
		firstEver: Boolean(here?.done && here.doneAt && dated === 1),
		nextReviewOn: here?.review?.dueOn ?? null,
	};
}
