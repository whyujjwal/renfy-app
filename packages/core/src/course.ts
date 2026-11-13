/**
 * COURSES (Renfy): any subject as a course — a plan of units and sections,
 * the materials it draws on, and the learner's progress (done ticks, the
 * sessions that taught each section, spaced reviews and practice). Pure: the
 * definition, the saved progress and the chat summaries come in, the view
 * goes out (store: src/store/courses.ts, composition: src/server/courses.ts).
 *
 * D2L, the book "Dive into Deep Learning" (d2l.ai), is one course: on the
 * owner's Mac its sections come from the converted book's sections.json
 * (d2lCourse). Designed and library courses are saved definitions
 * (parseCourseDefinition).
 *
 * One Teach session per section. A session belongs to a section when the
 * course started it (its id is saved in the section's progress) or when its
 * title names the section ("<code> 2.1: …"). D2L also matches the earlier
 * "D2L 2.1 · …" form and older hand-typed prompts such as "Teach me from the
 * book Dive into Deep Learning (d2l.ai), Chapter 1: …".
 */

import { localDay, reviewState, type ReviewResult, type ReviewState, type ReviewVerdict, type Sure } from "./study.ts";

export const COURSE_TITLE = "Dive into Deep Learning";
export const COURSE_URL = "https://d2l.ai";
export const D2L_COURSE_ID = "d2l";
export const D2L_CODE = "D2L";

export type MaterialKind = "book" | "course" | "video" | "article" | "docs" | "paper" | "exercises" | "other";
/** A section to study (the default) or a problem to solve (practice tracks). */
export type SectionKind = "lesson" | "problem";
export type Difficulty = "easy" | "medium" | "hard";
export const DIFFICULTIES: readonly Difficulty[] = ["easy", "medium", "hard"];
export const MATERIAL_KINDS: readonly MaterialKind[] = ["book", "course", "video", "article", "docs", "paper", "exercises", "other"];

/** A source a course draws on: a book, a lecture series, a docs site … */
export interface CourseMaterial {
	id: string;
	title: string;
	author?: string;
	url: string;
	kind: MaterialKind;
	free: boolean;
	/** Why the designer picked it, in a sentence. */
	why: string;
}

/** One section of a course. D2L rows come from the book's sections.json. */
export interface CourseSection {
	/** "0.1" front matter, "2" a chapter's intro, "2.1" a section. */
	id: string;
	/** The unit (chapter) number; 0 is front matter. */
	chapter: number;
	chapterTitle: string;
	title: string;
	isIntro: boolean;
	/** The code framework of a book's examples ("PyTorch"; D2L Chapter 21 is "MXNet"). */
	framework?: string;
	/** Absolute path of local lesson material (the D2L book on the owner's Mac). */
	file?: string;
	/** Web page of the lesson material. */
	url?: string;
	/** Words of reading when known (0 otherwise). */
	words: number;
	/** Planned minutes, set by the course designer. */
	minutes?: number;
	/** What the learner should be able to do afterwards. */
	objectives?: string[];
	/** Where in the material: "Chapter 2, sections 2.1 to 2.4", "Lecture 4, 0:00 to 45:00". */
	where?: string;
	/** The material this section uses (CourseMaterial.id). */
	materialId?: string;
	/** Ideas for practice problems. */
	practice?: string;
	/** "problem" for a problem to solve; absent means a lesson. */
	kind?: SectionKind;
	difficulty?: Difficulty;
}

export type CourseOrigin = "book" | "designed" | "library" | "imported";

/** How hard a curated track is. */
export const TRACK_LEVELS = ["foundations", "intermediate", "advanced"] as const;
export type TrackLevel = (typeof TRACK_LEVELS)[number];
export const TRACK_LEVEL_LABEL: Record<TrackLevel, string> = { foundations: "Foundations", intermediate: "Intermediate", advanced: "Advanced" };

/** The shelf a curated track sits on. */
export const TRACK_AREAS = ["systems", "maths", "ml", "theory", "programming", "economics"] as const;
export type TrackArea = (typeof TRACK_AREAS)[number];
export const TRACK_AREA_LABEL: Record<TrackArea, string> = {
	systems: "Computer systems",
	maths: "Maths",
	ml: "Machine learning",
	theory: "CS theory and languages",
	programming: "Programming",
	economics: "Economics",
};

/** A curated track's public page (/learn/<slug>). */
export interface TrackListing {
	/** The last part of the page's address: lower-case letters, digits and hyphens. */
	slug: string;
	/** The subject in a word or two: "Operating systems". */
	subject: string;
	/** The page's heading: "Study operating systems with OSTEP". */
	heading: string;
	/** Who the material belongs to, as it reads after "connected to". */
	owner: string;
}

/** A whole course: the plan, its materials and who it was made for. */
export interface CourseDefinition {
	/** "d2l" or a generated id; also the file name of a saved course. */
	id: string;
	/** Short label that starts session titles: "D2L", "LA". */
	code: string;
	title: string;
	/** Home page of the main material. */
	url?: string;
	summary?: string;
	/** What the learner wants to be able to do. */
	goal?: string;
	/** What the learner already knows. */
	background?: string;
	hoursPerWeek?: number;
	materials: CourseMaterial[];
	sections: CourseSection[];
	origin: CourseOrigin;
	createdAt?: string;
	archived?: boolean;
	/** Curated tracks only: how hard it is, its shelf, what to know first, and its public page. */
	level?: TrackLevel;
	area?: TrackArea;
	prerequisites?: string;
	listing?: TrackListing;
}

export interface SectionProgress {
	done?: boolean;
	doneAt?: string;
	/** Sessions the course started for this section, oldest first. */
	chatIds?: string[];
	/** When each spaced review started (ISO), oldest first. */
	reviews?: string[];
	/** The practice sessions those reviews ran in. */
	reviewChatIds?: string[];
	/** The result of each review, same order as `reviews`; null for one from before results existed. */
	reviewResults?: ReviewResult[];
	/** Practice workouts (the cool-down) started for this section. */
	practiceChatIds?: string[];
	/** When each of those workouts started (ISO). */
	practices?: string[];
	/** The learner's one-line takeaway, written when they finished it. */
	takeaway?: string;
	takeawayAt?: string;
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
	/** Practice workouts for this section, most recently active first. */
	practiceSessions: CourseChatRef[];
	/** Planned minutes, or reading time at 200 words a minute; at least 1. */
	minutes: number;
	/** Spaced-review state once ticked done (null while not done). */
	review: ReviewState | null;
	/** The result of each spaced review, oldest first (same order as `reviewDates`). */
	reviewResults: ReviewResult[];
	/** The local day each spaced review started, oldest first. */
	reviewDates: string[];
	/** Worked on here: it has a lesson session or a practice session. */
	worked: boolean;
	/** Ticked done with no date (imported), so never studied here. */
	imported: boolean;
	/** The local day the latest spaced review started, if any. */
	lastReviewOn?: string;
	/** The learner's one-line takeaway, and when they wrote it. */
	takeaway?: string;
	takeawayAt?: string;
}

export interface CourseChapterView {
	chapter: number;
	title: string;
	sections: CourseSectionView[];
	done: number;
	total: number;
}

export interface CourseView {
	id: string;
	code: string;
	title: string;
	/** Home page of the main material ("" when there is none). */
	url: string;
	origin: CourseOrigin;
	summary?: string;
	/** What the learner wants to be able to do (designed courses). */
	goal?: string;
	/** What the learner already knows (designed courses), for the lesson prompts. */
	background?: string;
	/** What to know before starting (curated tracks). */
	prerequisites?: string;
	materials: CourseMaterial[];
	archived?: boolean;
	/** False when the section list could not be read; `error` says why. */
	available: boolean;
	error?: string;
	total: number;
	done: number;
	/** The first section in order that is not ticked done. */
	next: CourseSectionView | null;
	chapters: CourseChapterView[];
	/** Done sections due for a spaced review, most overdue first. */
	dueReviews: CourseSectionView[];
	/** Minutes left across unfinished sections. */
	minutesLeft: number;
}

/** PUT /api/courses/<id>: tick or untick a section, or attach a session to it. */
export interface CourseUpdate {
	sectionId: string;
	done?: boolean;
	chatId?: string;
	/** A spaced review started in this practice session. */
	reviewChatId?: string;
	/** How sure the learner was before the review began (only with `reviewChatId`). */
	reviewSure?: Sure;
	/** A practice workout started in this session. */
	practiceChatId?: string;
	/** The learner's one-line takeaway ("" clears it). */
	takeaway?: string;
}

/** The longest takeaway kept. */
export const TAKEAWAY_MAX = 500;

/** What the prompt builders need to know about a course. */
export type CoursePromptRef = Pick<CourseDefinition, "title" | "origin" | "materials"> &
	Partial<Pick<CourseDefinition, "url" | "background">>;

/** The D2L book on this Mac as a course (sections from sections.json). */
export function d2lCourse(sections: CourseSection[]): CourseDefinition {
	return { id: D2L_COURSE_ID, code: D2L_CODE, title: COURSE_TITLE, url: COURSE_URL, materials: [], sections, origin: "book" };
}

const D2L_PROMPT_COURSE: CoursePromptRef = { title: COURSE_TITLE, url: COURSE_URL, origin: "book", materials: [] };

/** "Section 2.1: Data Manipulation", "Chapter 2: Preliminaries", "Preface". */
export function sectionLabel(s: Pick<CourseSection, "id" | "chapter" | "title" | "isIntro"> & { kind?: SectionKind }): string {
	if (s.chapter === 0) return s.title;
	if (s.isIntro) return `Chapter ${s.chapter}: ${s.title}`;
	return `${s.kind === "problem" ? "Problem" : "Section"} ${s.id}: ${s.title}`;
}

/** The session title the course gives a lesson: "LA 1.1: Vectors". */
export function courseSessionTitle(c: Pick<CourseDefinition, "code">, s: Pick<CourseSection, "id" | "title">): string {
	return `${c.code} ${s.id}: ${s.title}`;
}

/** The practice session title for a spaced review of a section. */
export function courseReviewTitle(c: Pick<CourseDefinition, "code">, s: Pick<CourseSection, "id" | "title">): string {
	return `Review of ${courseSessionTitle(c, s)}`;
}

/** The practice session title for a section's workout (the cool-down). */
export function coursePracticeTitle(c: Pick<CourseDefinition, "code">, s: Pick<CourseSection, "id" | "title">): string {
	return `Practice: ${courseSessionTitle(c, s)}`;
}

/** The session title the D2L course gives a lesson: "D2L 2.1: Data Manipulation". */
export function lessonTitle(s: Pick<CourseSection, "id" | "title">): string {
	return courseSessionTitle({ code: D2L_CODE }, s);
}

/** The practice session title for a spaced review of a D2L section. */
export function reviewTitle(s: Pick<CourseSection, "id" | "title">): string {
	return courseReviewTitle({ code: D2L_CODE }, s);
}

function hostOf(url: string | undefined): string {
	if (!url) return "";
	try {
		return new URL(url).host.replace(/^www\./, "");
	} catch {
		return "";
	}
}

function partOf(s: CourseSection): string {
	return s.chapter === 0 ? `the ${s.title} section` : sectionLabel(s);
}

function materialFor(c: CoursePromptRef, s: CourseSection): CourseMaterial | undefined {
	return c.materials.find((m) => m.id === s.materialId) ?? (c.materials.length === 1 ? c.materials[0] : undefined);
}

/**
 * Book wording ("the book X (host)") is for the D2L book and for ready-made
 * tracks whose material for this section is a book. Every other track,
 * ready-made or designed, is "my learning track".
 */
function isBookFor(c: CoursePromptRef, s: CourseSection): boolean {
	if (c.origin === "book") return true;
	return c.origin === "library" && materialFor(c, s)?.kind === "book";
}

/** "the book Dive into Deep Learning (d2l.ai)" or `my learning track "…"`. */
function courseRef(c: CoursePromptRef, s: CourseSection): string {
	if (!isBookFor(c, s)) return `my learning track "${c.title}"`;
	// A ready-made book track names the book (its material), not the track.
	const m = c.origin === "library" ? materialFor(c, s) : undefined;
	const host = hostOf(m?.url ?? c.url);
	return `the book ${m?.title ?? c.title}${host ? ` (${host})` : ""}`;
}

function minutesOf(s: CourseSection): number {
	return s.minutes ?? Math.max(1, Math.round(s.words / 200));
}

/** How a long section is studied: `sittings` days of about `sittingMinutes` each. */
export interface LessonSittings {
	sittingMinutes: number;
	sittings: number;
}

/** For a section that takes several days: how long it is, how long a sitting is, and to stop and pick up again. */
function sittingsNote(s: CourseSection, sit: LessonSittings | undefined): string {
	if (!sit || sit.sittings <= 1) return "";
	return (
		` This is a long section: about ${minutesOf(s)} minutes of material, and I study about ${sit.sittingMinutes} minutes at a time.` +
		" Plan the whole section, then teach it over several sittings: after about that long, stop at a natural point," +
		" tell me where we stopped and what comes next, and carry on from there when I come back."
	);
}

/** The opening message of a lesson: what to teach and where the material is. */
export function courseLessonPrompt(c: CoursePromptRef, s: CourseSection, sit?: LessonSittings): string {
	return sectionLessonPrompt(c, s) + (s.kind === "problem" ? "" : sittingsNote(s, sit));
}

function sectionLessonPrompt(c: CoursePromptRef, s: CourseSection): string {
	const part = partOf(s);
	if (s.kind === "problem") return problemCoachPrompt(c, s);
	if (isBookFor(c, s)) {
		const code = s.framework ? ` and its ${s.framework} code` : c.origin === "library" ? "" : " and its example code";
		const follow = c.origin === "library" && !s.framework ? "its order and notation" : `its order, notation${code}`;
		const material = s.file
			? `Lesson material: ${s.file} - read it first and follow ${follow}. Show the book's figures from that file when they help.`
			: `Lesson material: ${s.url ?? c.url ?? ""} - read it first with web_fetch and follow ${follow}. Show the book's figures when they help.`;
		return `Teach me from ${courseRef(c, s)}, ${part}. ${material}`;
	}
	const m = materialFor(c, s);
	const link = s.url ?? m?.url;
	const parts = [`Teach me ${part}, from ${courseRef(c, s)} (unit: ${s.chapterTitle}).`];
	if (s.objectives?.length) parts.push(`By the end I should be able to: ${s.objectives.join("; ")}.`);
	if (link) {
		const name = m ? `${m.title}${m.author ? ` by ${m.author}` : ""}` : "the lesson page";
		const where = `${name}${s.where ? `, ${s.where}` : ""} (${link})`;
		parts.push(
			m?.kind === "video"
				? `Material: ${where}. It is a video, which you cannot watch: read the page with web_fetch for any written version, ` +
						"teach the ideas it covers in the same order in your own words, and tell me when to watch the video myself."
				: `Material: ${where} - read it first with web_fetch, follow it, ` +
						"and explain it in your own words with short quotes where they help.",
		);
	}
	if (c.background) parts.push(`About me: ${c.background}.`);
	// A ready-made track's minutes are the material's own reading or watching time, not a lesson length.
	if (c.origin !== "library") parts.push(`Plan the lesson for about ${minutesOf(s)} minutes.`);
	return parts.join(" ");
}

/** "Problem 1.3: Two Sum (medium)" with its link, for the problem prompts. */
function problemRef(c: CoursePromptRef, s: CourseSection): { part: string; link: string } {
	const part = `${partOf(s)}${s.difficulty ? ` (${s.difficulty})` : ""}`;
	return { part, link: s.url ?? materialFor(c, s)?.url ?? "" };
}

/** Solving a problem with the tutor as a coach, not a teacher. */
function problemCoachPrompt(c: CoursePromptRef, s: CourseSection): string {
	const { part, link } = problemRef(c, s);
	return `Coach me through ${part} from ${courseRef(c, s)}.` +
		(link ? ` The problem: ${link} - read it with web_fetch first.` : "") +
		" Ask what I've tried, give me one hint at a time, and check my reasoning as I go." +
		" Don't show me a full solution unless I ask for it." +
		" When I've solved it, ask me to explain the key idea in one sentence.";
}

/** A takeaway the learner wrote, brought back into a review. */
function takeawayLine(s: CourseSection & { takeaway?: string }): string {
	return s.takeaway ? ` When I finished this I wrote: "${s.takeaway}". Check whether that still holds.` : "";
}

/** The opening message of a spaced review: recall practice on the section. */
export function courseReviewPrompt(c: CoursePromptRef, s: CourseSection & { takeaway?: string }): string {
	if (s.kind === "problem") {
		const { part, link } = problemRef(c, s);
		return `Give me ${part} again, from ${courseRef(c, s)}, to solve from scratch.` +
			(link ? ` The problem: ${link} - read it with web_fetch first.` : "") +
			" Don't remind me of my old solution; hint only if I'm stuck." + takeawayLine(s);
	}
	const material = s.file
		? `Material: ${s.file} - read it first.`
		: `Material: ${s.url ?? materialFor(c, s)?.url ?? c.url ?? ""} - read it first with web_fetch.`;
	return `Give me a short review of ${partOf(s)} from ${courseRef(c, s)}. ${material} ` +
		"Ask me varied practice problems that make me recall and apply its key ideas without naming them first, one at a time, starting easy." +
		takeawayLine(s);
}

/** The opening message of a section's workout (the cool-down). */
export function coursePracticePrompt(c: CoursePromptRef, s: CourseSection): string {
	if (s.kind === "problem") {
		const { part, link } = problemRef(c, s);
		return `Give me two or three variations of ${part} from ${courseRef(c, s)}, each a little harder, one at a time.` +
			(link ? ` The original: ${link} - read it with web_fetch if you need it.` : "") +
			" Wait for my answer before giving hints, and don't give the full solution until I've tried.";
	}
	const link = s.file ?? s.url ?? materialFor(c, s)?.url ?? c.url;
	const read = s.file ? "read it first if you need it" : "read it with web_fetch if you need it";
	return `Give me a short workout on ${partOf(s)} from ${courseRef(c, s)}: three problems that make me think, not just recall, ` +
		"one at a time, starting easy." +
		(link ? ` Material: ${link} - ${read}.` : "") +
		(s.practice ? ` Ideas for the problems: ${s.practice}.` : "") +
		" Wait for my answer before giving hints, and don't give the full solution until I've tried.";
}

/** The opening message of a D2L lesson: the book, the section, and its file. */
export function lessonPrompt(s: CourseSection): string {
	return courseLessonPrompt(D2L_PROMPT_COURSE, s);
}

/** The opening message of a spaced review of a D2L section. */
export function reviewPrompt(s: CourseSection): string {
	return courseReviewPrompt(D2L_PROMPT_COURSE, s);
}

// Older hand-typed D2L prompts used as session titles.
const PROMPT_TITLE_ID = /Dive into Deep Learning\b.*?\b(?:Section|Chapter) (\d+(?:\.\d+)*)\b/;

function escapeRegExp(text: string): string {
	return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** The section a lesson title names for the course with this code, or null. */
export function sectionIdFromTitle(title: string, code: string = D2L_CODE): string | null {
	// "<code> 2.1: …" (and the earlier "D2L 2.1 · …" form).
	const own = new RegExp(`^${escapeRegExp(code)} (\\d+(?:\\.\\d+)*)(?::| ·)`).exec(title)?.[1];
	if (own) return own;
	return code === D2L_CODE ? PROMPT_TITLE_ID.exec(title)?.[1] ?? null : null;
}

/** The section a workout title ("Practice: <code> 2.1: …") names, or null. */
export function practiceSectionIdFromTitle(title: string, code: string): string | null {
	const prefix = "Practice: ";
	return title.startsWith(prefix) ? sectionIdFromTitle(title.slice(prefix.length), code) : null;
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

const COURSE_ID = /^[a-z0-9_-]{1,40}$/;
const COURSE_CODE = /^[A-Za-z][A-Za-z0-9]{0,11}$/;

/** True for a string that can name a saved course's file. */
export function isCourseId(id: unknown): id is string {
	return typeof id === "string" && COURSE_ID.test(id);
}

function webLink(value: unknown, what: string): string {
	if (typeof value !== "string") throw new Error(`${what} has no web link`);
	let url: URL;
	try {
		url = new URL(value);
	} catch {
		throw new Error(`${what} is not a web link`);
	}
	if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error(`${what} is not a web link`);
	return value;
}

function text(value: unknown, max: number): string | undefined {
	return typeof value === "string" && value.trim() ? value.trim().slice(0, max) : undefined;
}

function parseMaterial(raw: unknown, i: number): CourseMaterial {
	if (!isRecord(raw)) throw new Error(`material ${i + 1} is not an object`);
	const id = text(raw.id, 40);
	const title = text(raw.title, 200);
	if (!id || !title) throw new Error(`material ${i + 1} is missing its id or title`);
	const author = text(raw.author, 200);
	return {
		id,
		title,
		...(author ? { author } : {}),
		url: webLink(raw.url, `material ${id}'s link`),
		kind: MATERIAL_KINDS.includes(raw.kind as MaterialKind) ? (raw.kind as MaterialKind) : "other",
		free: raw.free === true,
		why: text(raw.why, 400) ?? "",
	};
}

function parseSection(raw: unknown, i: number, materials: ReadonlySet<string>, seen: Set<string>): CourseSection {
	if (!isRecord(raw)) throw new Error(`section ${i + 1} is not an object`);
	const { id, chapter, title } = raw;
	if (typeof id !== "string" || !/^\d+(?:\.\d+)*$/.test(id)) throw new Error(`section ${i + 1} has no valid id`);
	if (seen.has(id)) throw new Error(`section ${id} appears twice`);
	seen.add(id);
	if (typeof chapter !== "number" || !Number.isInteger(chapter) || chapter < 0) throw new Error(`section ${id} has no unit number`);
	if (typeof title !== "string" || !title.trim()) throw new Error(`section ${id} has no title`);
	const materialId = text(raw.materialId, 40);
	if (materialId && !materials.has(materialId)) throw new Error(`section ${id} uses material ${materialId}, which is not in the course`);
	const objectives = Array.isArray(raw.objectives)
		? raw.objectives.filter((o): o is string => typeof o === "string" && o.trim() !== "").map((o) => o.trim().slice(0, 300)).slice(0, 8)
		: [];
	const minutes = typeof raw.minutes === "number" && Number.isFinite(raw.minutes) ? Math.min(600, Math.max(1, Math.round(raw.minutes))) : undefined;
	const where = text(raw.where, 400);
	const practice = text(raw.practice, 600);
	const framework = text(raw.framework, 40);
	const file = text(raw.file, 1000);
	const difficulty = DIFFICULTIES.includes(raw.difficulty as Difficulty) ? (raw.difficulty as Difficulty) : undefined;
	return {
		id,
		chapter,
		chapterTitle: text(raw.chapterTitle, 200) ?? `Unit ${chapter}`,
		title: title.trim().slice(0, 200),
		isIntro: raw.isIntro === true,
		...(framework ? { framework } : {}),
		...(file ? { file } : {}),
		...(raw.url !== undefined ? { url: webLink(raw.url, `section ${id}'s link`) } : {}),
		words: typeof raw.words === "number" && raw.words > 0 ? Math.round(raw.words) : 0,
		...(minutes !== undefined ? { minutes } : {}),
		...(objectives.length ? { objectives } : {}),
		...(where ? { where } : {}),
		...(materialId ? { materialId } : {}),
		...(practice ? { practice } : {}),
		...(raw.kind === "problem" ? { kind: "problem" as const } : {}),
		...(difficulty ? { difficulty } : {}),
	};
}

const LISTING_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function parseListing(raw: unknown, id: string): TrackListing {
	if (!isRecord(raw)) throw new Error(`course ${id}'s listing is not an object`);
	const slug = typeof raw.slug === "string" ? raw.slug : "";
	if (!LISTING_SLUG.test(slug) || slug.length > 60) throw new Error(`course ${id}'s listing has no valid slug`);
	const subject = text(raw.subject, 60);
	if (!subject) throw new Error(`course ${id}'s listing has no subject`);
	const heading = text(raw.heading, 120);
	if (!heading) throw new Error(`course ${id}'s listing has no heading`);
	const owner = text(raw.owner, 160);
	if (!owner) throw new Error(`course ${id}'s listing has no owner`);
	return { slug, subject, heading, owner };
}

/** Validate a saved course. Throws with a plain message when it is not one. */
export function parseCourseDefinition(raw: unknown): CourseDefinition {
	if (!isRecord(raw)) throw new Error("the course is not an object");
	if (!isCourseId(raw.id)) throw new Error("the course id is not valid");
	const id = raw.id;
	if (typeof raw.code !== "string" || !COURSE_CODE.test(raw.code)) throw new Error(`course ${id} has no valid code`);
	const title = text(raw.title, 200);
	if (!title) throw new Error(`course ${id} has no title`);
	const materials = (Array.isArray(raw.materials) ? raw.materials : []).map((m, i) => parseMaterial(m, i));
	const materialIds = new Set<string>();
	for (const m of materials) {
		if (materialIds.has(m.id)) throw new Error(`material ${m.id} appears twice`);
		materialIds.add(m.id);
	}
	if (!Array.isArray(raw.sections) || raw.sections.length === 0) throw new Error(`course ${id} has no sections`);
	const seen = new Set<string>();
	const sections = raw.sections.map((row, i) => parseSection(row, i, materialIds, seen));
	const origin: CourseOrigin = raw.origin === "book" || raw.origin === "library" || raw.origin === "imported" ? raw.origin : "designed";
	const summary = text(raw.summary, 1000);
	const goal = text(raw.goal, 1000);
	const background = text(raw.background, 1000);
	const createdAt = text(raw.createdAt, 40);
	const hours = typeof raw.hoursPerWeek === "number" && raw.hoursPerWeek > 0 && raw.hoursPerWeek <= 80 ? raw.hoursPerWeek : undefined;
	if (raw.level !== undefined && !(TRACK_LEVELS as readonly unknown[]).includes(raw.level)) throw new Error(`course ${id} has a level that is not one of ${TRACK_LEVELS.join(", ")}`);
	if (raw.area !== undefined && !(TRACK_AREAS as readonly unknown[]).includes(raw.area)) throw new Error(`course ${id} has an area that is not one of ${TRACK_AREAS.join(", ")}`);
	const prerequisites = text(raw.prerequisites, 400);
	const listing = raw.listing !== undefined ? parseListing(raw.listing, id) : undefined;
	return {
		id,
		code: raw.code,
		title,
		...(raw.url !== undefined ? { url: webLink(raw.url, `course ${id}'s link`) } : {}),
		...(summary ? { summary } : {}),
		...(goal ? { goal } : {}),
		...(background ? { background } : {}),
		...(hours !== undefined ? { hoursPerWeek: hours } : {}),
		materials,
		sections,
		origin,
		...(createdAt ? { createdAt } : {}),
		...(raw.archived === true ? { archived: true } : {}),
		...(raw.level !== undefined ? { level: raw.level as TrackLevel } : {}),
		...(raw.area !== undefined ? { area: raw.area as TrackArea } : {}),
		...(prerequisites ? { prerequisites } : {}),
		...(listing ? { listing } : {}),
	};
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
		if (typeof value.takeaway === "string" && value.takeaway.trim()) entry.takeaway = value.takeaway.trim().slice(0, TAKEAWAY_MAX);
		if (entry.takeaway && typeof value.takeawayAt === "string") entry.takeawayAt = value.takeawayAt;
		for (const key of ["chatIds", "reviews", "reviewChatIds", "practiceChatIds", "practices"] as const) {
			const list = value[key];
			if (!Array.isArray(list)) continue;
			const strings = list.filter((c): c is string => typeof c === "string");
			if (strings.length > 0) entry[key] = strings;
		}
		if (Array.isArray(value.reviewResults) && value.reviewResults.length > 0) {
			entry.reviewResults = value.reviewResults.map(parseReviewResult);
		}
		sections[id] = entry;
	}
	return { version: 1, sections };
}

const VERDICTS: readonly ReviewVerdict[] = ["got", "shaky", "lost"];
const REVIEW_NOTE_MAX = 200;

/** One saved review result, read leniently: anything unreadable becomes null. */
function parseReviewResult(raw: unknown): ReviewResult {
	if (!isRecord(raw)) return null;
	const result: NonNullable<ReviewResult> = {};
	if (raw.sure === 1 || raw.sure === 2 || raw.sure === 3) result.sure = raw.sure;
	if (typeof raw.verdict === "string" && (VERDICTS as readonly string[]).includes(raw.verdict)) result.verdict = raw.verdict as ReviewVerdict;
	if (typeof raw.note === "string" && raw.note.trim()) result.note = raw.note.trim().slice(0, REVIEW_NOTE_MAX);
	if (raw.early === true) result.early = true;
	return result;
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
		delete next.reviewResults;
	}
	if (update.chatId) {
		const ids = current.chatIds ?? [];
		if (!ids.includes(update.chatId)) next.chatIds = [...ids, update.chatId];
	}
	if (update.reviewChatId && next.done) {
		const ids = next.reviewChatIds ?? [];
		if (!ids.includes(update.reviewChatId)) {
			const reviews = next.reviews ?? [];
			// Reviews from before results existed are padded with null.
			const results: ReviewResult[] = reviews.map((_, i) => current.reviewResults?.[i] ?? null);
			// A section with no date (imported) is never early.
			const dueOn = next.doneAt ? reviewState(next.doneAt, reviews, results, localDay(now))?.dueOn : null;
			const result: NonNullable<ReviewResult> = {
				...(update.reviewSure ? { sure: update.reviewSure } : {}),
				...(dueOn && localDay(now) < dueOn ? { early: true as const } : {}),
			};
			next.reviewChatIds = [...ids, update.reviewChatId];
			next.reviews = [...reviews, now.toISOString()];
			next.reviewResults = [...results, result];
		}
	}
	if (update.takeaway !== undefined) {
		const takeaway = update.takeaway.trim().slice(0, TAKEAWAY_MAX);
		if (takeaway) {
			next.takeaway = takeaway;
			next.takeawayAt = now.toISOString();
		} else {
			delete next.takeaway;
			delete next.takeawayAt;
		}
	}
	if (update.practiceChatId) {
		const ids = current.practiceChatIds ?? [];
		if (!ids.includes(update.practiceChatId)) {
			next.practiceChatIds = [...ids, update.practiceChatId];
			next.practices = [...(current.practices ?? []), now.toISOString()];
		}
	}
	return { version: 1, sections: { ...progress.sections, [update.sectionId]: next } };
}

/**
 * Record how a review went, on the review that ran in `chatId`. Only a review
 * with no verdict yet can be judged, so a second call changes nothing. A null
 * verdict leaves the result as it is.
 */
export function applyReviewVerdict(
	progress: CourseProgress,
	sectionId: string,
	chatId: string,
	verdict: ReviewVerdict | null,
	note: string | undefined,
): CourseProgress {
	const entry = progress.sections[sectionId];
	const index = entry?.reviewChatIds?.indexOf(chatId) ?? -1;
	if (!entry || index < 0 || verdict === null) return progress;
	const existing = entry.reviewResults?.[index] ?? null;
	if (existing?.verdict) return progress;
	const results: ReviewResult[] = (entry.reviews ?? []).map((_, i) => entry.reviewResults?.[i] ?? null);
	const trimmed = note?.trim().slice(0, REVIEW_NOTE_MAX);
	results[index] = { ...existing, verdict, ...(trimmed ? { note: trimmed } : {}) };
	return { version: 1, sections: { ...progress.sections, [sectionId]: { ...entry, reviewResults: results } } };
}

/** The view of a course whose sections could not be read. */
export function unavailableCourseView(c: Pick<CourseDefinition, "id" | "code" | "title" | "url" | "origin">, error: string): CourseView {
	return {
		id: c.id, code: c.code, title: c.title, url: c.url ?? "", origin: c.origin, materials: [],
		available: false, error, total: 0, done: 0, next: null, chapters: [], dueReviews: [], minutesLeft: 0,
	};
}

/** Assemble a course page: units in order, ticks, sessions, what's next. */
export function buildCourseView(
	course: CourseDefinition,
	progress: CourseProgress,
	chats: readonly CourseChatRef[],
	today: string = localDay(new Date()),
): CourseView {
	const teach = new Map(chats.filter((c) => (c.kind ?? "teach") === "teach").map((c) => [c.id, c]));
	const practice = new Map(chats.filter((c) => c.kind === "practice").map((c) => [c.id, c]));
	const teachFor = new Map<string, Map<string, CourseChatRef>>();
	const practiceFor = new Map<string, Map<string, CourseChatRef>>();
	const attach = (into: Map<string, Map<string, CourseChatRef>>, sectionId: string, chat: CourseChatRef) => {
		const list = into.get(sectionId) ?? new Map<string, CourseChatRef>();
		list.set(chat.id, chat);
		into.set(sectionId, list);
	};
	for (const [sectionId, entry] of Object.entries(progress.sections)) {
		// A deleted session simply drops out.
		for (const chatId of entry.chatIds ?? []) {
			const chat = teach.get(chatId);
			if (chat) attach(teachFor, sectionId, chat);
		}
		for (const chatId of entry.practiceChatIds ?? []) {
			const chat = practice.get(chatId);
			if (chat) attach(practiceFor, sectionId, chat);
		}
	}
	for (const chat of teach.values()) {
		const sectionId = sectionIdFromTitle(chat.title, course.code);
		if (sectionId) attach(teachFor, sectionId, chat);
	}
	for (const chat of practice.values()) {
		const sectionId = practiceSectionIdFromTitle(chat.title, course.code);
		if (sectionId) attach(practiceFor, sectionId, chat);
	}
	const newestFirst = (list: Iterable<CourseChatRef> | undefined) =>
		[...(list ?? [])].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

	const chapters: CourseChapterView[] = [];
	const dueReviews: CourseSectionView[] = [];
	let done = 0;
	let minutesLeft = 0;
	let next: CourseSectionView | null = null;
	for (const s of course.sections) {
		const entry = progress.sections[s.id] ?? {};
		const view: CourseSectionView = {
			...s,
			done: entry.done === true,
			...(entry.doneAt ? { doneAt: entry.doneAt } : {}),
			sessions: newestFirst(teachFor.get(s.id)?.values()),
			practiceSessions: newestFirst(practiceFor.get(s.id)?.values()),
			minutes: minutesOf(s),
			// Undated ticks (imported as already done) have no review schedule.
			review: entry.done && entry.doneAt ? reviewState(entry.doneAt, entry.reviews ?? [], entry.reviewResults ?? [], today) : null,
			reviewResults: (entry.reviews ?? []).map((_, i) => entry.reviewResults?.[i] ?? null),
			reviewDates: (entry.reviews ?? []).map(localDay),
			worked: (entry.chatIds?.length ?? 0) > 0 || (entry.practiceChatIds?.length ?? 0) > 0 || (teachFor.get(s.id)?.size ?? 0) > 0 || (practiceFor.get(s.id)?.size ?? 0) > 0,
			imported: entry.done === true && !entry.doneAt,
			...(entry.reviews?.length ? { lastReviewOn: localDay(entry.reviews.at(-1)!) } : {}),
			...(entry.takeaway ? { takeaway: entry.takeaway, ...(entry.takeawayAt ? { takeawayAt: entry.takeawayAt } : {}) } : {}),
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
	return {
		id: course.id,
		code: course.code,
		title: course.title,
		url: course.url ?? "",
		origin: course.origin,
		...(course.summary ? { summary: course.summary } : {}),
		...(course.goal ? { goal: course.goal } : {}),
		...(course.background ? { background: course.background } : {}),
		...(course.prerequisites ? { prerequisites: course.prerequisites } : {}),
		materials: course.materials,
		...(course.archived ? { archived: true } : {}),
		available: true,
		total: course.sections.length,
		done,
		next,
		chapters,
		dueReviews,
		minutesLeft,
	};
}

/** A course code no other course of the learner's uses ("LA", then "LA2", "LA3" …). */
export function uniqueCourseCode(code: string, taken: readonly string[]): string {
	let base = code.replace(/[^A-Za-z0-9]/g, "").slice(0, 12);
	if (!/^[A-Za-z]/.test(base)) base = `C${base}`.slice(0, 12);
	const used = new Set(taken.map((t) => t.toUpperCase()));
	if (!used.has(base.toUpperCase())) return base;
	for (let n = 2; ; n++) {
		const suffix = String(n);
		const candidate = `${base.slice(0, 12 - suffix.length)}${suffix}`;
		if (!used.has(candidate.toUpperCase())) return candidate;
	}
}

/** One row of the courses list: progress and what's next, without the sections. */
export interface CourseSummary {
	id: string;
	code: string;
	title: string;
	origin: CourseOrigin;
	done: number;
	total: number;
	nextId: string | null;
	nextTitle: string | null;
	minutesLeft: number;
	dueReviews: number;
	/** The latest session or tick in this course (ISO), or null. */
	lastActive: string | null;
	archived: boolean;
	/** "problem" when every section is a problem to solve (a practice track). */
	unit: "section" | "problem";
}

export function summarizeCourse(view: CourseView): CourseSummary {
	let lastActive: string | null = null;
	for (const section of view.chapters.flatMap((c) => c.sections)) {
		for (const stamp of [...section.sessions.map((c) => c.updatedAt), ...section.practiceSessions.map((c) => c.updatedAt), section.doneAt]) {
			if (stamp && (!lastActive || stamp > lastActive)) lastActive = stamp;
		}
	}
	const sections = view.chapters.flatMap((c) => c.sections);
	return {
		id: view.id,
		code: view.code,
		title: view.title,
		origin: view.origin,
		done: view.done,
		total: view.total,
		unit: sections.length > 0 && sections.every((x) => x.kind === "problem") ? "problem" : "section",
		nextId: view.next?.id ?? null,
		nextTitle: view.next?.title ?? null,
		minutesLeft: view.minutesLeft,
		dueReviews: view.dueReviews.length,
		lastActive,
		archived: view.archived === true,
	};
}
