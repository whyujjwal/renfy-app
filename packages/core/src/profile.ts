/**
 * THE LEARNER'S PROFILE, pure: what they know, how strong it is, how fresh it
 * is and how well they judge themselves, built from track progress and review
 * results. No dates are read here: every day is passed in.
 */
import type { CourseSectionView, CourseView } from "./course.ts";
import type { ProgressView } from "./progress.ts";
import { addDays, localDay, REVIEW_STEPS, type ReviewResult, type ReviewVerdict, type Sure } from "./study.ts";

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

/** One track's judged answers, reduced to how sure and the verdict: no notes. Server-only: the public file recomputes calibration from these. */
export interface TrackCalibration { trackId: string; results: { sure?: Sure; verdict?: ReviewVerdict }[] }

export function calibrationInputs(courses: readonly CourseView[]): TrackCalibration[] {
	return courses
		.filter((c) => c.available && !c.archived)
		.map((c) => ({
			trackId: c.id,
			results: c.chapters.flatMap((ch) => ch.sections.flatMap((s) => s.reviewResults)).flatMap((r) => (r ? [{ sure: r.sure, verdict: r.verdict }] : [])),
		}));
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

export type ProfileBlock = "topics" | "calibration" | "tracks" | "map" | "takeaways" | "calendar";
export const PROFILE_BLOCKS: readonly ProfileBlock[] = ["topics", "calibration", "tracks", "map", "takeaways", "calendar"];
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
}
export const EMPTY_PROFILE_SETTINGS: ProfileSettings = { name: "", bio: "", public: false, hide: [], hiddenTracks: [], sharedTakeaways: [] };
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

/** Lenient: anything unusable becomes the empty settings; text is trimmed and cut to its limit. */
export function parseProfileSettings(raw: unknown): ProfileSettings {
	if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { ...EMPTY_PROFILE_SETTINGS, hide: [], hiddenTracks: [], sharedTakeaways: [] };
	const r = raw as Record<string, unknown>;
	return {
		name: typeof r.name === "string" ? cut(r.name, NAME_MAX) : "",
		bio: typeof r.bio === "string" ? cut(r.bio, BIO_MAX) : "",
		public: r.public === true,
		hide: strings(r.hide).filter((b): b is ProfileBlock => (PROFILE_BLOCKS as readonly string[]).includes(b)),
		hiddenTracks: strings(r.hiddenTracks),
		sharedTakeaways: strings(r.sharedTakeaways),
	};
}

/**
 * THE PUBLIC FILE: the only thing about a learner that ever leaves their
 * private data. Built one named field at a time, never by copying or trimming
 * the private view, so a field added to the view later cannot leak. No ids
 * (track, topic, section, chat) are published.
 */
export interface PublicProfile {
	version: 1;
	builtOn: string;
	name: string;
	bio: string;
	since: string | null;
	hoursPerWeek: number | null;
	topics?: { name: string; strength: number; marker: number | null; label: TopicLabel; fadesOn: string | null; track: number; trackName?: string; sections: number }[];
	moreTopics?: number;
	calibration?: string;
	tracks?: { title: string; done: number; total: number; line: string; lastActiveOn: string | null }[];
	map?: boolean;
	takeaways?: { text: string; section: string; on: string | null }[];
	days?: { day: string; level: 1 | 2 }[];
}

export const PUBLIC_TOPICS_MAX = 12;
export const PUBLIC_TAKEAWAYS_MAX = 10;
export const PUBLIC_TRACKS_MAX = 50;
export const PUBLIC_TEXT_MAX = 200;
const clip = (s: string): string => Array.from(s).slice(0, PUBLIC_TEXT_MAX).join("");
const round2 = (n: number): number => Math.round(n * 100) / 100;

export function publicProfile(view: ProfileView, settings: ProfileSettings, calibrationOf: readonly TrackCalibration[] = []): PublicProfile {
	const shown = (b: ProfileBlock) => !settings.hide.includes(b);
	const hiddenTrack = (id: string) => settings.hiddenTracks.includes(id);
	const out: PublicProfile = {
		version: 1,
		builtOn: view.builtOn,
		name: settings.name,
		bio: settings.bio,
		since: view.since,
		hoursPerWeek: Number.isFinite(view.hoursPerWeek) ? round2(view.hoursPerWeek) : null,
	};

	if (shown("topics")) {
		const visible = view.topics.filter((t) => !hiddenTrack(t.trackId));
		const order: string[] = [];
		for (const t of visible) if (!order.includes(t.trackId)) order.push(t.trackId);
		const titleOf = new Map(view.tracks.map((t) => [t.id, t.title]));
		const withMap = shown("map");
		out.topics = visible.slice(0, PUBLIC_TOPICS_MAX).map((t) => ({
			name: clip(t.name),
			strength: round2(t.strength),
			marker: t.marker === null ? null : round2(t.marker),
			label: t.label,
			fadesOn: t.fadesOn,
			track: order.indexOf(t.trackId),
			...(withMap && titleOf.has(t.trackId) ? { trackName: clip(titleOf.get(t.trackId)!) } : {}),
			sections: t.sections,
		}));
		if (visible.length > PUBLIC_TOPICS_MAX) out.moreTopics = visible.length - PUBLIC_TOPICS_MAX;
		// The map is drawn from the topics, so it needs them to be public.
		if (shown("map") && out.topics.length > 0) out.map = true;
	}
	if (shown("calibration")) {
		// Recomputed from visible tracks only: a hidden track's reviews must not move the public sentence.
		const cal = calibration(calibrationOf.filter((t) => !hiddenTrack(t.trackId)).flatMap((t) => t.results));
		if (cal) out.calibration = cal.sentence;
	}
	if (shown("tracks")) {
		out.tracks = view.tracks
			.filter((t) => !hiddenTrack(t.id))
			.slice(0, PUBLIC_TRACKS_MAX)
			.map((t) => ({ title: clip(t.title), done: t.done, total: t.total, line: clip(t.line), lastActiveOn: t.lastActiveOn }));
	}
	if (shown("takeaways")) {
		const picked = view.takeaways
			.filter((t) => settings.sharedTakeaways.includes(t.id) && !settings.hiddenTracks.some((id) => t.id.startsWith(`${id}:`)))
			.slice(0, PUBLIC_TAKEAWAYS_MAX)
			.map((t) => ({ text: t.text, section: clip(t.section), on: t.on }));
		if (picked.length > 0) out.takeaways = picked;
	}
	if (shown("calendar")) out.days = view.days.filter((d) => d.level > 0).map((d) => ({ day: d.day, level: d.level === 2 ? 2 : 1 }));
	return out;
}
