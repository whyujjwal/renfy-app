/**
 * Community tracks: a learner shares a track they planned or imported, the owner approves it, other learners can
 * browse it and add their own copy. These are the pure rules (web, phone, admin and the API share them): who may
 * share, what a share keeps, what each state says. A share is a snapshot: it never carries progress, takeaways,
 * chats, a goal, a background or hours per week, and it never changes once it is stored.
 */
import { parseCourseDefinition, type CourseDefinition, type CourseMaterial, type CourseOrigin, type CourseSection } from "./course.ts";

export const SHARE_MIN_SECTIONS = 5;
export const DESCRIPTION_MIN = 40;
export const DESCRIPTION_MAX = 400;
export const REPORT_MIN = 10;
export const REPORT_MAX = 500;
/** The owner's reason for turning a track down or taking it down: the learner reads it. */
export const REASON_MIN = 10;
export const REASON_MAX = 500;
export const SHARES_PER_DAY = 5;
export const REPORTS_PER_DAY = 10;
export const LIVE_SHARES_MAX = 20;
/** How many community tracks the Tracks page shows before "See all". */
export const COMMUNITY_PREVIEW_COUNT = 6;
export const COMMUNITY_PAGE_SIZE = 24;

/** What a learner is told before sharing, word for word. */
export const SHARE_DISCLOSURE =
	"Other learners will see this track's title, sections and links, your description and your name, once it is approved. Your progress, takeaways and sessions are never shared.";

export type ShareStatus = "pending" | "approved" | "rejected" | "withdrawn" | "taken_down" | "superseded";

export type ShareCheck = { ok: true } | { ok: false; reason: string };

/** Whether a learner's track may be shared. The reason is a sentence the learner can read. */
export function canShareTrack(t: { origin: CourseOrigin; archived: boolean; sections: number; fromCommunity: boolean }): ShareCheck {
	if (t.origin === "library") return { ok: false, reason: "This is a curated track, so it is already in Renfy. Only tracks you planned or imported can be shared." };
	if (t.origin !== "designed" && t.origin !== "imported") return { ok: false, reason: "Only tracks you planned or imported can be shared." };
	if (t.fromCommunity) return { ok: false, reason: "You added this track from the community, so it is not yours to share." };
	if (t.archived) return { ok: false, reason: "This track is archived. Bring it back to share it." };
	if (t.sections < SHARE_MIN_SECTIONS) return { ok: false, reason: `A shared track needs at least ${SHARE_MIN_SECTIONS} sections. This one has ${t.sections}.` };
	return { ok: true };
}

/** The track a share stores: the plan and its materials, nothing about the learner. */
export type ShareSnapshot = Pick<CourseDefinition, "id" | "code" | "title" | "summary" | "url" | "materials" | "sections" | "origin"> & { summary: string };

/** A copy of the track's plan with the description as its summary. */
export function buildSnapshot(track: CourseDefinition, description: string): ShareSnapshot {
	const materials: CourseMaterial[] = track.materials.map((m) => ({ ...m }));
	const sections: CourseSection[] = track.sections.map((s) => {
		// "file" is a path on the learner's own computer.
		const { file: _file, ...rest } = structuredClone(s);
		return rest;
	});
	return {
		id: "shared",
		code: track.code,
		title: track.title,
		summary: description,
		...(track.url ? { url: track.url } : {}),
		materials,
		sections,
		origin: track.origin === "imported" ? "imported" : "designed",
	};
}

/** Read a stored snapshot back, checking every link again. Null when it is not a valid track. */
export function parseSnapshot(raw: unknown): ShareSnapshot | null {
	try {
		const def = parseCourseDefinition(raw);
		return { ...buildSnapshot(def, def.summary ?? ""), id: "shared" };
	} catch {
		return null;
	}
}

/** What a card says about a snapshot. */
export function snapshotFacts(s: Pick<ShareSnapshot, "sections" | "materials">): { sections: number; hours: number; unit: "section" | "problem"; materials: string[] } {
	const minutes = s.sections.reduce((sum, x) => sum + (x.minutes ?? Math.max(1, Math.round(x.words / 200))), 0);
	return {
		sections: s.sections.length,
		hours: Math.max(1, Math.round(minutes / 60)),
		unit: s.sections.length > 0 && s.sections.every((x) => x.kind === "problem") ? "problem" : "section",
		materials: s.materials.map((m) => m.title),
	};
}

export type Checked = { ok: true; text: string } | { ok: false; error: string };

function within(raw: string, min: number, max: number, what: string): Checked {
	const text = raw.trim();
	if (text.length < min) return { ok: false, error: `${what} needs at least ${min} characters. This one has ${text.length}.` };
	if (text.length > max) return { ok: false, error: `${what} can be at most ${max} characters. This one has ${text.length}.` };
	return { ok: true, text };
}

/** The description a learner writes when sharing: who it is for and what it covers. */
export const checkDescription = (raw: string): Checked => within(raw, DESCRIPTION_MIN, DESCRIPTION_MAX, "The description");
/** A report's reason. */
export const checkReason = (raw: string): Checked => within(raw, REPORT_MIN, REPORT_MAX, "The reason");
/** The owner's reason when turning a track down or taking it down. */
export const checkDecision = (raw: string): Checked => within(raw, REASON_MIN, REASON_MAX, "The reason");

/** A learner's own share, as the track page and "Tracks you shared" show it. `status` is that of the newest version. */
export interface OwnShare {
	/** The share's id: the first version's id, the same for every later version. */
	id: string;
	/** The learner's track it came from, null once that track is deleted. */
	trackId: string | null;
	title: string;
	description: string;
	sections: number;
	hours: number;
	version: number;
	status: ShareStatus;
	/** The owner's reason, for "not approved" and "taken down". */
	reason: string | null;
	sentAt: string;
	/** How many learners added a copy, across every version. */
	learners: number;
	/** An earlier version is approved and visible to other learners. */
	live: boolean;
}

export interface ShareStateView {
	key: "waiting" | "shared" | "not_approved" | "taken_down" | "none";
	label: string;
	line: string;
	tone: "neutral" | "success" | "warning";
	canWithdraw: boolean;
}

const learnersLine = (n: number) => (n === 0 ? "Nobody has added it yet." : n === 1 ? "1 learner added it." : `${n} learners added it.`);

/** What a share's state says to the learner who owns it. Calm, plain, and always says what happens next. */
export function shareState(s: OwnShare): ShareStateView {
	const reason = s.reason?.trim() ? s.reason.trim().replace(/[.!?]?$/, ".") : "";
	switch (s.status) {
		case "pending":
			return s.live
				? { key: "shared", label: "Shared with the community", line: `${learnersLine(s.learners)} A newer version is waiting for review. The earlier one stays shared until then.`, tone: "success", canWithdraw: true }
				: { key: "waiting", label: "Waiting for review", line: "Sent for review. The answer will show here.", tone: "neutral", canWithdraw: true };
		case "approved":
			return { key: "shared", label: "Shared with the community", line: learnersLine(s.learners), tone: "success", canWithdraw: true };
		case "rejected":
			return {
				key: s.live ? "shared" : "not_approved",
				label: s.live ? "Shared with the community" : "Not approved",
				line: s.live
					? `${learnersLine(s.learners)} Your newer version was not approved. ${reason} Your earlier version is still shared.`.replace("  ", " ")
					: `It was not approved. ${reason} You can change the track and share it again.`.replace("  ", " "),
				tone: s.live ? "success" : "warning",
				canWithdraw: s.live,
			};
		case "taken_down":
			return { key: "taken_down", label: "Taken down", line: `It was taken down. ${reason} Learners who already added it keep their copy.`.replace("  ", " "), tone: "warning", canWithdraw: false };
		default:
			return { key: "none", label: "Not shared", line: "You withdrew this track. Learners who already added it keep their copy.", tone: "neutral", canWithdraw: false };
	}
}

/** "by Maya", or "by a Renfy learner" when the author has no name. */
export function authorLine(name: string | null | undefined): string {
	const n = name?.trim();
	return n ? `by ${n}` : "by a Renfy learner";
}

// ------------------------------------------------------------------ what the API returns

/** One section of a previewed track: its title and its link. */
export interface CommunitySectionView {
	id: string;
	chapter: number;
	chapterTitle: string;
	title: string;
	url: string | null;
}

/** A community track in a list. */
export interface CommunityTrack {
	id: string;
	title: string;
	description: string;
	sections: number;
	hours: number;
	unit: "section" | "problem";
	materials: string[];
	/** The author's name; null when they have none. */
	by: string | null;
	learners: number;
	/** When the owner approved it. */
	approvedAt: string;
	/** The learner's own copy of it, when they have added it. */
	added: string | null;
}

export interface CommunityTrackDetail extends CommunityTrack {
	sectionList: CommunitySectionView[];
	materialList: Array<{ title: string; url: string; kind: string }>;
	/** The learner has already reported it. */
	reported: boolean;
}

export interface CommunityPage {
	items: CommunityTrack[];
	total: number;
}

/** What the track page needs: may it be shared, its share, and where it came from. */
export interface TrackShareInfo {
	canShare: ShareCheck;
	share: OwnShare | null;
	from: { id: string; by: string | null } | null;
}

/** The owner's view of one submission. */
export interface AdminShare {
	id: string;
	/** The share this is a version of. */
	shareId: string;
	version: number;
	status: ShareStatus;
	title: string;
	description: string;
	sections: number;
	hours: number;
	author: { id: string; name: string; email: string };
	sentAt: string;
	decidedAt: string | null;
	reason: string | null;
	learners: number;
	materialList: Array<{ title: string; url: string; kind: string }>;
	sectionList: CommunitySectionView[];
	reports: Array<{ id: string; reason: string; at: string; by: string }>;
}

export interface AdminCommunity {
	/** Waiting for review, oldest first. */
	queue: AdminShare[];
	/** Approved and visible, most added first. */
	approved: AdminShare[];
	counts: { waiting: number; approved: number; reported: number };
}
