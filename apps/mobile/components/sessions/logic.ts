import type { ChatSummary } from "@renfy/core/contract";
import { agoLabel, filterSessions, kindLabel, sessionsEmptyLine, type SessionFilter } from "@renfy/core/sessions";

/** Which sessions the list shows: all of them, one track's, or the free ones that belong to no track. */
export type SessionScope = { kind: "all" } | { kind: "track"; id: string } | { kind: "free" };

export const ALL_SESSIONS: SessionScope = { kind: "all" };

/** The sessions that belong to a scope: a track's own, the free ones (no track), or all of them. */
export function inScope<T extends Pick<ChatSummary, "trackId">>(sessions: readonly T[], scope: SessionScope): T[] {
	if (scope.kind === "track") return sessions.filter((c) => c.trackId === scope.id);
	if (scope.kind === "free") return sessions.filter((c) => c.trackId === null);
	return [...sessions];
}

/** A scope as a string, for a chip's value. */
export function scopeKey(scope: SessionScope): string {
	return scope.kind === "track" ? `track:${scope.id}` : scope.kind;
}

export function scopeFromKey(key: string): SessionScope {
	if (key.startsWith("track:")) return { kind: "track", id: key.slice("track:".length) };
	return key === "free" ? { kind: "free" } : ALL_SESSIONS;
}

/**
 * The choices over the list: All, then each of the learner's tracks in their order, then Other topics.
 * A track the learner archived shows only while it still has sessions in the list, or while it is the
 * one picked (so a search that hides its sessions does not drop the choice).
 */
export function scopeOptions(
	tracks: { active: readonly { id: string; title: string }[]; archived: readonly { id: string; title: string }[] } | undefined,
	sessions: readonly Pick<ChatSummary, "trackId">[],
	picked?: string,
): Array<{ value: string; label: string }> {
	const used = new Set(sessions.map((c) => c.trackId).filter((id): id is string => id !== null));
	if (picked) used.add(picked);
	const shown = [...(tracks?.active ?? []), ...(tracks?.archived ?? []).filter((t) => used.has(t.id))];
	return [{ value: "all", label: "All" }, ...shown.map((t) => ({ value: `track:${t.id}`, label: t.title })), { value: "free", label: "Other topics" }];
}

/** The rows of the phone's session list: the scope and tab applied, each with what kind it is and how long ago. */
export function sessionRows(chats: readonly ChatSummary[], filter: SessionFilter, now: Date, scope: SessionScope = ALL_SESSIONS): Array<{ id: string; title: string; detail: string }> {
	return filterSessions(inScope(chats, scope), filter).map((c) => ({ id: c.id, title: c.title, detail: `${kindLabel(c)}, ${agoLabel(c.updatedAt, now)}` }));
}

/** What an empty list says: it names the track or Other topics when that scope has no sessions at all. */
export function emptyLine(chats: readonly ChatSummary[], filter: SessionFilter, scope: SessionScope, searching: boolean): string {
	const total = inScope(chats, scope).length;
	if (!searching && total === 0) {
		if (scope.kind === "track") return "No sessions in this track yet.";
		if (scope.kind === "free") return "No sessions on other topics yet.";
		return "No sessions yet. Press New session to start one.";
	}
	return sessionsEmptyLine(total, filter, searching);
}
