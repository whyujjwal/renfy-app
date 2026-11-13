/**
 * Tracks, onboarding and the Today page: the work behind routes/tracks.ts,
 * routes/onboarding.ts and routes/today.ts.
 *
 * Days. The process runs with TZ=UTC while core's pure functions read days
 * from the host clock. For Today, every timestamp is shifted with
 * wallClockIso() so core sees the learner's wall clock; the real timestamps
 * are put back on the finished page (see `shiftedToday`). A learner in
 * Asia/Kolkata who finishes a section at 23:30 local therefore sees it on
 * their own day.
 */
import { randomBytes } from "node:crypto";
import { and, desc, eq, gte } from "drizzle-orm";
import { libraryEntries, libraryTrack } from "@renfy/content";
import type { OnboardingBody, ImportTrackBody } from "@renfy/core/contract";
import { libraryTrackViewOf, type LibraryEntry, type LibraryTrackView } from "@renfy/core/course-library";
import { summarizeCourse, uniqueCourseCode, type CourseSummary, type CourseView } from "@renfy/core/course";
import { buildNotebook } from "@renfy/core/notebook";
import { flashcardRecallCards } from "@renfy/core/flashcards";
import { buildRecallCards, dueCount } from "@renfy/core/recall";
import { localDay } from "@renfy/core/study";
import { estimateMinutesByDay } from "@renfy/core/study-time";
import { importToCourse, parseTrackList } from "@renfy/core/track-import";
import { buildTodayView, type TodaySession, type TodayView } from "@renfy/core/today";
import { todaySets, type TodaySets } from "@renfy/core/today-sets";
import { chatMessages, chats, events, learnerSettings, sectionProgress, tracks, user, type Db } from "@renfy/db";
import { track as trackEvent } from "../lib/events.ts";
import { isValidTimeZone, wallClockDate, wallClockIso } from "../lib/time.ts";
import { loadLearner, ensureLearnerRows, saveSectionUpdate, type LearnerState } from "./learner.ts";

// ---------------------------------------------------------------- the library

export function libraryList(): LibraryEntry[] {
	return libraryEntries();
}

/** What is in one curated track, or null when the id is not in the library. */
export function libraryContents(id: string): LibraryTrackView | null {
	const track = libraryTrack(id);
	return track ? libraryTrackViewOf(track) : null;
}

// ---------------------------------------------------------------- track lists

export function trackLists(state: LearnerState): { active: CourseSummary[]; archived: CourseSummary[] } {
	const active: CourseSummary[] = [];
	const archived: CourseSummary[] = [];
	for (const t of state.tracks) (t.view.archived ? archived : active).push(summarizeCourse(t.view));
	return { active, archived };
}

// ---------------------------------------------------------------- adding tracks

function newTrackId(prefix: string): string {
	// 4 base36 characters from random bytes.
	const n = randomBytes(4).readUInt32BE(0) % 36 ** 4;
	return `${prefix}-${n.toString(36).padStart(4, "0")}`;
}

async function existingCodes(db: Db, userId: string): Promise<string[]> {
	const rows = await db.select({ code: tracks.code }).from(tracks).where(eq(tracks.userId, userId));
	return rows.map((r) => r.code);
}

/** Add a ready-made track to the learner. Null when the library has no such track. */
export async function addLibraryTrack(db: Db, userId: string, libraryId: string, now: Date): Promise<string | null> {
	const template = libraryTrack(libraryId);
	if (!template) return null;
	const id = newTrackId(libraryId);
	const code = uniqueCourseCode(template.code, await existingCodes(db, userId));
	const definition = { ...structuredClone(template), id, code, origin: "library" as const, createdAt: now.toISOString() };
	await db.insert(tracks).values({
		id,
		userId,
		code,
		title: definition.title,
		origin: "library",
		libraryId,
		definition: definition as unknown as Record<string, unknown>,
		createdAt: now,
		updatedAt: now,
	});
	await trackEvent(db, { userId, name: "track_added", props: { libraryId, origin: "library" } });
	return id;
}

export type ImportResult = { ok: true; trackId: string } | { ok: false; error: string };

/** Make a track from a pasted list. Ticked items start done, with no date. */
export async function importTrackFromText(db: Db, userId: string, body: ImportTrackBody, now: Date): Promise<ImportResult> {
	const parsed = parseTrackList(body.text, body.kind);
	const count = parsed.units.reduce((n, u) => n + u.items.length, 0);
	if (count === 0) return { ok: false, error: "We could not find any items in that list" };
	const id = `imported-${randomBytes(4).readUInt32BE(0).toString(36).slice(0, 4).padStart(4, "0")}`;
	const title = (body.title?.trim() || "").slice(0, 200) || "Imported track";
	const { course, doneIds } = importToCourse(parsed, { title, kind: body.kind, id, existingCodes: await existingCodes(db, userId), now });
	await db.transaction(async (tx) => {
		await tx.insert(tracks).values({
			id,
			userId,
			code: course.code,
			title: course.title,
			origin: "imported",
			libraryId: null,
			definition: course as unknown as Record<string, unknown>,
			createdAt: now,
			updatedAt: now,
		});
		if (doneIds.length > 0) {
			await tx.insert(sectionProgress).values(doneIds.map((sectionKey) => ({ userId, trackId: id, sectionKey, done: true, doneAt: null, updatedAt: now })));
		}
	});
	await trackEvent(db, { userId, name: "track_added", props: { origin: "imported", items: count } });
	return { ok: true, trackId: id };
}

// ---------------------------------------------------------------- onboarding

export type OnboardResult = { ok: true; trackId: string } | { ok: false; status: 400 | 404; error: string };

export async function onboardLearner(db: Db, userId: string, body: OnboardingBody, now: Date): Promise<OnboardResult> {
	if (body.timeZone !== undefined && !isValidTimeZone(body.timeZone)) return { ok: false, status: 400, error: "That time zone is not recognised" };
	if (!libraryTrack(body.libraryId)) return { ok: false, status: 404, error: "That track is not in the library" };
	await ensureLearnerRows(db, userId, now);

	const [settings] = await db.select().from(learnerSettings).where(eq(learnerSettings.userId, userId)).limit(1);
	const already = settings?.onboardedAt != null;
	let trackId: string | null = null;
	if (already) {
		// Sending the form twice must not add the track twice.
		const [own] = await db
			.select({ id: tracks.id })
			.from(tracks)
			.where(and(eq(tracks.userId, userId), eq(tracks.libraryId, body.libraryId)))
			.limit(1);
		trackId = own?.id ?? null;
	}
	if (!trackId) trackId = await addLibraryTrack(db, userId, body.libraryId, now);
	if (!trackId) return { ok: false, status: 404, error: "That track is not in the library" };

	if (body.name !== undefined || body.timeZone !== undefined) {
		await db
			.update(user)
			.set({
				...(body.name ? { name: body.name } : {}),
				...(body.timeZone ? { timeZone: body.timeZone } : {}),
				updatedAt: now,
			})
			.where(eq(user.id, userId));
	}
	await db
		.update(learnerSettings)
		.set({ workoutMinutes: body.workoutMinutes, onboardedAt: settings?.onboardedAt ?? now, updatedAt: now })
		.where(eq(learnerSettings.userId, userId));
	if (!already) await trackEvent(db, { userId, name: "onboarding_completed", props: { libraryId: body.libraryId } });
	return { ok: true, trackId };
}

// ---------------------------------------------------------------- patch and delete

export async function patchTrackRow(
	db: Db,
	userId: string,
	trackId: string,
	patch: { title?: string; archived?: boolean },
	now: Date,
): Promise<boolean> {
	const [row] = await db.select().from(tracks).where(and(eq(tracks.id, trackId), eq(tracks.userId, userId))).limit(1);
	if (!row) return false;
	const set: Partial<typeof tracks.$inferInsert> = { updatedAt: now };
	if (patch.title !== undefined) {
		set.title = patch.title;
		set.definition = { ...row.definition, title: patch.title };
	}
	if (patch.archived !== undefined) set.archivedAt = patch.archived ? (row.archivedAt ?? now) : null;
	await db.update(tracks).set(set).where(eq(tracks.id, trackId));
	if (patch.archived) {
		// A put-away track cannot stay the focus.
		await db.update(learnerSettings).set({ focusTrackId: null, updatedAt: now }).where(and(eq(learnerSettings.userId, userId), eq(learnerSettings.focusTrackId, trackId)));
	}
	return true;
}

/** Delete a track with its progress and conversations. False when the learner has no such track. */
export async function deleteTrackRow(db: Db, userId: string, trackId: string, now: Date): Promise<boolean> {
	const [row] = await db.select({ id: tracks.id }).from(tracks).where(and(eq(tracks.id, trackId), eq(tracks.userId, userId))).limit(1);
	if (!row) return false;
	await db.transaction(async (tx) => {
		await tx.delete(chats).where(and(eq(chats.userId, userId), eq(chats.trackId, trackId)));
		await tx.update(learnerSettings).set({ focusTrackId: null, updatedAt: now }).where(and(eq(learnerSettings.userId, userId), eq(learnerSettings.focusTrackId, trackId)));
		await tx.delete(tracks).where(and(eq(tracks.id, trackId), eq(tracks.userId, userId)));
	});
	return true;
}

// ---------------------------------------------------------------- a section update

export interface SectionChange {
	done?: boolean;
	takeaway?: string;
}

/**
 * Tick, untick or write the takeaway of a section, record the analytics events,
 * and return the new track page (null when the track or section is not the learner's).
 */
export async function updateSectionFor(
	db: Db,
	userId: string,
	trackId: string,
	sectionKey: string,
	change: SectionChange,
	now: Date,
): Promise<CourseView | null> {
	const [before] = await db
		.select()
		.from(sectionProgress)
		.where(and(eq(sectionProgress.userId, userId), eq(sectionProgress.trackId, trackId), eq(sectionProgress.sectionKey, sectionKey)))
		.limit(1);
	const view = await saveSectionUpdate(db, userId, trackId, sectionKey, { ...(change.done !== undefined ? { done: change.done } : {}), ...(change.takeaway !== undefined ? { takeaway: change.takeaway } : {}) }, now);
	if (!view) return null;

	const finished = change.done === true && before?.done !== true;
	const text = change.takeaway?.trim();
	if (finished) await trackEvent(db, { userId, name: "section_finished", props: { trackId, sectionKey } });
	if (text && text !== (before?.takeaway ?? "")) await trackEvent(db, { userId, name: "takeaway_written", props: { trackId, sectionKey } });
	if (finished) await recordDayCompleted(db, userId, now);
	return view;
}

/** `day_completed` once per learner day: when nothing is left on Today's three sets. */
async function recordDayCompleted(db: Db, userId: string, now: Date): Promise<void> {
	try {
		const state = await loadLearner(db, userId, now);
		const page = await todayPage(db, state, now);
		if (!page.sets.allDone) return;
		const [last] = await db
			.select({ props: events.props })
			.from(events)
			.where(and(eq(events.userId, userId), eq(events.name, "day_completed")))
			.orderBy(desc(events.createdAt))
			.limit(1);
		if (last && (last.props as { day?: string }).day === state.today) return;
		await trackEvent(db, { userId, name: "day_completed", props: { day: state.today } });
	} catch (err) {
		console.error("[tracks] could not check whether the day is complete:", err instanceof Error ? err.message : err);
	}
}

// ---------------------------------------------------------------- Today

const ACTIVITY_WINDOW_DAYS = 365;
const QUESTION_TOOLS = new Set(["probe", "recall", "ask_user_question", "quiz", "explain"]);

export type TodayPage = TodayView & { sets: TodaySets; recallDue: number };

/** What the learner did and said, day by day, on the learner's own clock. */
async function studyActivity(db: Db, state: LearnerState, now: Date) {
	const tz = state.user.timeZone;
	const activity = new Map<string, number>();
	const minutes = new Map<string, number>();
	const bump = (day: string) => activity.set(day, (activity.get(day) ?? 0) + 1);

	const cutoff = new Date(now.getTime() - ACTIVITY_WINDOW_DAYS * 86_400_000);
	const rows = await db
		.select({ chatId: chatMessages.chatId, role: chatMessages.role, createdAt: chatMessages.createdAt })
		.from(chatMessages)
		.innerJoin(chats, eq(chats.id, chatMessages.chatId))
		.where(and(eq(chats.userId, state.user.id), gte(chatMessages.createdAt, cutoff)));

	const byChat = new Map<string, Array<{ role: string; timestamp: number }>>();
	for (const r of rows) {
		// Shifted so that core's host-clock days are the learner's days.
		const timestamp = Date.parse(wallClockIso(r.createdAt, tz));
		const list = byChat.get(r.chatId) ?? [];
		list.push({ role: r.role, timestamp });
		byChat.set(r.chatId, list);
		if (r.role === "user") bump(localDay(timestamp));
	}
	for (const messages of byChat.values()) {
		for (const [day, m] of estimateMinutesByDay(messages)) minutes.set(day, (minutes.get(day) ?? 0) + m);
	}

	for (const t of state.tracks) {
		// `progress` already holds shifted times.
		for (const entry of Object.values(t.progress.sections)) {
			if (entry.doneAt) bump(localDay(entry.doneAt));
			for (const at of [...(entry.reviews ?? []), ...(entry.practices ?? [])]) bump(localDay(at));
		}
	}
	for (const e of state.log) {
		bump(e.day);
		if (e.minutes) minutes.set(e.day, (minutes.get(e.day) ?? 0) + e.minutes);
	}
	return { activity, minutes, messageCounts: new Map([...byChat].map(([id, list]) => [id, list.length])) };
}

/** Does the chat end on a question or problem the learner has not answered yet? */
async function pendingOf(db: Db, chatId: string): Promise<{ pendingQuestion: boolean; pendingProblem: boolean }> {
	const [last] = await db
		.select({ role: chatMessages.role, content: chatMessages.content })
		.from(chatMessages)
		.where(eq(chatMessages.chatId, chatId))
		.orderBy(desc(chatMessages.seq))
		.limit(1);
	const none = { pendingQuestion: false, pendingProblem: false };
	if (!last || last.role !== "assistant" || !Array.isArray(last.content)) return none;
	let pendingQuestion = false;
	let pendingProblem = false;
	for (const block of last.content as Array<{ type?: string; name?: string }>) {
		if (block?.type !== "tool_use" || !block.name) continue;
		if (block.name === "problem") pendingProblem = true;
		else if (QUESTION_TOOLS.has(block.name)) pendingQuestion = true;
	}
	return { pendingQuestion, pendingProblem };
}

/** Rewrite every string that is a shifted timestamp back to the real one. */
function restore<T>(value: T, back: ReadonlyMap<string, string>): T {
	if (typeof value === "string") return (back.get(value) ?? value) as T;
	if (Array.isArray(value)) return value.map((v) => restore(v, back)) as T;
	if (value && typeof value === "object") {
		const out: Record<string, unknown> = {};
		for (const [k, v] of Object.entries(value)) out[k] = restore(v, back);
		return out as T;
	}
	return value;
}

/** The learner's tracks with every timestamp moved onto their wall clock. */
function shiftViews(state: LearnerState, shift: (iso: string) => string): CourseView[] {
	return state.tracks.map(({ view }) => {
		const memo = new Map<unknown, unknown>();
		const section = <S extends CourseView["chapters"][number]["sections"][number]>(s: S): S => {
			const hit = memo.get(s);
			if (hit) return hit as S;
			const copy: S = {
				...s,
				...(s.doneAt ? { doneAt: shift(s.doneAt) } : {}),
				...(s.takeawayAt ? { takeawayAt: shift(s.takeawayAt) } : {}),
				sessions: s.sessions.map((c) => ({ ...c, updatedAt: shift(c.updatedAt) })),
				practiceSessions: s.practiceSessions.map((c) => ({ ...c, updatedAt: shift(c.updatedAt) })),
			};
			memo.set(s, copy);
			return copy;
		};
		return {
			...view,
			next: view.next ? section(view.next) : null,
			dueReviews: view.dueReviews.map(section),
			chapters: view.chapters.map((c) => ({ ...c, sections: c.sections.map(section) })),
		};
	});
}

/** The Today page for a learner: the day's three sets, the week, what to continue, takeaways to recall. */
export async function todayPage(db: Db, state: LearnerState, now: Date): Promise<TodayPage> {
	const tz = state.user.timeZone;
	const back = new Map<string, string>();
	const shift = (iso: string) => {
		const shifted = wallClockIso(iso, tz);
		if (!back.has(shifted)) back.set(shifted, iso);
		return shifted;
	};
	const courses = shiftViews(state, shift);
	const { activity, minutes, messageCounts } = await studyActivity(db, state, now);

	const sessions: TodaySession[] = [];
	for (const c of state.chats) {
		const messageCount = messageCounts.get(c.id) ?? 0;
		if (messageCount === 0) continue;
		sessions.push({
			id: c.id,
			title: c.title,
			updatedAt: shift(c.updatedAt.toISOString()),
			// A session started with "Practise" from the sidebar has no track, but it is practice all the same.
			kind: c.agent === "practitioner" || c.purpose === "workout" || c.purpose === "review" ? "practice" : "teach",
			messageCount,
			pendingQuestion: false,
			pendingProblem: false,
		});
	}
	// Only the few sessions Today shows need to know whether they wait on the learner.
	const shown = [...sessions].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 6);
	await Promise.all(
		shown.map(async (s) => {
			Object.assign(s, await pendingOf(db, s.id));
		}),
	);

	const items = buildNotebook({ courses, log: state.log }).items;
	const recallDue = dueCount([...buildRecallCards(items, state.recall, state.today), ...flashcardRecallCards(state.flashcards, state.recall, state.today)]);

	const view = buildTodayView({
		now: wallClockDate(now, tz),
		sessions,
		activity,
		courses,
		study: {
			workoutMinutes: state.settings.workoutMinutes,
			reviews: state.settings.reviewsEnabled,
			focusCourseId: state.settings.focusTrackId,
			weeklyHours: state.settings.weeklyHours,
		},
		minutesByDay: minutes,
		recallDue,
	});
	const sets = todaySets(view);
	return restore({ ...view, sets, recallDue }, back);
}
