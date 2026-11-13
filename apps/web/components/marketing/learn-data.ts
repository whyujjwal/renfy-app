import { LIBRARY } from "@renfy/content";
import type { CourseDefinition, MaterialKind } from "@renfy/core/course";
import { libraryEntryOf } from "@renfy/core/course-library";
import { TRACK_AREAS, TRACK_AREA_LABEL, TRACK_LEVELS, TRACK_LEVEL_LABEL, type TrackArea, type TrackLevel } from "@renfy/core/course";
import { trackColor, type TrackColorName } from "@renfy/tokens";

/**
 * The public page of each curated track (/learn/<slug>). Everything a visitor reads comes from the same track
 * files the app teaches from, so a page cannot drift from the product, and a new track file gets its page with no
 * other edit: its address, subject, heading and owner are in the file's `listing`, its colours come from its id.
 */

/** The page tint that sits with each book colour. */
const TINT_OF_BOOK: Record<TrackColorName, string> = { cobalt: "sky", coral: "peach", mint: "mint", violet: "lilac", sun: "butter" };

/** The addresses of the seven beginner tracks that were retired. They go to /learn, unless a current track now uses the address. */
export const RETIRED_SLUGS: readonly string[] = ["python", "sql", "git", "machine-learning", "statistics", "calculus", "linear-algebra"];

export interface LearnChapter {
	n: number;
	title: string;
	sections: Array<{ id: string; title: string }>;
}

export interface LearnMaterial {
	title: string;
	author: string | null;
	/** "book", "video series" … in plain words. */
	kind: string;
	free: boolean;
	url: string;
	why: string;
}

export interface LearnPage {
	slug: string;
	id: string;
	subject: string;
	heading: string;
	tint: string;
	book: string;
	/** How hard it is, its shelf and what to know first (from the track file). */
	level: TrackLevel | null;
	levelLabel: string | null;
	area: TrackArea | null;
	areaLabel: string | null;
	prerequisites: string | null;
	/** The track's own title, as the app shows it. */
	title: string;
	summary: string;
	/** "section" or "problem". */
	unit: "section" | "problem";
	count: number;
	/** Rough hours of material to read or watch (solving time for problems). */
	hours: number;
	/** Weeks to finish at one a day, three days a week. */
	weeks: number;
	chapters: LearnChapter[];
	materials: LearnMaterial[];
	/** True when every material is free to read online. */
	free: boolean;
	/** The questions as they read when pricing is on. */
	questions: Array<{ q: string; a: string }>;
	/** The same questions as they read while Renfy is free. */
	freeQuestions: Array<{ q: string; a: string }>;
	/** For search results and link previews. */
	description: string;
}

const KIND_WORDS: Record<MaterialKind, string> = {
	book: "book",
	course: "course",
	video: "video series",
	article: "article",
	docs: "official guide",
	paper: "paper",
	exercises: "exercises",
	other: "material",
};

/** "A", "A and B", "A, B and C". */
export function listWords(items: readonly string[]): string {
	if (items.length <= 1) return items[0] ?? "";
	return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

function chaptersOf(track: CourseDefinition): LearnChapter[] {
	const out: LearnChapter[] = [];
	for (const s of track.sections) {
		let c = out.find((x) => x.n === s.chapter);
		if (!c) {
			c = { n: s.chapter, title: s.chapterTitle, sections: [] };
			out.push(c);
		}
		c.sections.push({ id: s.id, title: s.title });
	}
	return out;
}

function questionsOf(p: Omit<LearnPage, "questions" | "freeQuestions" | "description">, owner: string, pricing = true): Array<{ q: string; a: string }> {
	const renfyIs = pricing ? "Renfy itself starts with a 7-day free trial." : "Renfy itself is free to use.";
	const names = listWords(p.materials.map((m) => m.title));
	const many = p.materials.length > 1;
	const unit = p.unit;
	const what =
		unit === "problem"
			? `A practice plan built on ${names}. It lines up ${plural(p.count, "well-known problem")} by topic and gives you one at a time, with a coach who gives hints, not answers.`
			: `A study plan built on ${names}. It splits the material into ${plural(p.count, "section")} and gives you one a day, inside a three-set workout: a short review of earlier sections, the new section with a tutor who asks and waits, then practice on it.`;
	return [
		{ q: `What is Renfy's ${p.subject} track?`, a: what },
		{
			q: "How long does it take?",
			a: `There are ${plural(p.count, unit)}, about ${plural(p.hours, "hour")} of material. At one ${unit} a day, three days a week, that is about ${plural(p.weeks, "week")}. You set your own pace, and Renfy tells you when today's session is done.`,
		},
		{
			q: "Is the material free?",
			a: p.free
				? `Yes. ${names} ${many ? "are" : "is"} free to use online, and Renfy links every ${unit} to the original page. Renfy does not copy the material: the tutor works from the same page you read. ${renfyIs}`
				: `Some of it is. Each material on this page says whether it is free, and Renfy links every ${unit} to the original page. ${renfyIs}`,
		},
		{
			q: "Will I remember it afterwards?",
			a: "That is what the reviews are for. Everything you finish comes back as a short check after 1, 3, 7, 14, 30 and 60 days, just before it would fade. You answer first, then see how you did.",
		},
		{
			q: `Is Renfy connected to ${owner}?`,
			a: `No. Renfy is an independent study app. ${names} ${many ? "belong" : "belongs"} to ${many ? "their" : "its"} own authors, and this track only walks you through ${many ? "them" : "it"} in a sensible order.`,
		},
	];
}

function pageOf(track: CourseDefinition & { listing: NonNullable<CourseDefinition["listing"]> }): LearnPage {
	const meta = track.listing;
	const entry = libraryEntryOf(track);
	const materials: LearnMaterial[] = track.materials.map((m) => ({
		title: m.title,
		author: m.author ?? null,
		kind: KIND_WORDS[m.kind] ?? "material",
		free: m.free,
		url: m.url,
		why: m.why,
	}));
	const base: Omit<LearnPage, "questions" | "freeQuestions" | "description"> = {
		slug: meta.slug,
		id: track.id,
		subject: meta.subject,
		heading: meta.heading,
		tint: TINT_OF_BOOK[trackColor(track.id)],
		book: trackColor(track.id),
		level: track.level ?? null,
		levelLabel: track.level ? TRACK_LEVEL_LABEL[track.level] : null,
		area: track.area ?? null,
		areaLabel: track.area ? TRACK_AREA_LABEL[track.area] : null,
		prerequisites: track.prerequisites ?? null,
		title: track.title,
		summary: track.summary ?? "",
		unit: entry.unit,
		count: entry.sections,
		hours: entry.hours,
		weeks: Math.max(1, Math.ceil(entry.sections / 3)),
		chapters: chaptersOf(track),
		materials,
		free: materials.length > 0 && materials.every((m) => m.free),
	};
	// A track built on many sources (a reading list of papers) names its subject: the full list would run past a search snippet.
	const names = materials.length > 3 ? `${meta.subject}, from ${materials.length} sources` : listWords(materials.map((m) => m.title));
	return {
		...base,
		questions: questionsOf(base, meta.owner),
		freeQuestions: questionsOf(base, meta.owner, false),
		description: `A daily study plan for ${names}: ${plural(base.count, base.unit)}, about ${plural(base.hours, "hour")}, with a patient tutor and reviews that bring it back.${base.free ? " The material is free." : ""}`,
	};
}

/** Every public track page, by shelf (in the shelves' own order), easier tracks first inside a shelf. A track with no listing has no page. */
export const LEARN_PAGES: readonly LearnPage[] = LIBRARY.flatMap((t) => (t.listing ? [pageOf({ ...t, listing: t.listing })] : [])).sort(
	(a, b) =>
		(a.area ? TRACK_AREAS.indexOf(a.area) : TRACK_AREAS.length) - (b.area ? TRACK_AREAS.indexOf(b.area) : TRACK_AREAS.length) ||
		(a.level ? TRACK_LEVELS.indexOf(a.level) : TRACK_LEVELS.length) - (b.level ? TRACK_LEVELS.indexOf(b.level) : TRACK_LEVELS.length) ||
		a.subject.localeCompare(b.subject),
);

/** The pages grouped by shelf, in order, for the index. */
export function learnShelves(pages: readonly LearnPage[] = LEARN_PAGES): Array<{ area: TrackArea | null; label: string; pages: LearnPage[] }> {
	const out: Array<{ area: TrackArea | null; label: string; pages: LearnPage[] }> = [];
	for (const area of [...TRACK_AREAS, null]) {
		const group = pages.filter((p) => p.area === area);
		if (group.length > 0) out.push({ area, label: area ? TRACK_AREA_LABEL[area] : "More tracks", pages: group });
	}
	return out;
}

/** True when a visitor to /learn/<slug> should be sent to /learn: a retired track's address that no current track uses. */
export function isRetiredSlug(slug: string): boolean {
	return RETIRED_SLUGS.includes(slug) && !learnPage(slug);
}

export function learnPage(slug: string): LearnPage | undefined {
	return LEARN_PAGES.find((p) => p.slug === slug);
}

/** The public address of a library track, for linking from elsewhere on the site. */
export function learnPath(id: string): string | null {
	const page = LEARN_PAGES.find((p) => p.id === id);
	return page ? `/learn/${page.slug}` : null;
}

/** A track page's questions for the way Renfy is offered: free, or with a trial and plans. */
export function learnQuestions(page: LearnPage, pricing: boolean): Array<{ q: string; a: string }> {
	return pricing ? page.questions : page.freeQuestions;
}
