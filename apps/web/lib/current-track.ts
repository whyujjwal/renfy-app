/**
 * Which track the workspace is on: the top bar's switcher and the sidebar both show it. Pure, apart
 * from the two storage helpers, which never throw (storage can be blocked).
 */

export type Scope = { kind: "track"; id: string } | { kind: "free" } | { kind: "none" };

export const SCOPE_KEY = "renfy.scope";

/** Paths under /tracks that are not a track. */
const NOT_A_TRACK = new Set(["new", "import", "community", "curated"]);
const TRACK_PAGES = new Set(["curriculum", "library"]);

/** The track a path belongs to: /tracks/<id>, /tracks/<id>/curriculum or /tracks/<id>/library. */
export function trackIdOfPath(pathname: string): string | null {
	const parts = pathname.split("/").filter(Boolean);
	if (parts[0] !== "tracks" || !parts[1] || NOT_A_TRACK.has(parts[1])) return null;
	if (parts.length > 3 || (parts.length === 3 && !TRACK_PAGES.has(parts[2]!))) return null;
	try {
		return decodeURIComponent(parts[1]);
	} catch {
		return parts[1];
	}
}

/** The session a path opens, if it is /chat/<id>. */
export function chatIdOfPath(pathname: string): string | null {
	const parts = pathname.split("/").filter(Boolean);
	return parts[0] === "chat" && parts[1] ? parts[1] : null;
}

export interface ScopeInput {
	pathname: string;
	/** On /chat/<id>: the open session's track (null for a free session); undefined while it is not known. */
	chatTrackId?: string | null;
	/** The scope remembered from last time, if any. */
	remembered: Scope | null;
	/** The learner's tracks, or null while they are loading (a remembered track is then trusted). */
	trackIds: readonly string[] | null;
	/** Every track the learner has, archived ones too, for the open session's track; defaults to `trackIds`. */
	knownTrackIds?: readonly string[] | null;
}

/**
 * In order: the track the page belongs to; the open session's track (Other topics when it has none, or
 * one the learner no longer has); the remembered track while it is still one of the learner's; the
 * first track; otherwise none. Other topics is never remembered: it holds only while you are on it, so
 * Browse all tracks, Plan a track and every other page go back to your track.
 */
export function resolveScope({ pathname, chatTrackId, remembered, trackIds, knownTrackIds = trackIds }: ScopeInput): Scope {
	const fromPath = trackIdOfPath(pathname);
	if (fromPath) return { kind: "track", id: fromPath };
	if (chatIdOfPath(pathname) && chatTrackId !== undefined) {
		// A session on a track the learner no longer has belongs with the free ones.
		const known = chatTrackId !== null && (knownTrackIds === null || knownTrackIds.includes(chatTrackId));
		return known ? { kind: "track", id: chatTrackId } : { kind: "free" };
	}
	if (remembered?.kind === "track" && (trackIds === null || trackIds.includes(remembered.id))) return remembered;
	const first = trackIds?.[0];
	return first ? { kind: "track", id: first } : { kind: "none" };
}

export function sameScope(a: Scope, b: Scope): boolean {
	return a.kind === b.kind && (a.kind !== "track" || a.id === (b as { id: string }).id);
}

function serialize(scope: Scope): string | null {
	if (scope.kind === "track") return `track:${scope.id}`;
	return null;
}

export function parseScope(raw: string | null | undefined): Scope | null {
	if (raw?.startsWith("track:") && raw.length > "track:".length) return { kind: "track", id: raw.slice("track:".length) };
	return null;
}

function storageOf(storage?: Pick<Storage, "getItem" | "setItem">): Pick<Storage, "getItem" | "setItem"> | null {
	if (storage) return storage;
	try {
		return typeof window === "undefined" ? null : window.localStorage;
	} catch {
		return null;
	}
}

/** The remembered scope, or null when there is none or storage is blocked. */
export function readRemembered(storage?: Pick<Storage, "getItem" | "setItem">): Scope | null {
	try {
		return parseScope(storageOf(storage)?.getItem(SCOPE_KEY));
	} catch {
		return null;
	}
}

/** Remembers a track; quietly does nothing when storage is blocked. Other topics and "none" are never remembered. */
export function writeRemembered(scope: Scope, storage?: Pick<Storage, "getItem" | "setItem">): void {
	const value = serialize(scope);
	if (!value) return;
	try {
		storageOf(storage)?.setItem(SCOPE_KEY, value);
	} catch {
		// Storage is blocked: the app works without it.
	}
}
