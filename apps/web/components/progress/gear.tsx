import { trackColor } from "@renfy/tokens";
import { Equipment } from "@/components/ui";

/** A track's picture: a closed book in its colour for lessons, a cube for problems. Same on every page. */
export function TrackGear({ id, unit, size = 40 }: { id: string; unit?: "section" | "problem" | null; size?: number }) {
	return <Equipment kind={unit === "problem" ? "cube" : `book-closed-${trackColor(id)}`} size={size} />;
}

/** The CSS colour of a track, for its progress bar. */
export function trackFill(id: string): string {
	return `var(--rf-track-${trackColor(id)})`;
}

/** The quiet link style used across these pages. */
export const quietLink = "font-medium text-primary hover:underline";
export const sectionTitle = "font-display text-xl font-medium leading-tight tracking-[-0.015em]";
