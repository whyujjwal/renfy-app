import { LIBRARY } from "@renfy/content";
import type { CourseDefinition, MaterialKind } from "@renfy/core/course";
import { libraryEntryOf } from "@renfy/core/course-library";

/**
 * The public page of each ready-made track (/learn/<slug>). Everything a visitor
 * reads comes from the same track files the app teaches from, so a page cannot
 * drift from the product. Only the address, the heading, the colours and who
 * owns the material are set by hand here.
 */
interface LearnMeta {
	/** The track's id in the content library. */
	id: string;
	/** The last part of the page's address. */
	slug: string;
	subject: string;
	heading: string;
	/** Who the material belongs to, as it reads after "connected to". */
	owner: string;
	tint: string;
	book: string;
}

const META: readonly LearnMeta[] = [
	{ id: "python", slug: "python", subject: "Python", heading: "Learn Python with the official tutorial", owner: "the Python Software Foundation", tint: "sky", book: "cobalt" },
	{ id: "js", slug: "javascript", subject: "JavaScript", heading: "Learn JavaScript with Eloquent JavaScript", owner: "Marijn Haverbeke, who wrote Eloquent JavaScript", tint: "butter", book: "sun" },
	{ id: "sql", slug: "sql", subject: "SQL", heading: "Learn SQL with SQLBolt", owner: "SQLBolt", tint: "rose", book: "coral" },
	{ id: "git", slug: "git", subject: "Git", heading: "Learn Git with Pro Git", owner: "the Git project or the authors of Pro Git", tint: "sage", book: "mint" },
	{ id: "algos", slug: "algorithms", subject: "Algorithms", heading: "Practise classic algorithm problems", owner: "LeetCode", tint: "lilac", book: "violet" },
	{ id: "linalg", slug: "linear-algebra", subject: "Linear algebra", heading: "Learn linear algebra with 3Blue1Brown", owner: "3Blue1Brown", tint: "mint", book: "mint" },
	{ id: "calculus", slug: "calculus", subject: "Calculus", heading: "Learn calculus with 3Blue1Brown", owner: "3Blue1Brown", tint: "peach", book: "coral" },
	{ id: "stats", slug: "statistics", subject: "Statistics", heading: "Learn probability and statistics with Seeing Theory", owner: "Seeing Theory or Brown University", tint: "sand", book: "sun" },
	{ id: "ml", slug: "machine-learning", subject: "Machine learning", heading: "Learn machine learning with Google's crash course", owner: "Google", tint: "sky", book: "violet" },
	{ id: "d2l", slug: "deep-learning", subject: "Deep learning", heading: "Study Dive into Deep Learning, a section a day", owner: "the authors of Dive into Deep Learning", tint: "rose", book: "cobalt" },
	{ id: "econ", slug: "economics", subject: "Economics", heading: "Learn economics with CORE's The Economy", owner: "CORE Econ", tint: "butter", book: "mint" },
];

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

function pageOf(meta: LearnMeta, track: CourseDefinition): LearnPage {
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
		id: meta.id,
		subject: meta.subject,
		heading: meta.heading,
		tint: meta.tint,
		book: meta.book,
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
	const names = listWords(materials.map((m) => m.title));
	return {
		...base,
		questions: questionsOf(base, meta.owner),
		freeQuestions: questionsOf(base, meta.owner, false),
		description: `A daily study plan for ${names}: ${plural(base.count, base.unit)}, about ${plural(base.hours, "hour")}, with a patient tutor and reviews that bring it back.${base.free ? " The material is free." : ""}`,
	};
}

/** Every public track page, in the order the site lists them. A track missing from the library is left out. */
export const LEARN_PAGES: readonly LearnPage[] = META.flatMap((meta) => {
	const track = LIBRARY.find((t) => t.id === meta.id);
	return track ? [pageOf(meta, track)] : [];
});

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
