/** The words on the welcome. Pure: no React Native, so Node can test it. */
import { trackColor, type EquipmentName } from "@renfy/tokens";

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

/** A track's picture: the cube for a problem track, a closed book in the track's colour otherwise. */
export function trackPicture(track: { id: string; unit?: "section" | "problem" }): EquipmentName {
	return track.unit === "problem" ? "cube" : (`book-closed-${trackColor(track.id)}` as EquipmentName);
}
