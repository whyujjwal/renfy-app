/**
 * THE loader every learning route uses. It turns the learner's rows into the
 * shapes @renfy/core works on (CourseProgress, CourseView ...) and applies
 * section updates back to the rows.
 *
 * Days. The process runs with TZ=UTC and core's localDay() uses the host zone.
 * So before core sees a timestamp, it is shifted with wallClockIso() so that
 * its UTC date and time read as the learner's wall clock; core then computes
 * the learner's local day. The real timestamps are put back on the finished
 * views (doneAt, takeawayAt). `today` always comes from learnerToday().
 */
import { and, desc, eq, inArray } from "drizzle-orm";
import {
	applyCourseUpdate,
	buildCourseView,
	parseCourseDefinition,
	TAKEAWAY_MAX,
	type CourseChatRef,
	type CourseDefinition,
	type CourseProgress,
	type CourseUpdate,
	type CourseView,
	type SectionProgress,
} from "@renfy/core/course";
import type { StudySettingsDto } from "@renfy/core/contract";
import type { LogEntry, LogKind } from "@renfy/core/learning-log";
import type { Flashcard } from "@renfy/core/flashcards";
import type { RecallState } from "@renfy/core/recall";
import type { ReviewResult } from "@renfy/core/study";
import {
	chats,
	learnerSettings,
	flashcards,
	learningLog,
	publicProfiles,
	recallCards,
	sectionProgress,
	sectionReviews,
	subscriptions,
	tracks,
	user,
	weekReflections,
	type Db,
	type PublicProfileRow,
	type Track,
} from "@renfy/db";
import { dayInZone, isValidTimeZone, learnerToday, wallClockIso } from "../lib/time.ts";

export type ChatSummaryRow = {
	id: string;
	trackId: string | null;
	sectionKey: string | null;
	purpose: string;
	agent: string;
	title: string;
	running: boolean;
	lastLearnerAt: Date | null;
	createdAt: Date;
	updatedAt: Date;
};

export interface LearnerState {
	user: { id: string; name: string; email: string; timeZone: string };
	/** The learner's calendar day right now, YYYY-MM-DD. */
	today: string;
	settings: StudySettingsDto;
	tracks: Array<{ row: Track; definition: CourseDefinition; progress: CourseProgress; view: CourseView }>;
	chats: ChatSummaryRow[];
	log: LogEntry[];
	recall: RecallState;
	/** Built-in plugin: the learner's flashcards. They are Recall cards too. */
	flashcards: Flashcard[];
	/** week (Monday, YYYY-MM-DD) -> text */
	reflections: Map<string, string>;
	profile: PublicProfileRow;
}

// ---------------------------------------------------------------- rows every learner has

/** Create the settings, profile and plan rows a learner needs. Safe to call again. */
export async function ensureLearnerRows(db: Db, userId: string, now: Date): Promise<void> {
	await db.insert(learnerSettings).values({ userId }).onConflictDoNothing();
	await db.insert(publicProfiles).values({ userId }).onConflictDoNothing();
	await db.insert(subscriptions).values({ userId, plan: "trial", status: "trialing", startedAt: now }).onConflictDoNothing();
}

export function settingsDto(row: typeof learnerSettings.$inferSelect | undefined): StudySettingsDto {
	return {
		workoutMinutes: (row?.workoutMinutes ?? 30) as StudySettingsDto["workoutMinutes"],
		weeklyHours: (row?.weeklyHours ?? 5) as StudySettingsDto["weeklyHours"],
		reviewsEnabled: row?.reviewsEnabled ?? true,
		focusTrackId: row?.focusTrackId ?? null,
		theme: (row?.theme ?? "system") as StudySettingsDto["theme"],
	};
}

// ---------------------------------------------------------------- rows -> core progress

type ProgressRow = typeof sectionProgress.$inferSelect;
type ReviewRow = typeof sectionReviews.$inferSelect;

interface TrackRows {
	progress: ProgressRow[];
	reviews: ReviewRow[];
	chats: ChatSummaryRow[];
}

/** The real doneAt / takeawayAt per section, to restore after core has run. */
type RealTimes = Map<string, { doneAt?: string; takeawayAt?: string }>;

function definitionOf(row: Track): CourseDefinition | null {
	try {
		// The row id is the track's id everywhere in the API; the stored definition keeps the template's.
		return parseCourseDefinition({ ...row.definition, id: row.id, code: row.code, title: row.title, archived: row.archivedAt ? true : undefined });
	} catch (err) {
		console.error(`[learner] track ${row.id} has an unreadable definition:`, err instanceof Error ? err.message : err);
		return null;
	}
}

function progressOf(rows: TrackRows, tz: string): { progress: CourseProgress; real: RealTimes } {
	const sections: Record<string, SectionProgress> = {};
	const real: RealTimes = new Map();
	const entry = (key: string) => (sections[key] ??= {});

	for (const p of rows.progress) {
		const e = entry(p.sectionKey);
		const r: { doneAt?: string; takeawayAt?: string } = {};
		if (p.done) {
			e.done = true;
			if (p.doneAt) {
				e.doneAt = wallClockIso(p.doneAt, tz);
				r.doneAt = p.doneAt.toISOString();
			}
		}
		if (p.takeaway) {
			e.takeaway = p.takeaway;
			if (p.takeawayAt) {
				e.takeawayAt = wallClockIso(p.takeawayAt, tz);
				r.takeawayAt = p.takeawayAt.toISOString();
			}
		}
		real.set(p.sectionKey, r);
	}

	const byTime = <T extends { createdAt: Date }>(a: T, b: T) => a.createdAt.getTime() - b.createdAt.getTime();
	for (const c of [...rows.chats].sort(byTime)) {
		if (!c.trackId || !c.sectionKey) continue;
		if (c.purpose === "lesson") {
			const e = entry(c.sectionKey);
			e.chatIds = [...(e.chatIds ?? []), c.id];
		} else if (c.purpose === "workout") {
			const e = entry(c.sectionKey);
			e.practiceChatIds = [...(e.practiceChatIds ?? []), c.id];
			e.practices = [...(e.practices ?? []), wallClockIso(c.createdAt, tz)];
		}
	}

	for (const r of [...rows.reviews].sort((a, b) => a.startedAt.getTime() - b.startedAt.getTime())) {
		const e = entry(r.sectionKey);
		const result: NonNullable<ReviewResult> = {};
		if (r.sure === 1 || r.sure === 2 || r.sure === 3) result.sure = r.sure;
		if (r.verdict === "got" || r.verdict === "shaky" || r.verdict === "lost") result.verdict = r.verdict;
		if (r.note) result.note = r.note;
		if (r.early) result.early = true;
		e.reviews = [...(e.reviews ?? []), wallClockIso(r.startedAt, tz)];
		e.reviewChatIds = [...(e.reviewChatIds ?? []), r.chatId ?? r.id];
		e.reviewResults = [...(e.reviewResults ?? []), result];
	}
	return { progress: { version: 1, sections }, real };
}

function chatRefs(chatRows: ChatSummaryRow[]): CourseChatRef[] {
	const refs: CourseChatRef[] = [];
	for (const c of chatRows) {
		if (c.purpose === "lesson") refs.push({ id: c.id, title: c.title, updatedAt: c.updatedAt.toISOString(), kind: "teach" });
		else if (c.purpose === "workout") refs.push({ id: c.id, title: c.title, updatedAt: c.updatedAt.toISOString(), kind: "practice" });
	}
	return refs;
}

function viewOf(def: CourseDefinition, rows: TrackRows, tz: string, today: string): { progress: CourseProgress; view: CourseView } {
	const { progress, real } = progressOf(rows, tz);
	const view = buildCourseView(def, progress, chatRefs(rows.chats), today);
	// Core saw shifted clocks; give the client the real moments back.
	for (const chapter of view.chapters) {
		for (const s of chapter.sections) {
			const r = real.get(s.id);
			if (s.doneAt) {
				if (r?.doneAt) s.doneAt = r.doneAt;
				else delete s.doneAt;
			}
			if (s.takeawayAt) {
				if (r?.takeawayAt) s.takeawayAt = r.takeawayAt;
				else delete s.takeawayAt;
			}
		}
	}
	return { progress, view };
}

const chatColumns = {
	id: chats.id,
	trackId: chats.trackId,
	sectionKey: chats.sectionKey,
	purpose: chats.purpose,
	agent: chats.agent,
	title: chats.title,
	running: chats.running,
	lastLearnerAt: chats.lastLearnerAt,
	createdAt: chats.createdAt,
	updatedAt: chats.updatedAt,
};

async function timeZoneOf(db: Db, userId: string): Promise<{ row: typeof user.$inferSelect; tz: string } | null> {
	const [row] = await db.select().from(user).where(eq(user.id, userId)).limit(1);
	if (!row) return null;
	return { row, tz: isValidTimeZone(row.timeZone) ? row.timeZone : "UTC" };
}

// ---------------------------------------------------------------- the loader

export function flashcardOf(r: typeof flashcards.$inferSelect): Flashcard {
	return { id: r.id, front: r.front, back: r.back, source: r.source, day: r.day, createdAt: r.createdAt.toISOString() };
}

/** Everything the learning pages need about one learner, as of `now`. */
export async function loadLearner(db: Db, userId: string, now: Date): Promise<LearnerState> {
	const who = await timeZoneOf(db, userId);
	if (!who) throw new Error(`no learner ${userId}`);
	const { row: u, tz } = who;
	const today = learnerToday(tz, now);

	const [settingsRow, trackRows, progressRows, reviewRows, chatRows, logRows, recallRows, reflectionRows, profileRows, cardRows] = await Promise.all([
		db.select().from(learnerSettings).where(eq(learnerSettings.userId, userId)).limit(1),
		db.select().from(tracks).where(eq(tracks.userId, userId)).orderBy(tracks.createdAt),
		db.select().from(sectionProgress).where(eq(sectionProgress.userId, userId)),
		db.select().from(sectionReviews).where(eq(sectionReviews.userId, userId)),
		db.select(chatColumns).from(chats).where(eq(chats.userId, userId)).orderBy(desc(chats.updatedAt)).limit(2000),
		db.select().from(learningLog).where(eq(learningLog.userId, userId)).orderBy(desc(learningLog.at)),
		db.select().from(recallCards).where(eq(recallCards.userId, userId)),
		db.select().from(weekReflections).where(eq(weekReflections.userId, userId)),
		db.select().from(publicProfiles).where(eq(publicProfiles.userId, userId)).limit(1),
		db.select().from(flashcards).where(eq(flashcards.userId, userId)).orderBy(desc(flashcards.createdAt)),
	]);

	const trackStates: LearnerState["tracks"] = [];
	for (const row of trackRows) {
		const definition = definitionOf(row);
		if (!definition) continue;
		const rows: TrackRows = {
			progress: progressRows.filter((p) => p.trackId === row.id),
			reviews: reviewRows.filter((r) => r.trackId === row.id),
			chats: chatRows.filter((c) => c.trackId === row.id),
		};
		const { progress, view } = viewOf(definition, rows, tz, today);
		trackStates.push({ row, definition, progress, view });
	}

	return {
		user: { id: u.id, name: u.name, email: u.email, timeZone: tz },
		today,
		settings: settingsDto(settingsRow[0]),
		tracks: trackStates,
		chats: chatRows,
		log: logRows.map(logEntryOf),
		recall: { cards: recallRows.map((r) => ({ key: r.cardKey, step: r.step, due: r.due, lastAt: r.lastAt.toISOString() })) },
		flashcards: cardRows.map(flashcardOf),
		reflections: new Map(reflectionRows.map((r) => [r.week, r.text])),
		profile: profileRows[0] ?? {
			userId,
			handle: null,
			displayName: "",
			bio: "",
			isPublic: false,
			hiddenBlocks: [],
			hiddenTrackIds: [],
			sharedTakeaways: [],
			blocked: false,
			avatar: "",
			links: [],
			argumentId: null,
			backdrop: "plain",
			note: "",
			noteAt: null,
			noteSessions: 0,
			showNote: false,
			updatedAt: now,
		},
	};
}

export function logEntryOf(r: typeof learningLog.$inferSelect): LogEntry {
	return {
		id: r.id,
		at: r.at.toISOString(),
		day: r.day,
		kind: r.kind as LogKind,
		what: r.what,
		...(r.minutes != null ? { minutes: r.minutes } : {}),
		...(r.trackId ? { trackId: r.trackId } : {}),
		...(r.takeaway ? { takeaway: r.takeaway } : {}),
	};
}

/** One track's page, or null when the learner has no such track (another learner's id is just "no such track"). */
export async function courseViewFor(db: Db, userId: string, trackId: string, now: Date): Promise<CourseView | null> {
	const who = await timeZoneOf(db, userId);
	if (!who) return null;
	const [row] = await db.select().from(tracks).where(and(eq(tracks.id, trackId), eq(tracks.userId, userId))).limit(1);
	if (!row) return null;
	const definition = definitionOf(row);
	if (!definition) return null;
	const [progress, reviews, chatRows] = await Promise.all([
		db.select().from(sectionProgress).where(and(eq(sectionProgress.trackId, trackId), eq(sectionProgress.userId, userId))),
		db.select().from(sectionReviews).where(and(eq(sectionReviews.trackId, trackId), eq(sectionReviews.userId, userId))),
		db.select(chatColumns).from(chats).where(and(eq(chats.trackId, trackId), eq(chats.userId, userId))),
	]);
	return viewOf(definition, { progress, reviews, chats: chatRows }, who.tz, learnerToday(who.tz, now)).view;
}

// ---------------------------------------------------------------- writing a section

/**
 * Apply a section update with core's applyCourseUpdate rules and return the new track view,
 * or null when the learner has no such track or the track has no such section.
 *
 *   done: true   ticks (keeps the first tick's time); done: false unticks and deletes its reviews
 *   takeaway     trimmed to 500 characters; empty clears it
 *   reviewChatId records a review started in that chat (sure / early as core decides)
 *
 * chatId and practiceChatId are not stored here: lessons and workouts are linked
 * through the chat's own trackId and sectionKey.
 */
export async function saveSectionUpdate(
	db: Db,
	userId: string,
	trackId: string,
	sectionKey: string,
	update: Omit<CourseUpdate, "sectionId"> & { sectionId?: string },
	now: Date,
): Promise<CourseView | null> {
	const who = await timeZoneOf(db, userId);
	if (!who) return null;
	const [row] = await db.select().from(tracks).where(and(eq(tracks.id, trackId), eq(tracks.userId, userId))).limit(1);
	if (!row) return null;
	const definition = definitionOf(row);
	if (!definition || !definition.sections.some((s) => s.id === sectionKey)) return null;
	const tz = who.tz;

	await db.transaction(async (tx) => {
		const [existing] = await tx
			.select()
			.from(sectionProgress)
			.where(and(eq(sectionProgress.trackId, trackId), eq(sectionProgress.sectionKey, sectionKey)))
			.limit(1);

		const next = {
			done: existing?.done ?? false,
			doneAt: existing?.doneAt ?? null,
			takeaway: existing?.takeaway ?? null,
			takeawayAt: existing?.takeawayAt ?? null,
		};
		if (update.done === true) {
			// Same as core: a first tick takes the time now; an undated tick (imported) gets one when ticked again.
			next.doneAt = existing?.done ? (existing.doneAt ?? now) : now;
			next.done = true;
		} else if (update.done === false) {
			next.done = false;
			next.doneAt = null;
			await tx
				.delete(sectionReviews)
				.where(and(eq(sectionReviews.userId, userId), eq(sectionReviews.trackId, trackId), eq(sectionReviews.sectionKey, sectionKey)));
		}
		if (update.takeaway !== undefined) {
			const text = update.takeaway.trim().slice(0, TAKEAWAY_MAX);
			next.takeaway = text || null;
			next.takeawayAt = text ? now : null;
		}

		if (update.reviewChatId && next.done) {
			const reviewRows = await tx
				.select()
				.from(sectionReviews)
				.where(and(eq(sectionReviews.userId, userId), eq(sectionReviews.trackId, trackId), eq(sectionReviews.sectionKey, sectionKey)));
			if (!reviewRows.some((r) => r.chatId === update.reviewChatId)) {
				// Let core decide whether this review is early, on the learner's clock.
				const before = progressOf(
					{
						progress: [{ userId, trackId, sectionKey, done: true, doneAt: next.doneAt, takeaway: next.takeaway, takeawayAt: next.takeawayAt, updatedAt: now }],
						reviews: reviewRows,
						chats: [],
					},
					tz,
				).progress;
				const after = applyCourseUpdate(
					before,
					{ sectionId: sectionKey, reviewChatId: update.reviewChatId, ...(update.reviewSure ? { reviewSure: update.reviewSure } : {}) },
					new Date(wallClockIso(now, tz)),
				);
				const result = after.sections[sectionKey]?.reviewResults?.at(-1) ?? null;
				await tx.insert(sectionReviews).values({
					id: crypto.randomUUID(),
					userId,
					trackId,
					sectionKey,
					chatId: update.reviewChatId,
					startedAt: now,
					sure: result?.sure ?? null,
					early: result?.early === true,
				});
			}
		}

		await tx
			.insert(sectionProgress)
			.values({ userId, trackId, sectionKey, ...next, updatedAt: now })
			.onConflictDoUpdate({ target: [sectionProgress.trackId, sectionProgress.sectionKey], set: { ...next, updatedAt: now } });
		await tx.update(tracks).set({ updatedAt: now }).where(eq(tracks.id, trackId));
	});

	return courseViewFor(db, userId, trackId, now);
}

/** The learner's local day for a timestamp, for rows written to the log. */
export async function learnerDay(db: Db, userId: string, at: Date): Promise<string> {
	const who = await timeZoneOf(db, userId);
	return dayInZone(at, who?.tz ?? "UTC");
}

/** Ids of the learner's own tracks among `ids` (used to refuse another learner's ids). */
export async function ownTrackIds(db: Db, userId: string, ids: string[]): Promise<Set<string>> {
	if (ids.length === 0) return new Set();
	const rows = await db.select({ id: tracks.id }).from(tracks).where(and(eq(tracks.userId, userId), inArray(tracks.id, ids)));
	return new Set(rows.map((r) => r.id));
}
