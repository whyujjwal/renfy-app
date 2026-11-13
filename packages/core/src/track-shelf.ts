/**
 * How the curated tracks are laid out for a learner (web and phone share this): by shelf in the shelves' own
 * order, easiest first inside a shelf, or by level; narrowed by area and level. It never names a track or counts
 * them, so a new track file shows up on the right shelf with no edit here.
 */
import type { LibraryEntry } from "./course-library.ts";
import { TRACK_AREAS, TRACK_AREA_LABEL, TRACK_LEVELS, TRACK_LEVEL_LABEL, type TrackArea, type TrackLevel } from "./course.ts";

export interface ShelfFilter {
	area?: TrackArea | "all";
	level?: TrackLevel | "all";
}

export interface AreaGroup {
	/** Null for tracks that name no shelf. */
	area: TrackArea | null;
	label: string;
	entries: LibraryEntry[];
}

export interface LevelGroup {
	level: TrackLevel | null;
	label: string;
	entries: LibraryEntry[];
}

const levelRank = (l: TrackLevel | undefined) => (l ? TRACK_LEVELS.indexOf(l) : TRACK_LEVELS.length);
const areaRank = (a: TrackArea | undefined) => (a ? TRACK_AREAS.indexOf(a) : TRACK_AREAS.length);

function keep(entries: readonly LibraryEntry[], f: ShelfFilter): LibraryEntry[] {
	return entries.filter((x) => (!f.area || f.area === "all" || x.area === f.area) && (!f.level || f.level === "all" || x.level === f.level));
}

/** By shelf, shelves in the order of TRACK_AREAS, easier tracks first. Tracks with no shelf come last. */
export function areaGroups(entries: readonly LibraryEntry[], filter: ShelfFilter = {}): AreaGroup[] {
	const out: AreaGroup[] = [];
	for (const area of [...TRACK_AREAS, null]) {
		const group = keep(entries, filter)
			.filter((x) => (x.area ?? null) === area)
			.sort((a, b) => levelRank(a.level) - levelRank(b.level) || a.title.localeCompare(b.title));
		if (group.length > 0) out.push({ area, label: area ? TRACK_AREA_LABEL[area] : "More tracks", entries: group });
	}
	return out;
}

/** By level, easiest first, each level by shelf. For a learner choosing where to start. */
export function levelGroups(entries: readonly LibraryEntry[], filter: ShelfFilter = {}): LevelGroup[] {
	const out: LevelGroup[] = [];
	for (const level of [...TRACK_LEVELS, null]) {
		const group = keep(entries, filter)
			.filter((x) => (x.level ?? null) === level)
			.sort((a, b) => areaRank(a.area) - areaRank(b.area) || a.title.localeCompare(b.title));
		if (group.length > 0) out.push({ level, label: level ? TRACK_LEVEL_LABEL[level] : "More tracks", entries: group });
	}
	return out;
}

/** The shelves that have a track, in order: what the area filter offers. */
export function shelfAreas(entries: readonly LibraryEntry[]): TrackArea[] {
	return TRACK_AREAS.filter((a) => entries.some((x) => x.area === a));
}

/** The levels that have a track, easiest first: what the level filter offers. */
export function shelfLevels(entries: readonly LibraryEntry[]): TrackLevel[] {
	return TRACK_LEVELS.filter((l) => entries.some((x) => x.level === l));
}

/** "189 sections, about 30 hours". */
export function entryScale(e: Pick<LibraryEntry, "sections" | "hours" | "unit">): string {
	const unit = e.unit === "problem" ? "problem" : "section";
	return `${e.sections} ${unit}${e.sections === 1 ? "" : "s"}, about ${e.hours} ${e.hours === 1 ? "hour" : "hours"}`;
}

/** "Maths" to "maths", but "CS theory" stays as it is. */
const lowerFirst = (t: string) => (/^[A-Z][a-z]/.test(t) ? t.charAt(0).toLowerCase() + t.slice(1) : t);

/** "Advanced, machine learning", or "" when the track names neither. */
export function entryShelfLine(e: Pick<LibraryEntry, "level" | "area">): string {
	const parts = [e.level ? TRACK_LEVEL_LABEL[e.level] : "", e.area ? lowerFirst(TRACK_AREA_LABEL[e.area]) : ""].filter(Boolean);
	return parts.join(", ");
}
