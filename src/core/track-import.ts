/**
 * Importing a list as a track (Renfy practice tracks). Pure: it reads pasted
 * text (Markdown headings, bullets, checkboxes, links, plain lines) into
 * units of items, and builds a course from them. No AI is involved.
 */
import { uniqueCourseCode, type CourseDefinition, type CourseSection, type Difficulty } from "./course.ts";

export interface ImportItem {
	title: string;
	url?: string;
	difficulty?: Difficulty;
	done: boolean;
}

export interface ImportUnit {
	title: string;
	items: ImportItem[];
}

export interface ParsedTrackList {
	units: ImportUnit[];
	/** Lines that were not items (no letters) plus items past the limit. */
	skipped: number;
}

export const IMPORT_MAX_ITEMS = 1000;
export const IMPORT_TITLE_MAX = 200;
export const DEFAULT_UNIT_TITLE = "All items";

const HEADING = /^#{1,6}\s+(.*)$/;
const BULLET = /^(?:[-*+]|\d+[.)])\s+/;
const CHECKBOX = /^\[([ xX])\](?!\()\s*/;
const MD_LINK = /\[([^\]]*)\]\((https?:\/\/[^)\s]+)\)/;
const BARE_URL = /https?:\/\/[^\s<>)\]]+/g;
const BRACKETED_DIFFICULTY = /[[(]\s*(easy|medium|hard)\s*[\])]/i;
const BARE_DIFFICULTY = /(?<![\p{L}\p{N}])(easy|medium|hard)(?![\p{L}\p{N}])/iu;
const SLUG_NOISE = new Set(["description", "solutions", "solution", "editorial", "submissions", "problem", "index"]);

function validUrl(raw: string): string | undefined {
	const url = raw.replace(/[.,;:!?]+$/, "");
	try {
		const u = new URL(url);
		return u.protocol === "http:" || u.protocol === "https:" ? url : undefined;
	} catch {
		return undefined;
	}
}

function titleFromUrl(url: string): string {
	let u: URL;
	try {
		u = new URL(url);
	} catch {
		return "";
	}
	const parts = u.pathname.split("/").filter(Boolean).map((p) => {
		try {
			return decodeURIComponent(p);
		} catch {
			return p;
		}
	});
	let slug = "";
	for (let i = parts.length - 1; i >= 0; i--) {
		const cleaned = parts[i]!.replace(/\.(?:html?|php|aspx?|md)$/i, "");
		if (!SLUG_NOISE.has(cleaned.toLowerCase()) || i === 0) {
			slug = cleaned;
			break;
		}
	}
	if (!slug) return u.host.replace(/^www\./, "").replace(/^./, (c) => c.toUpperCase());
	return slug
		.split(/[-_+\s]+/)
		.filter(Boolean)
		.map((w) => w.charAt(0).toUpperCase() + w.slice(1))
		.join(" ");
}

function tidy(text: string): string {
	return text
		.replace(/\*\*|__|`/g, "")
		.replace(/[[(]\s*[\])]/g, " ")
		.replace(/\s+/g, " ")
		.replace(/^[\s\-–—:|,;]+|[\s\-–—:|,;]+$/g, "")
		.trim();
}

/** Remove the first difficulty word (bracketed or bare) and return it. */
function takeDifficulty(text: string): { text: string; difficulty?: Difficulty } {
	for (const pattern of [BRACKETED_DIFFICULTY, BARE_DIFFICULTY]) {
		const m = pattern.exec(text);
		if (m) return { text: text.slice(0, m.index) + " " + text.slice(m.index + m[0].length), difficulty: m[1]!.toLowerCase() as Difficulty };
	}
	return { text };
}

function readItem(line: string): ImportItem | null {
	let rest = line.replace(BULLET, "");
	let done = false;
	const box = CHECKBOX.exec(rest);
	if (box) {
		done = box[1] !== " ";
		rest = rest.slice(box[0].length);
	}
	let url: string | undefined;
	const link = MD_LINK.exec(rest);
	if (link) {
		url = validUrl(link[2]!);
		rest = rest.replace(MD_LINK, link[1] ?? "");
	}
	// Bare links: the first one is kept when there was no markdown link; all are removed from the text.
	rest = rest.replace(BARE_URL, (m) => {
		url ??= validUrl(m);
		return " ";
	});
	const { text, difficulty } = takeDifficulty(rest);
	let title = tidy(text);
	if (!title && url) title = tidy(titleFromUrl(url));
	if (!/\p{L}/u.test(title)) return null;
	return {
		title: title.slice(0, IMPORT_TITLE_MAX).trim(),
		...(url ? { url } : {}),
		...(difficulty ? { difficulty } : {}),
		done,
	};
}

function headingTitle(raw: string): string {
	const withoutHashes = raw.replace(/\s+#+\s*$/, "");
	return tidy(withoutHashes.replace(MD_LINK, (_m, label: string) => label));
}

/** The first heading in a pasted list, as a suggested track name ("" when there is none). */
export function trackNameFrom(text: string): string {
	for (const rawLine of text.split(/\r?\n/)) {
		const heading = HEADING.exec(rawLine.trim());
		if (!heading) continue;
		const title = headingTitle(heading[1]!);
		if (/\p{L}/u.test(title)) return title.slice(0, 120);
	}
	return "";
}

export function parseTrackList(text: string): ParsedTrackList {
	const units: ImportUnit[] = [];
	let current: ImportUnit | null = null;
	let count = 0;
	let skipped = 0;
	for (const rawLine of text.split(/\r?\n/)) {
		const line = rawLine.trim();
		if (!line) continue;
		const heading = HEADING.exec(line);
		if (heading) {
			const title = headingTitle(heading[1]!);
			if (/\p{L}/u.test(title)) {
				current = { title: title.slice(0, IMPORT_TITLE_MAX), items: [] };
				units.push(current);
			} else skipped++;
			continue;
		}
		const item = readItem(line);
		if (!item) {
			skipped++;
			continue;
		}
		if (count >= IMPORT_MAX_ITEMS) {
			skipped++;
			continue;
		}
		if (!current) {
			current = { title: DEFAULT_UNIT_TITLE, items: [] };
			units.push(current);
		}
		current.items.push(item);
		count++;
	}
	return { units: units.filter((u) => u.items.length > 0), skipped };
}

const PROBLEM_MINUTES: Record<Difficulty, number> = { easy: 15, medium: 25, hard: 40 };
const UNKNOWN_PROBLEM_MINUTES = 20;
const LESSON_MINUTES = 30;

/** A short code for session titles: the title's initials (up to 4), or its first 3 letters. */
export function trackCodeFor(title: string): string {
	const words = title.split(/\s+/).filter((w) => /^\p{L}/u.test(w));
	const initials = words.map((w) => w.charAt(0)).join("").replace(/[^A-Za-z]/g, "").toUpperCase().slice(0, 4);
	if (initials.length >= 2) return initials;
	const letters = title.replace(/[^A-Za-z]/g, "").toUpperCase().slice(0, 3);
	return letters || "TRK";
}

export interface ImportOptions {
	title: string;
	kind: "problem" | "lesson";
	id: string;
	existingCodes: readonly string[];
	now: Date;
}

/** The track a parsed list makes, and the ids of the items already ticked done. */
export function importToCourse(parsed: ParsedTrackList, opts: ImportOptions): { course: CourseDefinition; doneIds: string[] } {
	const sections: CourseSection[] = [];
	const doneIds: string[] = [];
	parsed.units.forEach((unit, u) => {
		unit.items.forEach((item, n) => {
			const id = `${u + 1}.${n + 1}`;
			const problem = opts.kind === "problem";
			sections.push({
				id,
				chapter: u + 1,
				chapterTitle: unit.title,
				title: item.title,
				isIntro: false,
				...(item.url ? { url: item.url } : {}),
				words: 0,
				minutes: problem ? (item.difficulty ? PROBLEM_MINUTES[item.difficulty] : UNKNOWN_PROBLEM_MINUTES) : LESSON_MINUTES,
				...(problem ? { kind: "problem" as const } : {}),
				...(problem && item.difficulty ? { difficulty: item.difficulty } : {}),
			});
			if (item.done) doneIds.push(id);
		});
	});
	const title = opts.title.trim();
	return {
		course: {
			id: opts.id,
			code: uniqueCourseCode(trackCodeFor(title), opts.existingCodes),
			title,
			materials: [],
			sections,
			origin: "imported",
			createdAt: opts.now.toISOString(),
		},
		doneIds,
	};
}
