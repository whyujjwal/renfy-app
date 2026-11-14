/**
 * THE LEARNER'S PROFILE, pure: what they know, how strong it is, how fresh it
 * is and how well they judge themselves, built from track progress and review
 * results. No dates are read here: every day is passed in.
 */
import type { CourseSectionView, CourseView } from "./course.ts";
import type { ProgressView } from "./progress.ts";
import { addDays, localDay, REVIEW_STEPS, type ReviewResult } from "./study.ts";

export type TopicLabel = "solid" | "fading" | "building" | "just-started";
export const TOPIC_LABELS: Record<TopicLabel, string> = {
	solid: "Solid",
	fading: "Paused",
	building: "Building",
	"just-started": "Just started",
};

export interface ProfileTopic {
	/** `${trackId}:${chapter}` */
	id: string;
	trackId: string;
	/** The chapter title, or the track title when it has no chapters. */
	name: string;
	sections: number;
	finished: number;
	/** 0..1 */
	strength: number;
	/** 0..1, null under three answers. */
	marker: number | null;
	/** As of the build day. */
	label: TopicLabel;
	/** The day it turns Fading with no more activity. */
	fadesOn: string | null;
}
export interface ProfileTrack { id: string; title: string; done: number; total: number; line: string; lastActiveOn: string | null }
export interface ProfileTakeaway { id: string; text: string; section: string; on: string | null }
export interface ProfileView {
	builtOn: string;
	/** "2026-11" */
	since: string | null;
	/** Strongest first. */
	topics: ProfileTopic[];
	calibration: { sentence: string } | null;
	calibrationHint: string | null;
	tracks: ProfileTrack[];
	/** Every section takeaway, newest first; sharing is applied later. */
	takeaways: ProfileTakeaway[];
	/** Studied days in the last 182. */
	days: { day: string; level: 0 | 1 | 2 }[];
	/** The last four weeks' average. */
	hoursPerWeek: number;
}

const OVERDUE_AFTER_DAYS = 7;
const DAYS_SHOWN = 182;
const SURE_VALUE = { 1: 0.33, 2: 0.66, 3: 1 } as const;
const CALIBRATION_MIN = 10;
const CALIBRATION_HINT = "Answer 'how sure' on a few more reviews to see how well your confidence matches your results.";

export function sectionStrength(s: Pick<CourseSectionView, "done" | "imported" | "worked" | "review">): number {
	if (!s.done || s.imported) return 0;
	return (7 * (s.review?.step ?? 0)) / (10 * REVIEW_STEPS) + (s.worked ? 0.3 : 0);
}

export function sectionOverdue(s: Pick<CourseSectionView, "done" | "review">, today: string): boolean {
	const dueOn = s.review?.dueOn;
	return s.done && !!dueOn && today > addDays(dueOn, OVERDUE_AFTER_DAYS);
}

export function labelOn(t: Pick<ProfileTopic, "label" | "fadesOn">, today: string): TopicLabel {
	if (t.label !== "just-started" && t.fadesOn !== null && today >= t.fadesOn) return "fading";
	return t.label;
}

export function calibration(results: readonly ReviewResult[]): { sentence: string } | null {
	const sure = results.filter((r) => r !== null && r.sure === 3 && r.verdict !== undefined);
	if (sure.length < CALIBRATION_MIN) return null;
	const got = sure.filter((r) => r!.verdict === "got").length;
	const n = Math.round((10 * got) / sure.length);
	const prefix = n >= 8 ? "Well calibrated: " : n >= 5 ? "Fairly well calibrated: " : "Often surer than the results: ";
	return { sentence: `${prefix}when I say I'm very sure, I'm right about ${n} times in 10.` };
}

export function showedUp(days: readonly { day: string }[], today: string): string {
	const from = addDays(today, -20);
	const n = new Set(days.filter((d) => d.day >= from && d.day <= today).map((d) => d.day)).size;
	return `Showed up ${n} of the last 21 days.`;
}

export function hoursLine(hours: number): string {
	if (hours < 1) return "Under an hour a week.";
	const n = Math.round(hours);
	return `About ${n} ${n === 1 ? "hour" : "hours"} a week.`;
}

/** "about 2 sections a week lately" -> "About 2 sections a week lately." */
function sentence(fragment: string): string {
	return fragment.charAt(0).toUpperCase() + fragment.slice(1) + (/[.!?]$/.test(fragment) ? "" : ".");
}

function latestSure(s: CourseSectionView): number | null {
	for (let i = s.reviewResults.length - 1; i >= 0; i--) {
		const sure = s.reviewResults[i]?.sure;
		if (sure) return SURE_VALUE[sure];
	}
	return null;
}

function buildTopic(track: CourseView, chapter: { chapter: number; title: string; sections: CourseSectionView[] }, today: string): ProfileTopic | null {
	const secs = chapter.sections;
	const finishedSecs = secs.filter((s) => s.done);
	const finished = finishedSecs.length;
	const strengths = secs.map(sectionStrength);
	if (finished === 0 || !strengths.some((x) => x > 0)) return null;
	const strength = strengths.reduce((a, b) => a + b, 0) / secs.length;

	const answers = secs.map(latestSure).filter((x): x is number => x !== null);
	const marker = answers.length < 3 ? null : Math.round((100 * answers.reduce((a, b) => a + b, 0)) / answers.length) / 100;

	const turns = finishedSecs
		.map((s) => s.review?.dueOn)
		.filter((d): d is string => !!d)
		.map((d) => addDays(d, OVERDUE_AFTER_DAYS + 1))
		.sort();
	const fadesOn = turns[Math.ceil(finished / 3) - 1] ?? null;

	const overdue = secs.filter((s) => sectionOverdue(s, today)).length;
	const label: TopicLabel =
		finished < secs.length / 4 && finished < 3 ? "just-started"
		: overdue >= finished / 3 ? "fading"
		: strength >= 0.6 ? "solid"
		: "building";

	return {
		id: `${track.id}:${chapter.chapter}`,
		trackId: track.id,
		name: chapter.title || track.title,
		sections: secs.length,
		finished,
		strength,
		marker,
		label,
		fadesOn,
	};
}

export function buildProfile(input: {
	courses: readonly CourseView[];
	progress: ProgressView;
	today: string;
	firstDay: string | null;
}): ProfileView {
	const { today } = input;
	const live = input.courses.filter((c) => c.available && !c.archived);
	const allSections = (c: CourseView) => c.chapters.flatMap((ch) => ch.sections);

	const topics: ProfileTopic[] = [];
	for (const c of live) {
		for (const ch of c.chapters) {
			const t = buildTopic(c, ch, today);
			if (t) topics.push(t);
		}
	}
	topics.sort((a, b) => b.strength - a.strength);

	const results = live.flatMap((c) => allSections(c).flatMap((s) => s.reviewResults));
	const cal = calibration(results);

	const paceOf = new Map(input.progress.tracks.map((t) => [t.summary.id, t]));
	const tracks: ProfileTrack[] = live.map((c) => {
		const secs = allSections(c);
		const p = paceOf.get(c.id);
		const practice = secs.length > 0 && secs.every((s) => s.kind === "problem");
		const line = practice
			? `${secs.filter((s) => s.done && !(s.imported && !s.worked)).length} solved, ${secs.filter((s) => s.reviewResults.some((r) => r?.verdict === "got")).length} solved again from memory.`
			: secs.length === 0
				? "No sections yet."
				: [`Section ${Math.min(c.done + 1, c.total)} of ${c.total}.`, p?.paceLine ? sentence(p.paceLine) : null].filter(Boolean).join(" ");
		return { id: c.id, title: c.title, done: c.done, total: c.total, line, lastActiveOn: p?.lastActivity ? localDay(p.lastActivity) : null };
	});

	const takeaways: ProfileTakeaway[] = live
		.flatMap((c) => allSections(c).filter((s) => s.takeaway).map((s) => {
			const at = s.takeawayAt ?? s.doneAt;
			return { id: `${c.id}:${s.id}`, text: s.takeaway!, section: s.title, on: at ? localDay(at) : null };
		}))
		.sort((a, b) => (b.on ?? "").localeCompare(a.on ?? ""));

	const calendar = input.progress.calendar.weeks.flat();
	const from = addDays(today, -(DAYS_SHOWN - 1));
	const days = calendar
		.filter((d) => d.level > 0 && d.day >= from && d.day <= today)
		.map((d) => ({ day: d.day, level: (d.level >= 3 ? 2 : 1) as 1 | 2 }));
	const recent = addDays(today, -27);
	const minutes = calendar.filter((d) => d.day >= recent && d.day <= today).reduce((a, d) => a + d.minutes, 0);

	return {
		builtOn: today,
		since: input.firstDay ? input.firstDay.slice(0, 7) : null,
		topics,
		calibration: cal,
		calibrationHint: cal ? null : CALIBRATION_HINT,
		tracks,
		takeaways,
		days,
		hoursPerWeek: minutes / 4 / 60,
	};
}

/** A part of the page the learner can switch off. */
export type ProfileBlock = "numbers" | "days" | "shelf" | "graph" | "topics" | "takeaways" | "problems" | "papers" | "authored" | "lately";
export const PROFILE_BLOCKS: readonly ProfileBlock[] = ["numbers", "days", "shelf", "graph", "topics", "takeaways", "problems", "papers", "authored", "lately"];
/** Names stored before the page was redrawn. "calibration" has no successor and is dropped. */
const OLD_BLOCKS: Readonly<Record<string, ProfileBlock>> = { tracks: "shelf", map: "graph", calendar: "days" };

/**
 * What a profile's header sits on, chosen by the learner. "plain" is nothing at all (the page
 * itself), "paper" a pale sky tint, "sky" flat brand blue, "glass" the landing page's ribbed glass.
 */
export const PROFILE_BACKDROPS = ["plain", "paper", "sky", "glass"] as const;
export type ProfileBackdrop = (typeof PROFILE_BACKDROPS)[number];
export const isBackdrop = (v: unknown): v is ProfileBackdrop => typeof v === "string" && (PROFILE_BACKDROPS as readonly string[]).includes(v);

/** The key a profile picture is drawn from: 6 to 16 lower-case letters and digits. */
export const AVATAR_PATTERN = /^[a-z0-9]{6,16}$/;
/** A fresh key for a profile picture: ten lower-case letters and digits. */
export function newAvatarKey(rand: () => number = Math.random): string {
	const alphabet = "abcdefghijklmnopqrstuvwxyz0123456789";
	return Array.from({ length: 10 }, () => alphabet[Math.floor(rand() * alphabet.length)]).join("");
}
export const LINKS_MAX = 3;
export const LINK_MAX = 200;

export interface ProfileSettings {
	/** "" until set, at most 60 characters. */
	name: string;
	/** At most 140 characters. */
	bio: string;
	public: boolean;
	/** Blocks switched off. */
	hide: ProfileBlock[];
	hiddenTracks: string[];
	/** `${trackId}:${sectionId}` */
	sharedTakeaways: string[];
	/** The key the profile picture is drawn from ("" until one is assigned). */
	avatar: string;
	/** Up to three https addresses. */
	links: string[];
	/** The one argument (a graph chain id) the learner chose to show, or null. */
	argumentId: string | null;
	/** What the header sits on. */
	backdrop: ProfileBackdrop;
	/** Show the tutor's note on the page. Off until the learner turns it on, and only ever true while a note exists. */
	showNote: boolean;
}
export const EMPTY_PROFILE_SETTINGS: ProfileSettings = { name: "", bio: "", public: false, hide: [], hiddenTracks: [], sharedTakeaways: [], avatar: "", links: [], argumentId: null, backdrop: "plain", showNote: false };
const NAME_MAX = 60;
const BIO_MAX = 140;
const LIST_MAX = 500;
const ITEM_MAX = 200;

function strings(v: unknown): string[] {
	if (!Array.isArray(v)) return [];
	const ok = v.filter((x): x is string => typeof x === "string" && x !== "" && x.length <= ITEM_MAX);
	return [...new Set(ok)].slice(0, LIST_MAX);
}

/** Cut by code points so an emoji is never split. */
function cut(s: string, max: number): string {
	return Array.from(s.trim()).slice(0, max).join("").trim();
}

const LINK_PATTERN = /^https:\/\/[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,}(?:[/?#][^\s<>"'`\\]*)?$/i;

/**
 * A link as it is stored and shown: https only, a plain host name, no spaces or markup.
 * "example.com/me" and "http://example.com/me" become "https://example.com/me"; anything else is null.
 */
export function cleanLink(raw: unknown): string | null {
	if (typeof raw !== "string") return null;
	const text = raw.trim();
	if (text === "") return null;
	const url = /^https:\/\//i.test(text) ? text : /^http:\/\//i.test(text) ? `https://${text.slice(7)}` : /^[a-z][a-z0-9+.-]*:/i.test(text) ? "" : `https://${text}`;
	return url !== "" && url.length <= LINK_MAX && LINK_PATTERN.test(url) ? url : null;
}

/** "https://github.com/maya/" -> "github.com/maya" */
export function linkLabel(url: string): string {
	return url.replace(/^https:\/\/(?:www\.)?/i, "").replace(/\/+$/, "");
}

/** Lenient: anything unusable becomes the empty settings; text is trimmed and cut to its limit. */
export function parseProfileSettings(raw: unknown): ProfileSettings {
	if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { ...EMPTY_PROFILE_SETTINGS, hide: [], hiddenTracks: [], sharedTakeaways: [], links: [] };
	const r = raw as Record<string, unknown>;
	const links = Array.isArray(r.links) ? r.links.map(cleanLink).filter((l): l is string => l !== null) : [];
	return {
		name: typeof r.name === "string" ? cut(r.name, NAME_MAX) : "",
		bio: typeof r.bio === "string" ? cut(r.bio, BIO_MAX) : "",
		public: r.public === true,
		hide: [...new Set(strings(r.hide).map((b) => OLD_BLOCKS[b] ?? b))].filter((b): b is ProfileBlock => (PROFILE_BLOCKS as readonly string[]).includes(b)),
		hiddenTracks: strings(r.hiddenTracks),
		sharedTakeaways: strings(r.sharedTakeaways),
		avatar: typeof r.avatar === "string" && AVATAR_PATTERN.test(r.avatar) ? r.avatar : "",
		links: [...new Set(links)].slice(0, LINKS_MAX),
		argumentId: typeof r.argumentId === "string" && r.argumentId !== "" && r.argumentId.length <= ITEM_MAX ? r.argumentId : null,
		backdrop: isBackdrop(r.backdrop) ? r.backdrop : "plain",
		showNote: r.showNote === true,
	};
}

/**
 * THE PUBLIC FILE, version 2: the only thing about a learner that ever leaves their private data.
 * It is built one named field at a time by `buildShow` in ./profile-show.ts, never by copying or
 * trimming a private view, so a field added elsewhere later cannot leak. No ids (user, track,
 * section, chat, idea) are published. A block that is switched off or empty leaves its keys out.
 */
export interface PublicProfile {
	version: 2;
	/** The learner's calendar day when this was built. */
	builtOn: string;
	name: string;
	bio: string;
	/** The key the profile picture is drawn from. */
	avatar: string;
	/** What the header sits on. Left out while it is the plain page. */
	backdrop?: Exclude<ProfileBackdrop, "plain">;
	links: string[];
	/** "2026-01" */
	since: string | null;
	/** The last four weeks' average, or null. */
	hoursPerWeek: number | null;
	/** The track studied most recently. Goes with the "shelf" block. */
	now?: PublicNow;
	numbers?: PublicNumbers;
	/** Studied days in the last 371, oldest first. */
	days?: { day: string; level: 1 | 2 | 3 | 4 }[];
	shelf?: ShelfBook[];
	graph?: PublicGraph;
	/** Ideas by area, most first. Goes with the "topics" block. */
	areas?: { name: string; ideas: number }[];
	/** Chapter titles, most finished first. */
	topics?: string[];
	/** The one argument the learner chose to show. Goes with the "graph" block. */
	argument?: { premises: string[]; conclusion: string };
	takeaways?: { text: string; section: string; track: string; on: string | null }[];
	problems?: { items: { title: string; track: string; on: string | null; again: boolean }[]; solved: number; again: number };
	papers?: { items: { title: string; by?: string; on: string | null }[]; total: number };
	/**
	 * The tutor's note: plain paragraphs, cleaned again on the way out. Left out unless the learner
	 * switched it on and there is text. `on` is the learner's day it was written.
	 */
	note?: { paragraphs: string[]; sessions: number; on: string | null };
	authored?: { title: string; description: string; cover: string; sections: number; hours: number; learners: number }[];
	/** Newest first. */
	lately?: { day: string; title: string; sub: string; big: boolean }[];
}

export interface PublicNow {
	title: string;
	/** The key the track's cover is drawn from (`coverFor` in @renfy/art). */
	cover: string;
	/** The next unfinished section's label, "" when there is none. */
	at: string;
	done: number;
	total: number;
	lastStudiedOn: string | null;
	also?: { title: string; done: number; total: number };
}

export interface PublicNumbers {
	ideas: number;
	sessions: number;
	/** Study time in the last 365 days, in whole hours. */
	hours: number;
	problems: number;
	papers: number;
	/** Tracks with every section done. */
	finished: number;
}

export interface ShelfBook {
	title: string;
	cover: string;
	/** Display labels: "Computer systems", "Advanced". */
	area?: string;
	level?: string;
	/** The public track page, /learn/<slug>, for curated tracks that have one. */
	slug?: string;
	done: number;
	total: number;
	unit: "section" | "problem";
	lastActiveOn: string | null;
	/** The day the last section was finished, when every section is done. */
	finishedOn: string | null;
	/** Planned hours of the whole track, rounded. */
	hours: number;
}

export interface PublicGraph {
	/** The box the points sit in. */
	w: number;
	h: number;
	/** `d` is how many lines meet the idea (capped at 3), `n` its short name, `c` its group. */
	nodes: { x: number; y: number; d: number; n: string; c: number }[];
	/** Pairs of indexes into `nodes`. */
	edges: [number, number][];
	/** Chapter titles, placed above their ideas. */
	labels: { text: string; x: number; y: number }[];
	ideas: number;
	arguments: number;
	/** Index of the newest idea, or null. */
	newest: number | null;
}

export const PUBLIC_TEXT_MAX = 200;
export const PUBLIC_TAKEAWAYS_MAX = 10;
/** A learner's own note is shown whole, up to the length the app lets them write. */
export const PUBLIC_TAKEAWAY_TEXT_MAX = 500;
export const PUBLIC_SHELF_MAX = 12;
export const PUBLIC_GRAPH_NODES_MAX = 400;
export const PUBLIC_GRAPH_W = 1000;
export const PUBLIC_GRAPH_H = 640;
export const PUBLIC_AREAS_MAX = 5;
export const PUBLIC_TOPICS_MAX = 8;
export const PUBLIC_ITEMS_MAX = 5;
export const PUBLIC_LATELY_MAX = 8;
export const PUBLIC_LATELY_DAYS = 30;
export const PUBLIC_DAYS = 371;
export const IDEA_MILESTONES: readonly number[] = [50, 100, 200, 300, 500, 1000];
