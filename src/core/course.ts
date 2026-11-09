/**
 * THE D2L COURSE (personal "learning" branch): the book "Dive into Deep
 * Learning" (d2l.ai) as a course inside the app — every section in reading
 * order, a done tick per section, the sessions that taught it, and the one
 * section that comes next. Pure: the section list, the saved progress and
 * the chat summaries come in, the view goes out (store: src/store/course.ts,
 * composition: src/server/course.ts).
 *
 * One Teach session per section. A session belongs to a section when the
 * course started it (its id is saved in the section's progress) or when its
 * title names the section ("D2L 2.1 · …", or an older hand-typed prompt such
 * as "Teach me from the book Dive into Deep Learning (d2l.ai), Chapter 1: …").
 */

import { localDay, reviewState, type ReviewState } from "./study.ts";

export const COURSE_TITLE = "Dive into Deep Learning";
export const COURSE_URL = "https://d2l.ai";

/** One row of the course's sections.json (the converted book). */
export interface CourseSection {
	/** "0.1" front matter, "2" a chapter's intro, "2.1" a section. */
	id: string;
	chapter: number;
	chapterTitle: string;
	title: string;
	isIntro: boolean;
	/** The code framework of the converted file ("PyTorch"; Chapter 21 is "MXNet"). */
	framework: string;
	/** Absolute path of the section's Markdown lesson material. */
	file: string;
	url: string;
	words: number;
}

export interface SectionProgress {
	done?: boolean;
	doneAt?: string;
	/** Sessions the course started for this section, oldest first. */
	chatIds?: string[];
	/** When each spaced review started (ISO), oldest first (LAMPLIGHT). */
	reviews?: string[];
	/** The practice sessions those reviews ran in. */
	reviewChatIds?: string[];
}

export interface CourseProgress {
	version: 1;
	sections: Record<string, SectionProgress>;
}

export const EMPTY_COURSE_PROGRESS: CourseProgress = { version: 1, sections: {} };

/** The slice of a chat summary the course needs. */
export interface CourseChatRef {
	id: string;
	title: string;
	updatedAt: string;
	kind?: string;
}

export interface CourseSectionView extends CourseSection {
	done: boolean;
	doneAt?: string;
	/** Teach sessions for this section, most recently active first. */
	sessions: CourseChatRef[];
	/** Reading time at 200 words a minute, at least 1. */
	minutes: number;
	/** Spaced-review state once ticked done (null while not done). */
	review: ReviewState | null;
}

export interface CourseChapterView {
	chapter: number;
	title: string;
	sections: CourseSectionView[];
	done: number;
	total: number;
}

export interface CourseView {
	title: string;
	url: string;
	/** False when the section list could not be read; `error` says why. */
	available: boolean;
	error?: string;
	total: number;
	done: number;
	/** The first section in reading order that is not ticked done. */
	next: CourseSectionView | null;
	chapters: CourseChapterView[];
	/** Done sections due for a spaced review, most overdue first. */
	dueReviews: CourseSectionView[];
	/** Minutes of reading left across unfinished sections. */
	minutesLeft: number;
}

/** PUT /api/course: tick or untick a section, or attach a session to it. */
export interface CourseUpdate {
	sectionId: string;
	done?: boolean;
	chatId?: string;
	/** A spaced review started in this practice session. */
	reviewChatId?: string;
}

/** "Section 2.1: Data Manipulation", "Chapter 2: Preliminaries", "Preface". */
export function sectionLabel(s: Pick<CourseSection, "id" | "chapter" | "title" | "isIntro">): string {
	if (s.chapter === 0) return s.title;
	if (s.isIntro) return `Chapter ${s.chapter}: ${s.title}`;
	return `Section ${s.id}: ${s.title}`;
}

/** The practice session title for a spaced review of a section. */
export function reviewTitle(s: Pick<CourseSection, "id" | "title">): string {
	return `Review of D2L ${s.id}: ${s.title}`;
}

/** The opening message of a spaced review: recall practice on the section. */
export function reviewPrompt(s: CourseSection): string {
	const part = s.chapter === 0 ? `the ${s.title} section` : sectionLabel(s);
	return `Give me a short review of ${part} from the book ${COURSE_TITLE} (d2l.ai). ` +
		`Material: ${s.file} - read it first. Ask me varied practice problems that make me recall and apply ` +
		"its key ideas without naming them first, one at a time, starting easy.";
}

/** The session title the course gives a lesson: "D2L 2.1: Data Manipulation". */
export function lessonTitle(s: Pick<CourseSection, "id" | "title">): string {
	return `D2L ${s.id}: ${s.title}`;
}

/** The opening message of a lesson: the book, the section, and its file. */
export function lessonPrompt(s: CourseSection): string {
	const part = s.chapter === 0 ? `the ${s.title} section` : sectionLabel(s);
	return `Teach me from the book ${COURSE_TITLE} (d2l.ai), ${part}. ` +
		`Lesson material: ${s.file} - read it first and follow its order, notation and its ${s.framework} code. ` +
		"Show the book's figures from that file when they help.";
}

// "D2L 2.1: …" (and the earlier "D2L 2.1 · …" form).
const COURSE_TITLE_ID = /^D2L (\d+(?:\.\d+)*)(?::| ·)/;
const PROMPT_TITLE_ID = /Dive into Deep Learning\b.*?\b(?:Section|Chapter) (\d+(?:\.\d+)*)\b/;

/** The section a session title names, or null. */
export function sectionIdFromTitle(title: string): string | null {
	return COURSE_TITLE_ID.exec(title)?.[1] ?? PROMPT_TITLE_ID.exec(title)?.[1] ?? null;
}

function isRecord(v: unknown): v is Record<string, unknown> {
	return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Validate sections.json. Throws with a plain message when it is not a section list. */
export function parseCourseSections(raw: unknown): CourseSection[] {
	if (!Array.isArray(raw)) throw new Error("the section list is not a list");
	const seen = new Set<string>();
	return raw.map((row, i) => {
		if (!isRecord(row)) throw new Error(`section ${i + 1} is not an object`);
		const { id, chapter, chapterTitle, title, isIntro, framework, file, url, words } = row;
		if (typeof id !== "string" || !/^\d+(?:\.\d+)*$/.test(id)) throw new Error(`section ${i + 1} has no valid id`);
		if (seen.has(id)) throw new Error(`section ${id} appears twice`);
		seen.add(id);
		if (typeof chapter !== "number" || typeof title !== "string" || typeof file !== "string") {
			throw new Error(`section ${id} is missing its chapter, title or file`);
		}
		return {
			id,
			chapter,
			chapterTitle: typeof chapterTitle === "string" ? chapterTitle : `Chapter ${chapter}`,
			title,
			isIntro: isIntro === true,
			framework: typeof framework === "string" && framework ? framework : "PyTorch",
			file,
			url: typeof url === "string" ? url : COURSE_URL,
			words: typeof words === "number" && words > 0 ? words : 0,
		};
	});
}

/** Read saved progress leniently: unknown shapes become empty progress. */
export function parseCourseProgress(raw: unknown): CourseProgress {
	if (!isRecord(raw) || !isRecord(raw.sections)) return { version: 1, sections: {} };
	const sections: Record<string, SectionProgress> = {};
	for (const [id, value] of Object.entries(raw.sections)) {
		if (!isRecord(value)) continue;
		const entry: SectionProgress = {};
		if (value.done === true) entry.done = true;
		if (typeof value.doneAt === "string") entry.doneAt = value.doneAt;
		for (const key of ["chatIds", "reviews", "reviewChatIds"] as const) {
			const list = value[key];
			if (!Array.isArray(list)) continue;
			const strings = list.filter((c): c is string => typeof c === "string");
			if (strings.length > 0) entry[key] = strings;
		}
		sections[id] = entry;
	}
	return { version: 1, sections };
}

/** Apply one update. Pure: returns new progress, never mutates the input. */
export function applyCourseUpdate(progress: CourseProgress, update: CourseUpdate, now: Date): CourseProgress {
	const current = progress.sections[update.sectionId] ?? {};
	const next: SectionProgress = { ...current };
	if (update.done === true) {
		next.done = true;
		next.doneAt = current.done ? current.doneAt ?? now.toISOString() : now.toISOString();
	} else if (update.done === false) {
		delete next.done;
		delete next.doneAt;
		// Unticking restarts the review schedule from the next tick.
		delete next.reviews;
		delete next.reviewChatIds;
	}
	if (update.chatId) {
		const ids = current.chatIds ?? [];
		if (!ids.includes(update.chatId)) next.chatIds = [...ids, update.chatId];
	}
	if (update.reviewChatId && next.done) {
		const ids = next.reviewChatIds ?? [];
		if (!ids.includes(update.reviewChatId)) {
			next.reviewChatIds = [...ids, update.reviewChatId];
			next.reviews = [...(next.reviews ?? []), now.toISOString()];
		}
	}
	return { version: 1, sections: { ...progress.sections, [update.sectionId]: next } };
}

/** Assemble the course page: chapters in book order, ticks, sessions, what's next. */
export function buildCourseView(
	sections: readonly CourseSection[],
	progress: CourseProgress,
	chats: readonly CourseChatRef[],
	today: string = localDay(new Date()),
): CourseView {
	const byId = new Map(chats.filter((c) => (c.kind ?? "teach") === "teach").map((c) => [c.id, c]));
	const sessionsFor = new Map<string, Map<string, CourseChatRef>>();
	const attach = (sectionId: string, chat: CourseChatRef) => {
		const list = sessionsFor.get(sectionId) ?? new Map<string, CourseChatRef>();
		list.set(chat.id, chat);
		sessionsFor.set(sectionId, list);
	};
	for (const [sectionId, entry] of Object.entries(progress.sections)) {
		for (const chatId of entry.chatIds ?? []) {
			const chat = byId.get(chatId);
			if (chat) attach(sectionId, chat); // a deleted session simply drops out
		}
	}
	for (const chat of byId.values()) {
		const sectionId = sectionIdFromTitle(chat.title);
		if (sectionId) attach(sectionId, chat);
	}

	const chapters: CourseChapterView[] = [];
	const dueReviews: CourseSectionView[] = [];
	let done = 0;
	let minutesLeft = 0;
	let next: CourseSectionView | null = null;
	for (const s of sections) {
		const entry = progress.sections[s.id] ?? {};
		const view: CourseSectionView = {
			...s,
			done: entry.done === true,
			...(entry.doneAt ? { doneAt: entry.doneAt } : {}),
			sessions: [...(sessionsFor.get(s.id)?.values() ?? [])].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
			minutes: Math.max(1, Math.round(s.words / 200)),
			review: entry.done ? reviewState(entry.doneAt, entry.reviews ?? [], today) : null,
		};
		if (view.done) done++;
		else {
			minutesLeft += view.minutes;
			if (!next) next = view;
		}
		if (view.review?.due) dueReviews.push(view);
		let chapter = chapters.at(-1);
		if (!chapter || chapter.chapter !== s.chapter) {
			chapter = { chapter: s.chapter, title: s.chapterTitle, sections: [], done: 0, total: 0 };
			chapters.push(chapter);
		}
		chapter.sections.push(view);
		chapter.total++;
		if (view.done) chapter.done++;
	}
	dueReviews.sort((a, b) => (a.review!.dueOn ?? "").localeCompare(b.review!.dueOn ?? ""));
	return { title: COURSE_TITLE, url: COURSE_URL, available: true, total: sections.length, done, next, chapters, dueReviews, minutesLeft };
}
