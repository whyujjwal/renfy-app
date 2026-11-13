/** Pure rules for the tracks screens. No React Native imports, so Node can test them. */
import type { CourseChapterView, CourseSectionView, CourseSummary, CourseView } from "@renfy/core/course";
import { trackColor, trackColors, type EquipmentName, type TrackColorName } from "@renfy/tokens";
import { TRACK_AREA_LABEL, TRACK_LEVEL_LABEL, type TrackArea, type TrackLevel } from "@renfy/core/course";
import type { LibraryEntry } from "@renfy/core/course-library";
import { authorLine, type CommunityTrack } from "@renfy/core/community";
import { areaGroups, entryScale, entryShelfLine, levelGroups, shelfAreas, shelfLevels, type ShelfFilter } from "@renfy/core/track-shelf";

/** Where the full web app lives; track design and import happen there. */
export function webAppUrl(base: string | undefined = process.env.EXPO_PUBLIC_WEB_URL): string {
	const b = (base ?? "").trim().replace(/\/+$/, "");
	return b || "https://renfy.app";
}

export function designUrl(base?: string): string {
	return `${webAppUrl(base)}/tracks/new`;
}

/**
 * The web app's links come back in the data ("/tracks/abc", "/week?of=2026-11-02").
 * The phone has different routes: tracks are "/track/abc".
 */
export function mobileRoute(href: string): string {
	if (href === "/tracks/new" || href === "/tracks/import") return "/tracks/add";
	const track = /^\/tracks\/([^/?#]+)\/?$/.exec(href);
	if (track) return `/track/${track[1]}`;
	return href;
}

export function unitWord(unit: "section" | "problem", count: number): string {
	const one = unit === "problem" ? "problem" : "section";
	return count === 1 ? one : `${one}s`;
}

/** "3 of 12 sections". */
export function progressLine(t: Pick<CourseSummary, "done" | "total" | "unit">): string {
	return `${t.done} of ${t.total} ${unitWord(t.unit, t.total)}`;
}

export function dueLine(n: number): string {
	if (n <= 0) return "";
	return n === 1 ? "1 review due" : `${n} reviews due`;
}

export function nextLine(t: Pick<CourseSummary, "nextTitle" | "done" | "total">): string {
	if (t.total === 0) return "No sections yet";
	if (!t.nextTitle) return "All done";
	return `Next: ${t.nextTitle}`;
}

export function trackLook(id: string, scheme: "light" | "dark"): { name: TrackColorName; fill: string; text: string; picture: EquipmentName } {
	const name = trackColor(id);
	const c = trackColors[name];
	return { name, fill: c.fill[scheme], text: c.text[scheme], picture: `book-closed-${name}` };
}

export interface SectionActions {
	/** The main button: start, continue or read again. */
	primary: string;
	tick: string;
	untick: string;
}

export function sectionActions(s: Pick<CourseSectionView, "kind" | "sessions" | "done">): SectionActions {
	const problem = s.kind === "problem";
	const started = s.sessions.length > 0;
	return {
		primary: problem ? (started ? "Continue solving" : "Start solving") : started ? "Continue lesson" : "Start lesson",
		tick: problem ? "Mark as solved" : "Mark as read",
		untick: problem ? "Mark as not solved" : "Mark as not read",
	};
}

/** The chapter to open first: the one holding the next section, else the first. */
export function defaultOpenChapter(view: Pick<CourseView, "chapters" | "next">): number | null {
	if (view.chapters.length === 0) return null;
	if (view.next) {
		const hit = view.chapters.find((c) => c.sections.some((s) => s.id === view.next!.id));
		if (hit) return hit.chapter;
	}
	return view.chapters[0]!.chapter;
}

export function chapterLine(c: Pick<CourseChapterView, "done" | "total">): string {
	return `${c.done} of ${c.total}`;
}

/** The session to reopen for a section, newest first. */
export function resumeChatId(s: Pick<CourseSectionView, "sessions">): string | null {
	return s.sessions[0]?.id ?? null;
}

export function minutesLine(minutes: number): string {
	if (minutes < 1) return "";
	if (minutes < 60) return `about ${minutes} min`;
	const h = Math.round((minutes / 60) * 10) / 10;
	return `about ${h} ${h === 1 ? "hour" : "hours"}`;
}

/** A section's time in a row: "about 35 min", or "1 hour 56 min, over several sittings" once it is more than a sitting. */
export function sectionTimeLine(minutes: number): string {
	if (minutes < 1) return "";
	if (minutes < 60) return `about ${minutes} min`;
	const h = Math.floor(minutes / 60);
	const m = minutes % 60;
	return `${h} ${h === 1 ? "hour" : "hours"}${m === 0 ? "" : ` ${m} min`}, over several sittings`;
}

/** Library entries as a line: "12 sections, about 6 hours". */
export function libraryLine(e: { sections: number; hours: number; unit: "section" | "problem" }): string {
	return `${e.sections} ${unitWord(e.unit, e.sections)}, about ${e.hours} ${e.hours === 1 ? "hour" : "hours"}`;
}

// ------------------------------------------------------------------ curated tracks by shelf and level


export type { ShelfFilter };

/** The curated tracks in labelled sections: by subject for the Add screen, by level for a first track. */
export function shelfSections(entries: readonly LibraryEntry[], filter: ShelfFilter, by: "area" | "level"): Array<{ key: string; label: string; entries: LibraryEntry[] }> {
	return by === "area"
		? areaGroups(entries, filter).map((g) => ({ key: g.area ?? "more", label: g.label, entries: g.entries }))
		: levelGroups(entries, filter).map((g) => ({ key: g.level ?? "more", label: g.label, entries: g.entries }));
}

/** What the two filters offer. Empty when there is nothing to choose between. */
export function shelfFilterOptions(entries: readonly LibraryEntry[]): { areas: Array<{ value: TrackArea | "all"; label: string }>; levels: Array<{ value: TrackLevel | "all"; label: string }> } {
	const areas = shelfAreas(entries);
	const levels = shelfLevels(entries);
	return {
		areas: areas.length > 1 ? [{ value: "all", label: "All subjects" }, ...areas.map((a) => ({ value: a, label: TRACK_AREA_LABEL[a] }))] : [],
		levels: levels.length > 1 ? [{ value: "all", label: "All levels" }, ...levels.map((l) => ({ value: l, label: TRACK_LEVEL_LABEL[l] }))] : [],
	};
}

/** The lines on a curated track's card. */
export function libraryCard(e: LibraryEntry): { shelf: string; scale: string; knowFirst: string | null } {
	return { shelf: entryShelfLine(e), scale: entryScale(e), knowFirst: e.prerequisites ?? null };
}

// ------------------------------------------------------------------ community tracks

/** Where a learner looks for sharing: it is done on the web. */
export const SHARING_NOTE = "To share a track you planned, or withdraw one, open it on the web.";

/** The lines on a community track's card. */
export function communityCard(t: CommunityTrack): { by: string; learners: string; scale: string; materials: string | null } {
	return {
		by: authorLine(t.by),
		learners: t.learners === 0 ? "Nobody has added it yet" : `${t.learners} ${t.learners === 1 ? "learner" : "learners"} added it`,
		scale: libraryLine(t),
		materials: t.materials.length > 0 ? `Built on ${t.materials.join(", ")}` : null,
	};
}

/** A link that is a web link, or null: only those are opened. */
export function webLink(url: string | null | undefined): string | null {
	if (!url) return null;
	try {
		const u = new URL(url);
		return u.protocol === "http:" || u.protocol === "https:" ? u.href : null;
	} catch {
		return null;
	}
}
