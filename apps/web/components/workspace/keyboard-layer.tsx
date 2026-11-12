"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { actionFor, eventBinding, isTypingTarget, keyEventName, type KeyAction } from "@renfy/core/keyboard";
import { CheatSheet } from "./cheat-sheet";
import { useWorkspace } from "./use-workspace";

/**
 * The one window-level shortcut handler. It reads the learner's saved shortcuts, runs the few actions it can
 * (open settings, the cheat sheet) and tells the screen that owns every other action by a window event.
 * A screen that is not showing simply does not listen. A bare key never fires while the learner types.
 */
export function KeyboardLayer() {
	const router = useRouter();
	const prefs = useWorkspace();
	const [cheat, setCheat] = useState(false);
	const overrides = prefs?.keymap ?? {};
	const live = useRef({ overrides, router });
	live.current = { overrides, router };

	useEffect(() => {
		const onKey = (e: KeyboardEvent) => {
			if (e.defaultPrevented || e.isComposing) return;
			const action: KeyAction | undefined = actionFor(eventBinding(e), live.current.overrides);
			if (!action) return;
			if (isTypingTarget(e.target as HTMLElement | null) && !(e.metaKey || e.ctrlKey || e.altKey)) return;
			if (action === "open-settings") {
				e.preventDefault();
				live.current.router.push("/settings");
			} else if (action === "cheat-sheet") {
				e.preventDefault();
				setCheat(true);
			} else {
				// Claim the combination so the browser's own (find, bookmarks, downloads) does not open as well.
				e.preventDefault();
				window.dispatchEvent(new Event(keyEventName(action)));
			}
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, []);

	const close = useCallback(() => setCheat(false), []);
	return <CheatSheet open={cheat} onClose={close} overrides={overrides} />;
}
