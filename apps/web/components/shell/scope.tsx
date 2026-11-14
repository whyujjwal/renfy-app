"use client";

/**
 * The workspace's current track, shared by the top bar's switcher and both copies of the sidebar
 * (the desktop menu and the phone drawer), so they always agree.
 */
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useEndpoint } from "@renfy/client/react";
import type { CourseSummary } from "@renfy/core/course";
import { chatIdOfPath, readRemembered, resolveScope, writeRemembered, type Scope } from "@/lib/current-track";

export interface ScopeState {
	scope: Scope;
	/** The learner's tracks (not archived), in the order the tracks page lists them. */
	tracks: readonly CourseSummary[];
	/** The learner's archived tracks. */
	archived: readonly CourseSummary[];
	/** The current track's summary, when the scope is a track the learner has. */
	track: CourseSummary | null;
	/** False until the learner's tracks have loaded. */
	ready: boolean;
	/** Make a scope current (and remember it) without leaving the page. */
	choose: (scope: Scope) => void;
}

const NONE: ScopeState = { scope: { kind: "none" }, tracks: [], archived: [], track: null, ready: false, choose: () => {} };

const ScopeContext = createContext<ScopeState | null>(null);

export function ScopeProvider({ children }: { children: ReactNode }) {
	const pathname = usePathname();
	const tracks = useEndpoint("tracks");
	// The same list the sidebar shows, so the open session's track is usually known at once.
	const chats = useEndpoint("chats", { query: { limit: 100 } }, { placeholderData: (previous) => previous });
	const chatId = chatIdOfPath(pathname);
	// The open session itself, read from what the session page loaded (never fetched again here).
	const chat = useEndpoint("chat", { params: { id: chatId ?? "" } }, { enabled: false });
	const [remembered, setRemembered] = useState<Scope | null>(null);
	// A pick in the switcher (Other topics) holds on the page it was made on, and is cleared when the page changes.
	const [picked, setPicked] = useState<{ scope: Scope; path: string } | null>(null);

	useEffect(() => setRemembered(readRemembered()), []);

	const listed = chatId ? chats.data?.find((c) => c.id === chatId) : undefined;
	const chatTrackId = !chatId ? undefined : listed ? listed.trackId : chat.data && chat.data.id === chatId ? chat.data.trackId : undefined;
	const active = tracks.data?.active;
	const trackIds = active ? active.map((t) => t.id) : null;
	const knownTrackIds = tracks.data ? [...tracks.data.active, ...tracks.data.archived].map((t) => t.id) : null;
	const resolved = resolveScope({ pathname, chatTrackId, remembered, trackIds, knownTrackIds });
	const scope = picked && picked.path === pathname ? picked.scope : resolved;

	// A pick holds only on the page it was made on: moving to another page lets the rules decide again.
	useEffect(() => {
		setPicked((p) => (p && p.path !== pathname ? null : p));
	}, [pathname]);
	const key = scope.kind === "track" ? `track:${scope.id}` : scope.kind;

	// Remember where the learner is, so the next visit opens on the same track.
	useEffect(() => {
		if (scope.kind !== "none") writeRemembered(scope);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [key]);

	const choose = useCallback(
		(next: Scope) => {
			setPicked({ scope: next, path: pathname });
			// Only a track is remembered: Other topics holds on this page and the next page goes back to the track.
			if (next.kind === "track") setRemembered(next);
			writeRemembered(next);
		},
		[pathname],
	);

	const value = useMemo<ScopeState>(() => {
		const list = active ?? [];
		const all = [...list, ...(tracks.data?.archived ?? [])];
		const track = scope.kind === "track" ? (all.find((t) => t.id === scope.id) ?? null) : null;
		return { scope, tracks: list, archived: tracks.data?.archived ?? [], track, ready: active !== undefined, choose };
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [key, active, tracks.data?.archived, choose]);

	return <ScopeContext.Provider value={value}>{children}</ScopeContext.Provider>;
}

/** The current scope. Outside the app shell (a test, a lone component) it is "none". */
export function useScope(): ScopeState {
	return useContext(ScopeContext) ?? NONE;
}
