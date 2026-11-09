"use client";
/**
 * The one way to open Settings from anywhere in the app: go to its page.
 * `open("ai")`, `open("ai", "DEEPGRAM_API_KEY")` to unfold one key row, or
 * `open()` for the first section. Old dialog names (keys, agent, general)
 * still work.
 */
import { useCallback } from "react";
import { useRouter } from "next/navigation";
import { settingsHref } from "./settings-nav.ts";

export function useOpenSettings(): (section?: string, row?: string) => void {
	const router = useRouter();
	return useCallback((section?: string, row?: string) => router.push(settingsHref(section, row)), [router]);
}
