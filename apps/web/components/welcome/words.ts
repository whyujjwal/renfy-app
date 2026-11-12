import type { LibraryEntry } from "@renfy/core/course-library";

/** Longest name the welcome accepts. */
export const LEARNER_NAME_MAX = 60;
export const WORKOUT_MINUTES = [15, 30, 45, 60] as const;

/** What a workout of each length holds, true to how Today builds it (reviews take at most a third). */
export const LENGTH_LINE: Record<number, string> = {
	15: "A quick warm up and one short lesson.",
	30: "A short warm up, one lesson and a little practice.",
	45: "A longer warm up, a full lesson and some practice.",
	60: "Plenty of time to warm up, learn something new and practise it.",
};

/** The welcome's title: "Welcome, Maya" or "Welcome to Renfy". */
export function welcomeTitle(name: string): string {
	const who = name.trim();
	return who ? `Welcome, ${who}` : "Welcome to Renfy";
}

/** The size line's two halves, so a narrow card can break the line between them and never inside one. */
export function shelfSizeParts(entry: Pick<LibraryEntry, "sections" | "hours" | "unit">): { count: string; time: string } {
	const problems = entry.unit === "problem";
	return {
		count: `${entry.sections} ${problems ? "problem" : "section"}${entry.sections === 1 ? "" : "s"}`,
		time: `about ${entry.hours} ${entry.hours === 1 ? "hour" : "hours"}${problems ? "" : " of material"}`,
	};
}

/** "16 sections, about 6 hours of material" or "30 problems, about 15 hours". */
export function shelfSize(entry: Pick<LibraryEntry, "sections" | "hours" | "unit">): string {
	const { count, time } = shelfSizeParts(entry);
	return `${count}, ${time}`;
}
