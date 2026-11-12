/**
 * Sessions as the web and the phone show them: what to call one, and the
 * request that starts a free one. Shared so both say the same words.
 */
import type { ChatSummary, FreeSessionKind, StartChatBody } from "./contract.ts";

/** The most characters a topic may have (the server's limit). */
export const TOPIC_MAX = 500;

/** What a session is, in one word, for a list. A free session is teach or practice by who runs it. */
export function kindLabel(chat: Pick<ChatSummary, "purpose" | "agent">): string {
	if (chat.purpose === "lesson") return "Lesson";
	if (chat.purpose === "review") return "Review";
	if (chat.purpose === "workout") return "Practice set";
	return chat.agent === "practitioner" ? "Practice" : "Teach";
}

/** The request that starts a free session, or null while there is nothing to work on. */
export function freeSessionBody(kind: FreeSessionKind, topic: string): StartChatBody | null {
	const text = topic.trim().slice(0, TOPIC_MAX).trim();
	return text ? { purpose: "free", kind, topic: text } : null;
}

/** The tabs over the list of sessions, in the order they are shown. */
export const SESSION_FILTERS = ["teaching", "practice", "all"] as const;
export type SessionFilter = (typeof SESSION_FILTERS)[number];

/** Teaching is whatever the prober or teacher runs, practice is whatever the practitioner runs. */
export function filterSessions<T extends Pick<ChatSummary, "agent">>(sessions: readonly T[], filter: SessionFilter): T[] {
	if (filter === "all") return [...sessions];
	return sessions.filter((c) => (c.agent === "practitioner") === (filter === "practice"));
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** "just now", "5m ago", "3h ago", "1d ago", "2w ago", "3mo ago", "1y ago": how long ago a session was, rounding down. */
export function agoLabel(iso: string, now: Date): string {
	const ms = now.getTime() - new Date(iso).getTime();
	if (ms < MINUTE) return "just now";
	if (ms < HOUR) return `${Math.floor(ms / MINUTE)}m ago`;
	if (ms < DAY) return `${Math.floor(ms / HOUR)}h ago`;
	const days = Math.floor(ms / DAY);
	if (days < 7) return `${days}d ago`;
	if (days < 35) return `${Math.floor(days / 7)}w ago`;
	if (days < 365) return `${Math.floor(days / 30)}mo ago`;
	return `${Math.floor(days / 365)}y ago`;
}

/** What an empty list says: a search found nothing, there are no sessions at all, or this tab has none. */
export function sessionsEmptyLine(total: number, filter: SessionFilter, searching: boolean): string {
	if (searching) return "No sessions match.";
	if (total === 0) return "No sessions yet. Press + to start one.";
	return `No ${filter} sessions yet.`;
}
