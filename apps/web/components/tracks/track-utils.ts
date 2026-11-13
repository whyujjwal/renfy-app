/**
 * Small pure helpers for the tracks pages: words, colours, and the track
 * designer's phases. No React in here so they are easy to test.
 */
import { ApiError } from "@renfy/client";
import type { BudgetNotice } from "@renfy/core/budget";
import type { DesignBody, DesignView } from "@renfy/core/contract";
import type { CourseSectionView, CourseView } from "@renfy/core/course";
import { relativeDay } from "@renfy/core/study";
import { TRACK_COLOR_NAMES, trackColor, type TrackColorName } from "@renfy/tokens";
import type { EquipmentKind } from "@/components/ui/equipment";

/** "about 30 hours" or "about 35 minutes" of study. */
export function timeLeft(minutes: number): string {
	if (minutes < 60) return `about ${Math.max(0, minutes)} ${minutes === 1 ? "minute" : "minutes"}`;
	const hours = Math.round(minutes / 60);
	return `about ${hours} ${hours === 1 ? "hour" : "hours"}`;
}

/** "35 min" or "2 hours 5 min". */
export function minutesText(minutes: number): string {
	if (minutes < 60) return `${minutes} min`;
	const h = Math.floor(minutes / 60);
	const m = minutes % 60;
	const hours = `${h} ${h === 1 ? "hour" : "hours"}`;
	return m === 0 ? hours : `${hours} ${m} min`;
}

/** A section's name in a sentence: "Chapter 1, Introduction" or "2.1 Data manipulation". */
export function sectionName(s: Pick<CourseSectionView, "id" | "chapter" | "title" | "isIntro">): string {
	if (s.chapter === 0) return s.title;
	return s.isIntro ? `Chapter ${s.chapter}, ${s.title}` : `${s.id} ${s.title}`;
}

/** Where a section sits in its track, plus its time, as a sentence. */
export function sectionContext(s: Pick<CourseSectionView, "chapter" | "chapterTitle" | "isIntro" | "minutes">, isBook: boolean): string {
	const unit = isBook ? "chapter" : "unit";
	const where =
		s.chapter === 0
			? "Front matter, before chapter 1."
			: s.isIntro
				? `The opening of ${unit} ${s.chapter}.`
				: `Part of ${unit} ${s.chapter}, ${s.chapterTitle}.`;
	// An hour or more is more than a day's sitting: say so, in hours.
	if (s.minutes >= 60) return `${where} ${timeLeft(s.minutes).replace(/^a/, "A")} of ${isBook ? "reading" : "material"}, studied over several sittings.`;
	return `${where} About ${s.minutes} ${s.minutes === 1 ? "minute" : "minutes"}${isBook ? " of reading" : ""}.`;
}

/** "Chapter 2, in Mathematics for Machine Learning by Deisenroth": where a section's material is. */
export function sectionSource(view: Pick<CourseView, "materials">, s: Pick<CourseSectionView, "materialId" | "where">): string {
	const m = view.materials.find((x) => x.id === s.materialId) ?? (view.materials.length === 1 ? view.materials[0] : undefined);
	const name = m ? `${m.title}${m.author ? ` by ${m.author}` : ""}` : "";
	return [s.where, name].filter(Boolean).join(", in ");
}

/** "Due 3 days ago. Review 1 of 6." */
export function reviewLine(s: CourseSectionView, today: string): string {
	const r = s.review;
	if (!r) return "";
	const when = r.dueOn ? `Due ${relativeDay(r.dueOn, today)}. ` : "";
	return `${when}Review ${Math.min(r.completed + 1, r.total)} of ${r.total}.`;
}

/** A track whose sections are mostly problems to solve reads as a practice track. */
export function isPracticeTrack(view: Pick<CourseView, "chapters">): boolean {
	const sections = view.chapters.flatMap((c) => c.sections);
	return sections.length > 0 && sections.filter((s) => s.kind === "problem").length * 2 > sections.length;
}

export function hostOf(url: string): string {
	try {
		return new URL(url).host.replace(/^www\./, "");
	} catch {
		return "";
	}
}

/** Only web links are opened from a track page. */
export function safeUrl(url: string | undefined | null): string | null {
	if (!url) return null;
	try {
		const u = new URL(url);
		return u.protocol === "http:" || u.protocol === "https:" ? u.href : null;
	} catch {
		return null;
	}
}

export function trackFill(color: TrackColorName): string {
	return `var(--rf-track-${color})`;
}
export function trackInk(color: TrackColorName): string {
	return `var(--rf-track-${color}-text)`;
}

/** The n-th of the five track colours, in order. */
export function shelfColor(index: number): TrackColorName {
	return TRACK_COLOR_NAMES[index % TRACK_COLOR_NAMES.length]!;
}

/** A track's picture and colour: a cube for problems, a closed book for reading. */
export function trackArt(id: string, unit: "section" | "problem", color: TrackColorName = trackColor(id)): { kind: EquipmentKind; color: TrackColorName } {
	return { kind: unit === "problem" ? "cube" : (`book-closed-${color}` as EquipmentKind), color };
}

/** A message a learner can read, from anything a call threw. */
export function messageOf(err: unknown, fallback: string): string {
	if (err instanceof ApiError && err.message && err.status >= 400 && err.status < 500) return err.message;
	return fallback;
}

export function noticeOf(err: unknown): BudgetNotice | null {
	return err instanceof ApiError && err.notice ? err.notice : null;
}

// ------------------------------------------------------------------ the designer

export type DesignerPhase = "form" | "working" | "review" | "failed";

/** The view a design in this state belongs on. */
export function phaseForDesign(design: Pick<DesignView, "status"> | null, revising: boolean): DesignerPhase {
	if (!design) return "form";
	if (design.status === "running") return "working";
	if (design.status === "ready" || design.status === "accepted") return "review";
	if (design.status === "error") return "failed";
	// A cancelled design goes back to where it started.
	void revising;
	return "form";
}

/** The page address that holds a design, so a reload comes back to it. */
export function designUrl(designId: string | null, reviseTrackId: string | null): string {
	const query = [reviseTrackId ? `revise=${encodeURIComponent(reviseTrackId)}` : "", designId ? `design=${encodeURIComponent(designId)}` : ""]
		.filter(Boolean)
		.join("&");
	return query ? `/tracks/new?${query}` : "/tracks/new";
}

export interface DesignForm {
	goal: string;
	why: string;
	background: string;
	hours: number;
	haveMaterials: string;
	preferences: string;
}

export const HOURS = [2, 4, 6, 10] as const;
export const EMPTY_FORM: DesignForm = { goal: "", why: "", background: "", hours: 4, haveMaterials: "", preferences: "" };

export function formFromInput(input: Partial<DesignBody> | undefined | null): DesignForm {
	if (!input) return EMPTY_FORM;
	return {
		goal: input.goal ?? "",
		why: input.why ?? "",
		background: input.background ?? "",
		hours: input.hoursPerWeek ?? EMPTY_FORM.hours,
		haveMaterials: input.haveMaterials ?? "",
		preferences: input.preferences ?? "",
	};
}

/** The request body for a form: empty optional fields are left out. */
export function designBody(form: DesignForm, reviseTrackId?: string | null): DesignBody {
	const trim = (s: string) => s.trim();
	return {
		goal: trim(form.goal),
		...(trim(form.why) ? { why: trim(form.why) } : {}),
		...(trim(form.background) ? { background: trim(form.background) } : {}),
		hoursPerWeek: form.hours,
		...(trim(form.haveMaterials) ? { haveMaterials: trim(form.haveMaterials) } : {}),
		...(trim(form.preferences) ? { preferences: trim(form.preferences) } : {}),
		...(reviseTrackId ? { reviseTrackId } : {}),
	};
}

/** The goal needs at least three letters before Renfy can start. */
export function formReady(form: DesignForm): boolean {
	return form.goal.trim().length >= 3;
}

/** True when a learner's track id was made from a curated track ("js" or "js-4k2x"). */
export function isCopyOf(trackId: string, libraryId: string): boolean {
	return trackId === libraryId || (trackId.startsWith(`${libraryId}-`) && /^[0-9a-z]{4}$/.test(trackId.slice(libraryId.length + 1)));
}

/** The learner's own copy of a curated track (active or archived), if they have one. */
export function copyOfLibrary(tracks: readonly { id: string; origin: string }[], libraryId: string): string | null {
	return tracks.find((t) => t.origin === "library" && isCopyOf(t.id, libraryId))?.id ?? null;
}
