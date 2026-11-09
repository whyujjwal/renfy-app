"use client";
/**
 * The one way to open Settings from anywhere in the app: go to its page.
 * `open("ai")`, `open("ai", "DEEPGRAM_API_KEY")` to unfold one key row, or
 * `open()` for the first section. Old dialog names (keys, agent, general)
 * still work.
 *
 * A plain page navigation, not the app router: callers render in places the
 * router isn't mounted (the composer's server render, its tests), and these
 * are rare one-off jumps where a full load costs nothing.
 */
import { useCallback } from "react";
import { settingsHref } from "./settings-nav.ts";

export function useOpenSettings(): (section?: string, row?: string) => void {
	return useCallback((section?: string, row?: string) => {
		window.location.assign(settingsHref(section, row));
	}, []);
}
