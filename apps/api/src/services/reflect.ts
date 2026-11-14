/**
 * Looking back: recall, notebook, progress, week, the learning log and the
 * profile. Every view is built by the pure builders in @renfy/core from the
 * learner's rows (see services/learner.ts).
 *
 * Days. Core calls localDay() on timestamps and the process runs in UTC. So
 * every real timestamp that goes into a core builder is first moved with
 * Clock.shift() so its UTC fields read as the learner's wall clock; core then
 * finds the learner's own day. Timestamps that come back out in a view are put
 * right again with Clock.real(), so the client always gets real moments.
 */
import { and, eq, gte, ne } from "drizzle-orm";
import { sectionLabel, type CourseView } from "@renfy/core/course";
import type { ProfileBody, ProfilePage, RecallView } from "@renfy/core/contract";
import { parseLogInput, type LogEntry } from "@renfy/core/learning-log";
import { buildNotebook, filterNotebook, notebookDay, type NotebookItem, type NotebookView } from "@renfy/core/notebook";
import {
	buildProfile,
	newAvatarKey,
	parseProfileSettings,
	type ProfileBlock,
	type ProfileSettings,
	type ProfileView,
	type PublicProfile,
} from "@renfy/core/profile";
import { buildProgressView, type ProgressSession, type ProgressView, type SessionKind } from "@renfy/core/progress";
import {
	answerCard,
	buildRecallCards,
	dueCards,
	dueCount,
	nextDueDay,
	pruneRecall,
	RECALL_DRILL_MINUTES,
	type RecallAnswer,
	type RecallCard,
} from "@renfy/core/recall";
import { flashcardRecallCards } from "@renfy/core/flashcards";
import { localDay } from "@renfy/core/study";
import { estimateMinutesByDay } from "@renfy/core/study-time";
import { buildWeekReview, cleanReflection, resolveWeekStart, type WeekReview } from "@renfy/core/week-review";
import {
	chatMessages,
	chats,
	learningLog,
	publicProfiles,
	recallCards,
	tracks,
	user,
	weekReflections,
	type Db,
} from "@renfy/db";
import { track } from "../lib/events.ts";
import { dayInZone, wallClockIso } from "../lib/time.ts";
import { ensureLearnerRows, loadLearner, logEntryOf, type LearnerState } from "./learner.ts";
import { loadGraph } from "./graph/store.ts";
import { showOf } from "./profile-show.ts";
import { noteParagraphs } from "@renfy/core/profile-note";

// ---------------------------------------------------------------- the learner's clock

/** Moves timestamps to the learner's wall clock for core, and back again for the client. */
export class Clock {
	private readonly back = new Map<string, string>();
	constructor(readonly timeZone: string) {}

	shift(at: string | Date): string {
		const real = (at instanceof Date ? at : new Date(at)).toISOString();
		const wall = wallClockIso(real, this.timeZone);
		this.back.set(wall, real);
		return wall;
	}

	shiftDate(at: Date): Date {
		return new Date(this.shift(at));
	}

	real(wall: string): string {
		return this.back.get(wall) ?? wall;
	}

	realOrNull(wall: string | null): string | null {
		return wall === null ? null : this.real(wall);
	}
}

function wallView(view: CourseView, clock: Clock): CourseView {
	return {
		...view,
		chapters: view.chapters.map((ch) => ({
			...ch,
			sections: ch.sections.map((s) => ({
				...s,
				...(s.doneAt ? { doneAt: clock.shift(s.doneAt) } : {}),
				...(s.takeawayAt ? { takeawayAt: clock.shift(s.takeawayAt) } : {}),
				sessions: s.sessions.map((c) => ({ ...c, updatedAt: clock.shift(c.updatedAt) })),
				practiceSessions: s.practiceSessions.map((c) => ({ ...c, updatedAt: clock.shift(c.updatedAt) })),
			})),
		})),
	};
}

// ---------------------------------------------------------------- what the learner did, day by day

const WINDOW_DAYS = 365;

export interface StudyContext {
	state: LearnerState;
	clock: Clock;
	/** The learner's now, on the wall clock (what core calls `now`). */
	nowWall: Date;
	/** Track views with timestamps on the wall clock. */
	courses: CourseView[];
	/** Log entries with `at` on the wall clock; `day` is the stored learner day. */
	log: LogEntry[];
	sessions: ProgressSession[];
	/** Learner actions per day. */
	activity: Map<string, number>;
	/** Real log entries by id. */
	logById: Map<string, LogEntry>;
	/** The earliest day anything happened, or null. */
	firstDay: string | null;
}

/** Everything the looking-back pages need, loaded once. */
export async function studyContext(db: Db, userId: string, now: Date): Promise<StudyContext> {
	const state = await loadLearner(db, userId, now);
	const clock = new Clock(state.user.timeZone);
	const courses = state.tracks.map((t) => wallView(t.view, clock));
	const log = state.log.map((e) => ({ ...e, at: clock.shift(e.at) }));
	const logById = new Map(state.log.map((e) => [e.id, e]));

	const cutoff = new Date(now.getTime() - WINDOW_DAYS * 86_400_000);
	const rows = await db
		.select({ chatId: chatMessages.chatId, role: chatMessages.role, createdAt: chatMessages.createdAt })
		.from(chatMessages)
		.innerJoin(chats, eq(chats.id, chatMessages.chatId))
		.where(and(eq(chats.userId, userId), gte(chatMessages.createdAt, cutoff)));
	const byChat = new Map<string, Array<{ role: string; timestamp: number }>>();
	for (const r of rows) {
		const list = byChat.get(r.chatId) ?? [];
		list.push({ role: r.role, timestamp: Date.parse(clock.shift(r.createdAt)) });
		byChat.set(r.chatId, list);
	}

	const activity = new Map<string, number>();
	const bump = (day: string) => activity.set(day, (activity.get(day) ?? 0) + 1);

	// Where each chat belongs, for its title in the timeline.
	const owner = new Map<string, { track: string; label: string }>();
	for (const t of state.tracks) {
		for (const s of t.definition.sections) {
			owner.set(`${t.row.id}:${s.id}`, { track: t.row.title, label: sectionLabel(s) });
		}
	}

	const sessions: ProgressSession[] = [];
	for (const c of state.chats) {
		if (c.updatedAt < cutoff) continue;
		const messages = byChat.get(c.id) ?? [];
		for (const m of messages) if (m.role === "user") bump(localDay(m.timestamp));
		const perDay = estimateMinutesByDay(messages);
		if (perDay.size === 0) continue;
		const lastLearner = new Map<string, number>();
		for (const m of messages) {
			if (m.role !== "user") continue;
			const day = localDay(m.timestamp);
			lastLearner.set(day, Math.max(lastLearner.get(day) ?? 0, m.timestamp));
		}
		// A free session with the practice tutor is practice too, not a lesson.
		const kind: SessionKind = c.purpose === "review" ? "review" : c.purpose === "workout" || c.agent === "practitioner" ? "practice" : "lesson";
		const found = c.trackId && c.sectionKey ? owner.get(`${c.trackId}:${c.sectionKey}`) : undefined;
		const days = [...perDay.entries()].map(([day, minutes]) => {
			// `at` is a wall-clock moment that Clock.shift() already registered, so the timeline can be put right again.
			return { day, minutes, at: lastLearner.get(day) ?? 0 };
		});
		sessions.push({ id: c.id, title: found?.label ?? c.title, kind, ...(found ? { trackTitle: found.track } : {}), days });
	}

	// Ticks, reviews and practice starts count as study days. Progress is already on the wall clock.
	for (const t of state.tracks) {
		for (const entry of Object.values(t.progress.sections)) {
			if (entry.doneAt) bump(localDay(entry.doneAt));
			for (const at of [...(entry.reviews ?? []), ...(entry.practices ?? [])]) bump(localDay(at));
		}
	}
	for (const e of state.log) bump(e.day);

	const days: string[] = state.log.map((e) => e.day);
	for (const v of courses) for (const ch of v.chapters) for (const s of ch.sections) if (s.doneAt) days.push(localDay(s.doneAt));
	for (const c of state.chats) days.push(dayInZone(c.createdAt, state.user.timeZone));
	const firstDay = days.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort()[0] ?? null;

	return { state, clock, nowWall: clock.shiftDate(now), courses, log, sessions, activity, logById, firstDay };
}

// ---------------------------------------------------------------- recall

function recallCardsOf(ctx: StudyContext): RecallCard[] {
	const items = buildNotebook({ courses: ctx.courses, log: ctx.log }).items;
	return [...buildRecallCards(items, ctx.state.recall, ctx.state.today), ...flashcardRecallCards(ctx.state.flashcards, ctx.state.recall, ctx.state.today)];
}

export function recallViewOf(ctx: StudyContext): RecallView {
	const cards = recallCardsOf(ctx);
	return { cards: dueCards(cards), dueCount: dueCount(cards), nextDue: nextDueDay(cards) };
}

export async function recallView(db: Db, userId: string, now: Date): Promise<RecallView> {
	return recallViewOf(await studyContext(db, userId, now));
}

/** Record one answer. Returns false when that takeaway is not there (any more). */
export async function answerRecall(db: Db, userId: string, key: string, answer: RecallAnswer, now: Date): Promise<boolean> {
	const ctx = await studyContext(db, userId, now);
	const cards = recallCardsOf(ctx);
	if (!cards.some((c) => c.key === key)) return false;
	const state = pruneRecall(ctx.state.recall, new Set(cards.map((c) => c.key)));
	const next = answerCard(state, cards, key, answer, ctx.state.today, now).cards.find((c) => c.key === key);
	if (!next) return false;
	await db
		.insert(recallCards)
		.values({ userId, cardKey: key, step: next.step, due: next.due, lastAt: now })
		.onConflictDoUpdate({ target: [recallCards.userId, recallCards.cardKey], set: { step: next.step, due: next.due, lastAt: now } });
	return true;
}

/** A finished drill counts as two minutes of study today: a learning-log entry. */
export async function finishRecall(db: Db, userId: string, answered: number, now: Date, platform: "web" | "ios" | "android" | "server" = "server"): Promise<void> {
	const state = await loadLearner(db, userId, now);
	await db.insert(learningLog).values({
		id: crypto.randomUUID(),
		userId,
		at: now,
		day: state.today,
		kind: "practice",
		what: `Recalled ${answered} ${answered === 1 ? "takeaway" : "takeaways"}`,
		minutes: RECALL_DRILL_MINUTES,
	});
	await track(db, { userId, name: "recall_completed", props: { answered }, platform });
}

// ---------------------------------------------------------------- notebook

function realItems(ctx: StudyContext, items: readonly NotebookItem[]): NotebookItem[] {
	return items.map((i) => ({ ...i, at: ctx.clock.realOrNull(i.at) }));
}

export async function notebookView(db: Db, userId: string, now: Date, f: { q?: string; track?: string } = {}): Promise<NotebookView> {
	const ctx = await studyContext(db, userId, now);
	const full = buildNotebook({ courses: ctx.courses, log: ctx.log });
	const items = filterNotebook(full.items, { query: f.q ?? "", trackId: f.track ?? null });
	// The track list stays whole so the filter chips do not vanish while searching.
	return { items: realItems(ctx, items), tracks: full.tracks };
}

export async function notebookMarkdown(db: Db, userId: string, now: Date): Promise<{ name: string; text: string }> {
	const ctx = await studyContext(db, userId, now);
	const view = buildNotebook({ courses: ctx.courses, log: ctx.log });
	const today = ctx.state.today;
	const out: string[] = ["# My Renfy notebook", "", `Saved on ${today}. ${view.items.length === 1 ? "1 takeaway" : `${view.items.length} takeaways`}.`, ""];
	if (view.items.length === 0) {
		out.push("Nothing written yet. Write one line when you finish something, and it shows up here.", "");
		return { name: `renfy-notebook-${today}.md`, text: out.join("\n") };
	}
	const line = (i: NotebookItem) => {
		const when = notebookDay(i.at);
		const text = i.text.replace(/\s*\n\s*/g, " ");
		return `- ${text} (${[i.source, when].filter(Boolean).join(", ")})`;
	};
	for (const t of view.tracks) out.push(`## ${t.title}`, ...view.items.filter((i) => i.trackId === t.id).map(line), "");
	const loose = view.items.filter((i) => !i.trackId);
	if (loose.length > 0) out.push("## Other study", ...loose.map(line), "");
	return { name: `renfy-notebook-${today}.md`, text: out.join("\n") };
}

// ---------------------------------------------------------------- progress

export function progressViewOf(ctx: StudyContext): ProgressView {
	const raw = buildProgressView({
		now: ctx.nowWall,
		weeklyHours: ctx.state.settings.weeklyHours,
		sessions: ctx.sessions,
		courses: ctx.courses,
		log: ctx.log,
		activity: ctx.activity,
	});
	return {
		...raw,
		tracks: raw.tracks.map((t) => ({
			...t,
			lastActivity: ctx.clock.realOrNull(t.lastActivity),
			summary: { ...t.summary, lastActive: ctx.clock.realOrNull(t.summary.lastActive) },
		})),
		timeline: raw.timeline.map((d) => ({
			...d,
			items: d.items.map((i) => {
				const { logEntry, ...rest } = i;
				const real = i.logId ? ctx.logById.get(i.logId) : undefined;
				return { ...rest, at: ctx.clock.real(i.at), ...(logEntry ? { logEntry: real ?? { ...logEntry, at: ctx.clock.real(logEntry.at) } } : {}) };
			}),
		})),
	};
}

export async function progressView(db: Db, userId: string, now: Date): Promise<ProgressView> {
	return progressViewOf(await studyContext(db, userId, now));
}

// ---------------------------------------------------------------- week

export const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function weekOf(ctx: StudyContext, of: string | null | undefined): WeekReview {
	const weekStart = resolveWeekStart(of, ctx.state.today);
	const raw = buildWeekReview({
		now: ctx.nowWall,
		of: weekStart,
		weeklyHours: ctx.state.settings.weeklyHours,
		sessions: ctx.sessions,
		courses: ctx.courses,
		log: ctx.log,
		activity: ctx.activity,
		reflection: ctx.state.reflections.get(weekStart) ?? "",
	});
	return { ...raw, takeaways: realItems(ctx, raw.takeaways) };
}

export async function weekView(db: Db, userId: string, now: Date, of?: string | null): Promise<WeekReview> {
	return weekOf(await studyContext(db, userId, now), of);
}

/** Save (or clear, when empty) the reflection for the week holding `week`; returns that week's review. */
export async function saveReflection(db: Db, userId: string, week: string, text: string, now: Date): Promise<WeekReview> {
	const ctx = await studyContext(db, userId, now);
	const weekStart = resolveWeekStart(week, ctx.state.today);
	const clean = cleanReflection(text);
	if (clean) {
		await db
			.insert(weekReflections)
			.values({ userId, week: weekStart, text: clean, updatedAt: now })
			.onConflictDoUpdate({ target: [weekReflections.userId, weekReflections.week], set: { text: clean, updatedAt: now } });
		ctx.state.reflections.set(weekStart, clean);
	} else {
		await db.delete(weekReflections).where(and(eq(weekReflections.userId, userId), eq(weekReflections.week, weekStart)));
		ctx.state.reflections.delete(weekStart);
	}
	return weekOf(ctx, weekStart);
}

// ---------------------------------------------------------------- learning log

export type LogResult = { ok: true; entry: LogEntry } | { ok: false; status: 400 | 404; error: string };

async function ownsTrack(db: Db, userId: string, trackId: string): Promise<boolean> {
	const [row] = await db.select({ id: tracks.id }).from(tracks).where(and(eq(tracks.id, trackId), eq(tracks.userId, userId))).limit(1);
	return row != null;
}

export async function addLogEntry(db: Db, userId: string, body: unknown, now: Date): Promise<LogResult> {
	const fields = parseLogInput(body, now);
	if ("error" in fields) return { ok: false, status: 400, error: fields.error };
	if (fields.trackId && !(await ownsTrack(db, userId, fields.trackId))) return { ok: false, status: 404, error: "That track is not there" };
	const state = await loadLearner(db, userId, now);
	const row = {
		id: crypto.randomUUID(),
		userId,
		at: now,
		day: dayInZone(now, state.user.timeZone),
		kind: fields.kind,
		what: fields.what,
		minutes: fields.minutes ?? null,
		trackId: fields.trackId ?? null,
		takeaway: fields.takeaway ?? null,
	};
	await db.insert(learningLog).values(row);
	return { ok: true, entry: logEntryOf({ ...row }) };
}

/** Change an entry. Fields left out stay as they were; an empty text clears a takeaway or track. */
export async function editLogEntry(db: Db, userId: string, id: string, body: Record<string, unknown>, now: Date): Promise<LogResult> {
	const [old] = await db.select().from(learningLog).where(and(eq(learningLog.id, id), eq(learningLog.userId, userId))).limit(1);
	if (!old) return { ok: false, status: 404, error: "That entry is not there" };
	const fields = parseLogInput(
		{ kind: old.kind, what: old.what, minutes: old.minutes, trackId: old.trackId, takeaway: old.takeaway, ...body },
		now,
	);
	if ("error" in fields) return { ok: false, status: 400, error: fields.error };
	if (fields.trackId && fields.trackId !== old.trackId && !(await ownsTrack(db, userId, fields.trackId))) {
		return { ok: false, status: 404, error: "That track is not there" };
	}
	const patch = { kind: fields.kind, what: fields.what, minutes: fields.minutes ?? null, trackId: fields.trackId ?? null, takeaway: fields.takeaway ?? null };
	await db.update(learningLog).set(patch).where(and(eq(learningLog.id, id), eq(learningLog.userId, userId)));
	return { ok: true, entry: logEntryOf({ ...old, ...patch }) };
}

export async function deleteLogEntry(db: Db, userId: string, id: string): Promise<boolean> {
	const gone = await db.delete(learningLog).where(and(eq(learningLog.id, id), eq(learningLog.userId, userId))).returning({ id: learningLog.id });
	return gone.length > 0;
}

// ---------------------------------------------------------------- profile

/** Words that must stay free for the app's own pages. */
export const RESERVED_HANDLES: ReadonlySet<string> = new Set([
	"api", "auth", "admin", "app", "today", "tracks", "chat", "recall", "notebook", "progress", "week", "profile", "settings", "welcome",
	"pricing", "sign-in", "sign-up", "u", "www", "help", "support", "about", "legal", "billing",
]);

export function profileSettingsOf(row: typeof publicProfiles.$inferSelect): ProfileSettings {
	return parseProfileSettings({
		name: row.displayName,
		bio: row.bio,
		public: row.isPublic,
		hide: row.hiddenBlocks,
		hiddenTracks: row.hiddenTrackIds,
		sharedTakeaways: row.sharedTakeaways,
		avatar: row.avatar,
		links: row.links,
		argumentId: row.argumentId,
		backdrop: row.backdrop,
		showNote: row.showNote,
	});
}

/** The learner's own copy of the note, or null when none is written (or what is stored cleans to nothing). */
function noteOfRow(row: typeof publicProfiles.$inferSelect): ProfilePage["note"] {
	const paragraphs = noteParagraphs(row.note);
	return paragraphs.length === 0 ? null : { paragraphs, at: row.noteAt ? row.noteAt.toISOString() : null, sessions: row.noteSessions };
}

/**
 * The key the learner's picture is drawn from. A row made before pictures existed has none: one is
 * made and saved the first time the profile is built, and kept after that. Safe when two requests race.
 */
async function ensureAvatar(db: Db, row: typeof publicProfiles.$inferSelect): Promise<typeof publicProfiles.$inferSelect> {
	if (row.avatar !== "") return row;
	const key = newAvatarKey();
	const [set] = await db
		.update(publicProfiles)
		.set({ avatar: key })
		.where(and(eq(publicProfiles.userId, row.userId), eq(publicProfiles.avatar, "")))
		.returning({ avatar: publicProfiles.avatar });
	if (set) return { ...row, avatar: set.avatar };
	const [fresh] = await db.select().from(publicProfiles).where(eq(publicProfiles.userId, row.userId)).limit(1);
	return fresh ?? { ...row, avatar: key };
}

export function profileViewOf(ctx: StudyContext): ProfileView {
	return buildProfile({ courses: ctx.courses, progress: progressViewOf(ctx), today: ctx.state.today, firstDay: ctx.firstDay });
}

export async function pageOf(db: Db, ctx: StudyContext, webOrigin: string): Promise<ProfilePage> {
	const row = await ensureAvatar(db, ctx.state.profile);
	const settings = profileSettingsOf(row);
	const view = profileViewOf(ctx);
	const { show, arguments: arguments_ } = await showOf(db, ctx, settings, view);
	const live = settings.public && settings.name !== "" && row.handle != null && !row.blocked;
	return {
		view,
		settings: { ...settings, handle: row.handle },
		show,
		arguments: arguments_,
		note: noteOfRow(row),
		preview: live ? show : null,
		url: live ? `${webOrigin}/u/${row.handle}` : null,
	};
}

export async function profilePage(db: Db, userId: string, now: Date, webOrigin: string): Promise<ProfilePage> {
	await ensureLearnerRows(db, userId, now);
	return pageOf(db, await studyContext(db, userId, now), webOrigin);
}

export type ProfileResult = { ok: true; page: ProfilePage } | { ok: false; status: 400 | 409; error: string };

function isUniqueViolation(err: unknown): boolean {
	for (let e = err as { code?: string; cause?: unknown } | undefined, depth = 0; e && depth < 4; e = e.cause as typeof e, depth++) {
		if (e.code === "23505") return true;
	}
	return false;
}

export async function updateProfile(
	db: Db,
	userId: string,
	body: ProfileBody,
	now: Date,
	webOrigin: string,
	platform: "web" | "ios" | "android" | "server" = "server",
): Promise<ProfileResult> {
	await ensureLearnerRows(db, userId, now);
	const ctx = await studyContext(db, userId, now);
	const row = ctx.state.profile;
	const view = profileViewOf(ctx);

	const handle = body.handle !== undefined ? body.handle : row.handle;
	if (body.handle) {
		if (RESERVED_HANDLES.has(body.handle)) return { ok: false, status: 409, error: "That address isn't available" };
		const [taken] = await db
			.select({ userId: publicProfiles.userId })
			.from(publicProfiles)
			.where(and(eq(publicProfiles.handle, body.handle), ne(publicProfiles.userId, userId)))
			.limit(1);
		if (taken) return { ok: false, status: 409, error: "That address isn't available" };
	}

	const merged = parseProfileSettings({
		name: body.displayName ?? row.displayName,
		bio: body.bio ?? row.bio,
		public: body.isPublic ?? row.isPublic,
		hide: body.hiddenBlocks ?? row.hiddenBlocks,
		hiddenTracks: body.hiddenTrackIds ?? row.hiddenTrackIds,
		sharedTakeaways: body.sharedTakeaways ?? row.sharedTakeaways,
		avatar: body.avatar ?? row.avatar,
		links: body.links ?? row.links,
		argumentId: body.argumentId !== undefined ? body.argumentId : row.argumentId,
		backdrop: body.backdrop ?? row.backdrop,
		showNote: body.showNote ?? row.showNote,
	});
	const ownTracks = new Set(ctx.state.tracks.map((t) => t.row.id));
	const takeawayIds = new Set(view.takeaways.map((t) => t.id));
	merged.hiddenTracks = merged.hiddenTracks.filter((id) => ownTracks.has(id));
	// The note may name the subject of a track that was hidden or shown after it was written: once the
	// set of hidden tracks changes, it stops being shown until the learner switches it on again.
	if (body.hiddenTrackIds !== undefined && body.showNote === undefined) {
		const before = new Set(row.hiddenTrackIds.filter((id) => ownTracks.has(id)));
		const changed = before.size !== merged.hiddenTracks.length || merged.hiddenTracks.some((id) => !before.has(id));
		if (changed) merged.showNote = false;
	}
	// There is nothing to show without a note.
	if (noteOfRow(row) === null) merged.showNote = false;
	merged.sharedTakeaways = merged.sharedTakeaways.filter((id) => takeawayIds.has(id));
	// The argument to show must be one of the learner's own chains.
	if (merged.argumentId !== null && body.argumentId !== undefined) {
		const chains = new Set((await loadGraph(db, userId)).chains.map((c) => c.id));
		if (!chains.has(merged.argumentId)) merged.argumentId = null;
	}

	const turningOn = merged.public && !row.isPublic;
	if (turningOn) {
		if (!merged.name) return { ok: false, status: 400, error: "Add a display name first" };
		if (!handle) return { ok: false, status: 400, error: "Choose an address first" };
	}
	// A page that can no longer hold (name or address removed) is switched off quietly.
	if (merged.public && (!merged.name || !handle)) merged.public = false;

	try {
		await db
			.update(publicProfiles)
			.set({
				handle: handle ?? null,
				displayName: merged.name,
				bio: merged.bio,
				isPublic: merged.public,
				hiddenBlocks: merged.hide as ProfileBlock[],
				hiddenTrackIds: merged.hiddenTracks,
				sharedTakeaways: merged.sharedTakeaways,
				avatar: merged.avatar,
				links: merged.links,
				argumentId: merged.argumentId,
				backdrop: merged.backdrop,
				showNote: merged.showNote,
				updatedAt: now,
			})
			.where(eq(publicProfiles.userId, userId));
	} catch (err) {
		if (isUniqueViolation(err)) return { ok: false, status: 409, error: "That address isn't available" };
		throw err;
	}
	if (turningOn && merged.public) await track(db, { userId, name: "profile_published", platform });

	const fresh = await studyContext(db, userId, now);
	return { ok: true, page: await pageOf(db, fresh, webOrigin) };
}

/**
 * What the public page for `handle` shows right now, or null when there is no
 * such page: unknown handle, private, nameless, blocked by an admin or banned.
 */
export async function publicProfileFor(db: Db, handle: string, now: Date): Promise<PublicProfile | null> {
	const [found] = await db
		.select({ profile: publicProfiles, banned: user.banned, banExpires: user.banExpires })
		.from(publicProfiles)
		.innerJoin(user, eq(user.id, publicProfiles.userId))
		.where(eq(publicProfiles.handle, handle.trim().toLowerCase()))
		.limit(1);
	if (!found) return null;
	const { profile } = found;
	if (!profile.isPublic || profile.blocked || !profile.displayName) return null;
	if (found.banned === true && (!found.banExpires || found.banExpires > now)) return null;
	const ctx = await studyContext(db, profile.userId, now);
	const settings = profileSettingsOf(await ensureAvatar(db, profile));
	return (await showOf(db, ctx, settings, profileViewOf(ctx))).show;
}
