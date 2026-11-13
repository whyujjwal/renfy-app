/** The words on Today and the welcome. Pure: no React Native, so Node can test it. */
import type { StreakSummary } from "@renfy/core/study";
import { longSectionLine } from "@renfy/core/workout";
import type { SetKey, SetState } from "@renfy/core/today-sets";
import { trackColor, type EquipmentName } from "@renfy/tokens";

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

/** "Welcome, Maya" or "Welcome to Renfy". */
export function welcomeTitle(name: string): string {
	const who = name.trim();
	return who ? `Welcome, ${who}` : "Welcome to Renfy";
}

/** "16 sections, about 6 hours of material" or "30 problems, about 15 hours". */
export function shelfSize(entry: { sections: number; hours: number; unit?: "section" | "problem" }): string {
	const problems = entry.unit === "problem";
	const count = `${entry.sections} ${problems ? "problem" : "section"}${entry.sections === 1 ? "" : "s"}`;
	const time = `about ${entry.hours} ${entry.hours === 1 ? "hour" : "hours"}${problems ? "" : " of material"}`;
	return `${count}, ${time}`;
}

/** What a workout of each length holds. */
export const LENGTH_LINE: Record<number, string> = {
	15: "A quick warm up and one short lesson.",
	30: "A short warm up, one lesson and a little practice.",
	45: "A longer warm up, a full lesson and some practice.",
	60: "Plenty of time to warm up, learn something new and practise it.",
};

/** The week, said plainly. */
export function weekLine(streak: Pick<StreakSummary, "current" | "lastSevenDays" | "studiedToday">): string {
	const { current, lastSevenDays, studiedToday } = streak;
	const days = `You studied ${lastSevenDays} of the last 7 days.`;
	if (current >= 2) return `${days} That is ${current} days in a row${studiedToday ? "." : ". Study today to keep it going."}`;
	if (lastSevenDays === 0) return "No study this week yet. One short workout starts a streak.";
	return days;
}

/** "About 45 minutes today." */
export function workoutLine(minutes: number): string {
	if (minutes <= 0) return "Nothing planned yet.";
	return `About ${minutes} ${minutes === 1 ? "minute" : "minutes"} today.`;
}

/** Which of the three sets this is, counted from one. */
export function setNumber(key: SetKey): 1 | 2 | 3 {
	return key === "warmup" ? 1 : key === "main" ? 2 : 3;
}

export function setStateLabel(state: SetState): string {
	return state === "now" ? "Now" : state === "next" ? "Next" : state === "done" ? "Done" : "Rest";
}

/** A track's picture: the cube for a problem track, a closed book in the track's colour otherwise. */
export function trackPicture(track: { id: string; unit?: "section" | "problem" }): EquipmentName {
	return track.unit === "problem" ? "cube" : (`book-closed-${trackColor(track.id)}` as EquipmentName);
}

/** "just now", "5 minutes ago", "3 hours ago", "yesterday", "4 days ago", else the day. */
export function timeAgo(iso: string, now: Date = new Date()): string {
	const then = new Date(iso).getTime();
	if (Number.isNaN(then)) return "";
	const mins = Math.max(0, Math.round((now.getTime() - then) / 60_000));
	if (mins < 1) return "just now";
	if (mins < 60) return `${mins} ${mins === 1 ? "minute" : "minutes"} ago`;
	const hours = Math.round(mins / 60);
	if (hours < 24) return `${hours} ${hours === 1 ? "hour" : "hours"} ago`;
	const days = Math.round(hours / 24);
	if (days === 1) return "yesterday";
	if (days < 14) return `${days} days ago`;
	return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long" });
}

/** The reasons a start can fail, in plain words. */
export const START_FAILURE = "That did not start. Check your connection and try again.";

/** The Learn set's time: "About 29 minutes." or, for a long section, "About 29 minutes today. A long section: about 2 hours in all, over about 4 sittings." */
export function learnTimeLine(main: { minutes: number; sittings: number; sectionMinutes: number }): string {
	const long = longSectionLine({ count: main.sittings, minutes: main.minutes }, main.sectionMinutes);
	return `About ${main.minutes} ${main.minutes === 1 ? "minute" : "minutes"}${long ? " today" : ""}.${long ? ` ${long}` : ""}`;
}
