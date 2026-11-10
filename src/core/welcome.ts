/**
 * Words for the welcome and Today's greeting (Renfy coach, Part A). Pure.
 */

import type { LibraryEntry } from "./course-library.ts";

/** A ready-made track on the welcome's shelf (a library entry, which knows its unit). */
export type ShelfEntry = LibraryEntry;

/** What the welcome needs from the server. */
export interface WelcomeData {
	/** What the learner asked to be called, or "". */
	name: string;
	/** Is an AI connected (all three model slots set)? */
	configured: boolean;
	/** Hosted Renfy: the account name can stand in for a missing name. */
	hosted: boolean;
	workoutMinutes: number;
	/** The ready-made tracks the learner does not have yet. */
	shelf: ShelfEntry[];
}

/** Morning before 12, afternoon before 18, evening after. `hour` is 0 to 23, local. */
export function greetingFor(hour: number): "Good morning" | "Good afternoon" | "Good evening" {
	if (hour < 12) return "Good morning";
	if (hour < 18) return "Good afternoon";
	return "Good evening";
}

/** "Good morning, Maya. Tuesday 10 November." With no name: the date alone. */
export function greetingLine(name: string, hour: number, dateLabel: string): string {
	const who = name.trim();
	return who ? `${greetingFor(hour)}, ${who}. ${dateLabel}.` : dateLabel;
}

/**
 * "16 sections, about 6 hours of material" or "30 problems, about 15 hours".
 * A lesson track's hours are how long its material takes to read or watch,
 * which is less than the lessons take, so the words say so. A problem's
 * minutes are solving time, so a practice track's hours stand as they are.
 */
export function shelfSize(entry: { sections: number; hours: number; unit?: "section" | "problem" }): string {
	const { count, time } = shelfSizeParts(entry);
	return `${count}, ${time}`;
}

/** The size line's two halves, so a narrow card can break the line between them and never inside one. */
export function shelfSizeParts(entry: { sections: number; hours: number; unit?: "section" | "problem" }): { count: string; time: string } {
	const problems = entry.unit === "problem";
	return {
		count: `${entry.sections} ${problems ? "problem" : "section"}${entry.sections === 1 ? "" : "s"}`,
		time: `about ${entry.hours} ${entry.hours === 1 ? "hour" : "hours"}${problems ? "" : " of material"}`,
	};
}

/** The welcome's title: "Welcome, Maya" or "Welcome to Renfy". */
export function welcomeTitle(name: string): string {
	const who = name.trim();
	return who ? `Welcome, ${who}` : "Welcome to Renfy";
}
