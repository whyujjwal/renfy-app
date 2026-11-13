/**
 * Ready-made courses (Renfy): course definitions shipped with the app in
 * courses/library/*.json that anyone can add with one click.
 */
import type { CourseDefinition, CourseSection, Difficulty, MaterialKind, SectionKind, TrackArea, TrackLevel } from "./course.ts";

export interface LibraryEntry {
	id: string;
	title: string;
	summary: string;
	sections: number;
	/** Rough hours of material to read or watch (solving time for problems), at least 1. */
	hours: number;
	/** "problem" when every section is a problem (a practice track), else "section". */
	unit: "section" | "problem";
	/** How hard it is, and the shelf it sits on. */
	level?: TrackLevel;
	area?: TrackArea;
	/** What a learner should know before starting, in a sentence. */
	prerequisites?: string;
}

/** A section's planned minutes: the file's own figure, else words at 200 a minute, at least 1. */
export function sectionMinutes(s: Pick<CourseSection, "minutes" | "words">): number {
	return s.minutes ?? Math.max(1, Math.round(s.words / 200));
}

/** What kind of material it is, in plain words. */
export const MATERIAL_KIND_WORDS: Record<MaterialKind, string> = {
	book: "book",
	course: "course",
	video: "video series",
	article: "article",
	docs: "official guide",
	paper: "paper",
	exercises: "exercises",
	other: "material",
};

export function libraryEntryOf(course: CourseDefinition): LibraryEntry {
	const minutes = course.sections.reduce((sum, s) => sum + sectionMinutes(s), 0);
	return {
		id: course.id,
		title: course.title,
		summary: course.summary ?? "",
		sections: course.sections.length,
		hours: Math.max(1, Math.round(minutes / 60)),
		unit: course.sections.length > 0 && course.sections.every((s) => s.kind === "problem") ? "problem" : "section",
		...(course.level ? { level: course.level } : {}),
		...(course.area ? { area: course.area } : {}),
		...(course.prerequisites ? { prerequisites: course.prerequisites } : {}),
	};
}

export interface LibraryMaterialView {
	id: string;
	title: string;
	author?: string;
	kind: MaterialKind;
	url: string;
	why: string;
	free: boolean;
}

export interface LibrarySectionView {
	id: string;
	title: string;
	isIntro: boolean;
	url?: string;
	minutes: number;
	where?: string;
	kind?: SectionKind;
	difficulty?: Difficulty;
}

export interface LibraryChapterView {
	/** The unit number; 0 is front matter. */
	chapter: number;
	title: string;
	sections: LibrarySectionView[];
}

/** What a learner can read about a curated track before adding it: no local file paths, no progress. */
export interface LibraryTrackView {
	entry: LibraryEntry;
	/** Home page of the main material. */
	url?: string;
	materials: LibraryMaterialView[];
	chapters: LibraryChapterView[];
}

export function libraryTrackViewOf(course: CourseDefinition): LibraryTrackView {
	const chapters: LibraryChapterView[] = [];
	for (const s of course.sections) {
		let c = chapters.find((x) => x.chapter === s.chapter);
		if (!c) {
			c = { chapter: s.chapter, title: s.chapterTitle, sections: [] };
			chapters.push(c);
		}
		c.sections.push({
			id: s.id,
			title: s.title,
			isIntro: s.isIntro,
			...(s.url ? { url: s.url } : {}),
			minutes: sectionMinutes(s),
			...(s.where ? { where: s.where } : {}),
			...(s.kind ? { kind: s.kind } : {}),
			...(s.difficulty ? { difficulty: s.difficulty } : {}),
		});
	}
	return {
		entry: libraryEntryOf(course),
		...(course.url ? { url: course.url } : {}),
		materials: course.materials.map((m) => ({
			id: m.id,
			title: m.title,
			...(m.author ? { author: m.author } : {}),
			kind: m.kind,
			url: m.url,
			why: m.why,
			free: m.free,
		})),
		chapters,
	};
}

/** True when a learner's track id was made from a curated track ("js" or "js-4k2x"). */
export function isCopyOf(trackId: string, libraryId: string): boolean {
	return trackId === libraryId || (trackId.startsWith(`${libraryId}-`) && /^[0-9a-z]{4}$/.test(trackId.slice(libraryId.length + 1)));
}

/** The id of the learner's own copy of a curated track (active or archived), or null when they have none. */
export function copyOfLibrary(tracks: readonly { id: string; origin: string }[], libraryId: string): string | null {
	return tracks.find((t) => t.origin === "library" && isCopyOf(t.id, libraryId))?.id ?? null;
}
