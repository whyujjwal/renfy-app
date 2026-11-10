/**
 * The Profile page's data (Renfy): the tracks, the progress view and the
 * profile settings, composed into the pure view (src/core/profile.ts).
 */
import type { CourseView } from "../core/course.ts";
import { buildProfile, calibrationInputs, type TrackCalibration, parseProfileSettings, publicProfile, type ProfileSettings, type ProfileView } from "../core/profile.ts";
import { localDay } from "../core/study.ts";
import { readLogEntries } from "../store/learning-log.ts";
import { readSettings } from "../store/settings.ts";
import { readProfileSettings, removePublicProfile, writeProfileSettings, writePublicProfile } from "../store/profile.ts";
import { courseViews } from "./courses.ts";
import { isHosted } from "./platform.ts";
import { progressView } from "./progress.ts";
import { stores } from "./stores.ts";

/** The earliest of any section's finish day, chat start day or log day. */
export function earliestDay(courses: readonly CourseView[], chatCreatedAt: readonly string[], logDays: readonly string[]): string | null {
	const days: string[] = [...logDays];
	for (const c of courses) for (const ch of c.chapters) for (const s of ch.sections) if (s.doneAt) days.push(localDay(s.doneAt));
	for (const at of chatCreatedAt) if (at) days.push(localDay(at));
	return days.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort()[0] ?? null;
}

/** What the learner's own page may see: the view, never the review answers behind it. */
export function profileView(now = new Date()): { view: ProfileView; settings: ProfileSettings; hosted: boolean; learnerName: string } {
	const { view, settings, hosted, learnerName } = profileBuild(now);
	return { view, settings, hosted, learnerName };
}

/** Everything, for the server only (the public file needs the per-track answers). */
function profileBuild(now: Date) {
	const summaries = stores.chatStore.listChats();
	const courses = courseViews({ includeArchived: true }, summaries);
	const log = readLogEntries();
	const firstDay = earliestDay(courses, summaries.map((c) => c.createdAt), log.map((e) => e.day));
	const view = buildProfile({ courses, progress: progressView(now), today: localDay(now), firstDay });
	return { view, settings: readProfileSettings(), hosted: isHosted(), learnerName: readSettings()?.study?.learnerName ?? "", calibrationOf: calibrationInputs(courses) };
}

export interface SaveContext {
	hosted: boolean;
	/** Track ids that exist. */
	trackIds: readonly string[];
	/** Section takeaway ids (`<trackId>:<sectionId>`) that exist. */
	takeawayIds: readonly string[];
	root?: string;
	/** The view to publish from; the live one when left out (tests pass their own). */
	view?: ProfileView;
	calibrationOf?: TrackCalibration[];
}

function liveContext(): SaveContext {
	const { view } = profileView();
	return { hosted: isHosted(), trackIds: view.tracks.map((t) => t.id), takeawayIds: view.takeaways.map((t) => t.id) };
}

/**
 * PUT /api/profile: fields in the body replace the stored ones, fields left
 * out stay as they are. Unknown blocks, tracks and takeaways are dropped.
 */
export function saveProfileSettings(
	body: unknown,
	ctx?: SaveContext,
): { ok: true; settings: ProfileSettings } | { ok: false; status: 400; error: string } {
	if (!body || typeof body !== "object" || Array.isArray(body)) return { ok: false, status: 400, error: "Send the profile settings as an object." };
	const c = ctx ?? liveContext();
	const stored = readProfileSettings(c.root);
	const merged = parseProfileSettings({ ...stored, ...(body as Record<string, unknown>) });
	const tracks = new Set(c.trackIds);
	const takeaways = new Set(c.takeawayIds);
	const next: ProfileSettings = {
		...merged,
		hiddenTracks: merged.hiddenTracks.filter((id) => tracks.has(id)),
		sharedTakeaways: merged.sharedTakeaways.filter((id) => takeaways.has(id)),
	};
	// Only a save that turns public on is refused. A stored "on" that can no longer hold (not hosted, name cleared) is switched off quietly.
	const turningOn = next.public && !stored.public;
	if (turningOn) {
		if (!next.name) return { ok: false, status: 400, error: "Add a display name first." };
		if (!c.hosted) return { ok: false, status: 400, error: "Publishing your profile needs hosted Renfy." };
	}
	if (next.public && (!c.hosted || !next.name)) next.public = false;
	writeProfileSettings(next, c.root);
	republishProfile(new Date(), { root: c.root, hosted: c.hosted, build: () => (c.view ? { view: c.view, settings: next, calibrationOf: c.calibrationOf } : { ...profileBuild(new Date()), settings: next }) });
	return { ok: true, settings: next };
}

/** The stored settings, for the Notebook's share toggles. */
export function profileSettings(): ProfileSettings {
	return readProfileSettings();
}

export interface RepublishDeps {
	root?: string;
	hosted?: boolean;
	build?: () => { view: ProfileView; settings: ProfileSettings; calibrationOf?: TrackCalibration[] };
}

/**
 * Keep <data>/profile/public.json in step with the profile: written while the
 * learner is hosted, has switched it on and has a name; removed otherwise.
 * Called after anything that changes what it shows. Never throws.
 */
export function republishProfile(now: Date = new Date(), deps: RepublishDeps = {}): void {
	try {
		const hosted = deps.hosted ?? isHosted();
		const settings = deps.build ? undefined : readProfileSettings(deps.root);
		if (!hosted || (settings && (!settings.public || !settings.name))) return removePublicProfile(deps.root);
		const built = deps.build ? deps.build() : profileBuild(now);
		if (!built.settings.public || !built.settings.name) return removePublicProfile(deps.root);
		writePublicProfile(publicProfile(built.view, built.settings, built.calibrationOf), deps.root);
	} catch (err) {
		console.error(`[renfy] profile republish failed: ${err instanceof Error ? err.message : String(err)}`);
		// Fail closed: never leave an old public file serving what may have been withdrawn.
		try {
			removePublicProfile(deps.root);
		} catch {
			/* best effort */
		}
	}
}
