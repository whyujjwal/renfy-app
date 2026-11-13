/** Pure rules for the tracks screens. No React Native imports, so Node can test them. */
import type { CourseChapterView, CourseSectionView, CourseSummary, CourseView } from "@renfy/core/course";
import { trackColor, trackColors, type EquipmentName, type TrackColorName } from "@renfy/tokens";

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
