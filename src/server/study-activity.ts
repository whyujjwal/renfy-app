/**
 * What the learner did, day by day (Renfy): one walk over the chats and the
 * tracks' progress and the learning log, shared by the Today and Progress
 * pages. Activity = messages they sent, ticks, reviews and practice started,
 * and log entries. Minutes are the estimate in src/core/study-time.ts plus
 * the log's minutes. Sessions untouched for over a year are skipped.
 */
import { sectionIdFromTitle, sectionLabel, type CourseView } from "../core/course.ts";
import type { ChatSummary } from "../core/contracts/chat.ts";
import type { ProgressSession, SessionKind } from "../core/progress.ts";
import { localDay } from "../core/study.ts";
import { estimateMinutesByDay } from "../core/study-time.ts";
import { readCourseProgressFor } from "../store/courses.ts";
import { readLogEntries } from "../store/learning-log.ts";
import { stores } from "./stores.ts";

const WINDOW_DAYS = 365;
const REVIEW_PREFIX = "Review of ";

export interface StudyActivity {
	/** Learner actions per local day. */
	activity: Map<string, number>;
	/** Estimated minutes per local day (sessions plus log). */
	minutes: Map<string, number>;
	sessions: ProgressSession[];
}

/** What one chat contributes, worked out from its messages once per change. */
interface ChatStamps {
	updatedAt: string;
	/** Times of the learner's own messages (typed or answered). */
	learner: number[];
	/** Estimated minutes per local day. */
	perDay: Map<string, number>;
	/** The last learner message time per local day. */
	lastLearner: Map<string, number>;
}

const CACHE_KEY = "__renfyChatStamps";
function stampCache(): Map<string, ChatStamps> {
	const g = globalThis as Record<string, unknown>;
	return (g[CACHE_KEY] ??= new Map<string, ChatStamps>()) as Map<string, ChatStamps>;
}

/** A chat's stamps, read from disk only when its updatedAt differs from the cached one. */
function chatStamps(id: string, updatedAt: string): ChatStamps {
	const cache = stampCache();
	const cached = cache.get(id);
	if (cached && cached.updatedAt === updatedAt) return cached;
	const messages = (stores.chatStore.getChat(id)?.messages ?? []) as { role?: string; timestamp?: unknown }[];
	const learner: number[] = [];
	const lastLearner = new Map<string, number>();
	for (const m of messages) {
		if ((m.role === "user" || m.role === "toolResult") && typeof m.timestamp === "number") {
			learner.push(m.timestamp);
			const day = localDay(m.timestamp);
			lastLearner.set(day, Math.max(lastLearner.get(day) ?? 0, m.timestamp));
		}
	}
	const stamps: ChatStamps = { updatedAt, learner, perDay: estimateMinutesByDay(messages), lastLearner };
	cache.set(id, stamps);
	return stamps;
}

/** The chat listing is passed by callers that already made it, so a page lists once. */
export function collectStudyActivity(
	now: Date,
	courses: readonly CourseView[],
	chats: readonly ChatSummary[] = stores.chatStore.listChats(),
): StudyActivity {
	const activity = new Map<string, number>();
	const minutes = new Map<string, number>();
	const bump = (at: number | string) => {
		const day = localDay(at);
		activity.set(day, (activity.get(day) ?? 0) + 1);
	};

	const owner = new Map<string, { track: string; label: string }>();
	for (const course of courses) {
		for (const chapter of course.chapters) {
			for (const section of chapter.sections) {
				for (const s of [...section.sessions, ...section.practiceSessions]) owner.set(s.id, { track: course.title, label: sectionLabel(section) });
			}
		}
	}
	const reviewOwner = (title: string) => {
		if (!title.startsWith(REVIEW_PREFIX)) return undefined;
		for (const course of courses) {
			const id = sectionIdFromTitle(title.slice(REVIEW_PREFIX.length), course.code);
			const section = id ? course.chapters.flatMap((c) => c.sections).find((s) => s.id === id) : undefined;
			if (section) return { track: course.title, label: sectionLabel(section) };
		}
		return undefined;
	};

	const cutoff = now.getTime() - WINDOW_DAYS * 86_400_000;
	const sessions: ProgressSession[] = [];
	for (const summary of chats) {
		if (Date.parse(summary.updatedAt) < cutoff) continue;
		const { learner, perDay, lastLearner } = chatStamps(summary.id, summary.updatedAt);
		for (const t of learner) bump(t);
		if (perDay.size === 0) continue;
		const review = summary.kind === "practice" && summary.title.startsWith(REVIEW_PREFIX);
		const kind: SessionKind = review ? "review" : summary.kind === "practice" ? "practice" : "lesson";
		const found = owner.get(summary.id) ?? reviewOwner(summary.title);
		const days = [...perDay.entries()].map(([day, mins]) => {
			minutes.set(day, (minutes.get(day) ?? 0) + mins);
			return { day, minutes: mins, at: lastLearner.get(day) ?? 0 };
		});
		sessions.push({ id: summary.id, title: found?.label ?? summary.title, kind, ...(found ? { trackTitle: found.track } : {}), days });
	}

	for (const course of courses) {
		for (const entry of Object.values(readCourseProgressFor(course.id).sections)) {
			if (entry.doneAt) bump(entry.doneAt);
			for (const at of [...(entry.reviews ?? []), ...(entry.practices ?? [])]) bump(at);
		}
	}
	for (const e of readLogEntries()) {
		bump(e.at);
		if (e.minutes) minutes.set(e.day, (minutes.get(e.day) ?? 0) + e.minutes);
	}
	return { activity, minutes, sessions };
}
