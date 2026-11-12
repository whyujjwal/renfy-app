/**
 * The words of "Set complete": which sentences the finish panel shows for which
 * kind of session, what is left out when there is no data, and when the title
 * reads "Workout complete". Pure: facts in, words out.
 */
import { aboutDuration } from "@renfy/core/progress";
import { addDays } from "@renfy/core/study";

export type SetRole = "lesson" | "practice" | "review";

export interface SetFacts {
	role: SetRole;
	/** A lesson role on a problem is "solved", not "finished". */
	problem: boolean;
	/** "Section 4.1: Softmax Regression". */
	label: string;
	/** The learner's local day, "YYYY-MM-DD". */
	today: string;
	/** When the section is next due for review (local day), when known. */
	nextReviewOn?: string | null;
	/** Estimated minutes of this session, when it has any. */
	minutes?: number | null;
	/** Check questions answered in this session, and how many were right first time. */
	checks?: number;
	rightFirst?: number;
	/** The first section the learner has ever finished. */
	firstEver?: boolean;
	/** Nothing is left in today's workout after this set. */
	workoutDone: boolean;
}

export interface SetWords {
	title: "Set complete" | "Workout complete";
	/** One main sentence, then the numbers, then the first-ever line: each only when there is something to say. */
	sentences: string[];
}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** A due day in words: "today", "tomorrow", "in 3 days", or past two weeks "on Friday 13 November". */
export function whenPhrase(day: string, today: string): string {
	if (day <= today) return "today";
	if (day === addDays(today, 1)) return "tomorrow";
	for (let n = 2; n <= 13; n++) if (day === addDays(today, n)) return `in ${n} days`;
	const [y, m, d] = day.split("-").map(Number) as [number, number, number];
	return `on ${WEEKDAYS[new Date(y, m - 1, d).getDay()]} ${d} ${MONTHS[m - 1]}`;
}

/** "About 18 minutes and 5 checks, 4 right first time." Parts with no data are left out. */
export function statsSentence(f: Pick<SetFacts, "minutes" | "checks" | "rightFirst">): string | null {
	const checks = Math.max(0, Math.floor(f.checks ?? 0));
	const minutes = f.minutes && f.minutes >= 1 ? aboutDuration(f.minutes) : null;
	const checkText = checks > 0 ? `${checks} ${checks === 1 ? "check" : "checks"}` : null;
	const head = [minutes, checkText].filter((x): x is string => x !== null).join(" and ");
	if (!head) return null;
	const right = checks > 0 ? `, ${Math.min(checks, Math.max(0, Math.floor(f.rightFirst ?? 0)))} right first time` : "";
	return `${head[0]!.toUpperCase()}${head.slice(1)}${right}.`;
}

export function setCompleteWords(f: SetFacts): SetWords {
	const sentences: string[] = [];
	if (f.role === "lesson" && f.problem) {
		sentences.push(`You solved ${f.label}. It comes back to solve again ${whenPhrase(f.nextReviewOn ?? addDays(f.today, 1), f.today)}.`);
	} else if (f.role === "lesson") {
		sentences.push(`You finished ${f.label}. It comes back for a short review ${whenPhrase(f.nextReviewOn ?? addDays(f.today, 1), f.today)}, before it fades.`);
	} else if (f.role === "review") {
		sentences.push(f.nextReviewOn ? `${f.label} is fresh again. It comes back ${whenPhrase(f.nextReviewOn, f.today)}.` : `${f.label} is fresh again.`);
	} else {
		sentences.push(`Practice done on ${f.label}.`);
	}
	const stats = statsSentence(f);
	if (stats) sentences.push(stats);
	if (f.firstEver && f.role === "lesson") sentences.push("That was your first one. Come back tomorrow and it starts to stick.");
	return { title: f.workoutDone ? "Workout complete" : "Set complete", sentences };
}

export type NextSetKind = "learn" | "practise";

/** The panel's buttons: the main one, and the quiet one that stays. */
export function setCompleteButtons(f: { next: NextSetKind | null; workoutDone: boolean }): { main: string; mainGoes: "next" | "today"; stay: string } {
	if (f.next) return { main: `Next set: ${f.next === "practise" ? "Practise" : "Learn"}`, mainGoes: "next", stay: "Keep going here" };
	return { main: f.workoutDone ? "Done for today" : "Back to today", mainGoes: "today", stay: "Keep going here" };
}
