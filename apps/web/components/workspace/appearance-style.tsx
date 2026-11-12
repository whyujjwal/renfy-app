"use client";

import { useEffect } from "react";
import { appearanceCss } from "@renfy/core/appearance";
import { useWorkspace } from "./use-workspace";

const ID = "renfy-appearance";

/** Applies the learner's saved appearance: one <style> element, gone again when everything is the default. */
export function AppearanceStyle() {
	const prefs = useWorkspace();
	const appearance = prefs?.appearance;
	useEffect(() => {
		if (!appearance) return;
		const css = appearanceCss(appearance);
		let el = document.getElementById(ID) as HTMLStyleElement | null;
		if (!css) {
			el?.remove();
			return;
		}
		if (!el) {
			el = document.createElement("style");
			el.id = ID;
			document.head.appendChild(el);
		}
		el.textContent = css;

		// An imported theme brings its own light or dark. The app's own theme setting runs later and would
		// undo it, so watch the class and put it back.
		const mode = appearance.customTheme?.mode;
		if (!mode) return;
		const root = document.documentElement;
		const apply = () => {
			if (root.classList.contains(mode) && !root.classList.contains(mode === "dark" ? "light" : "dark")) return;
			root.classList.remove("light", "dark");
			root.classList.add(mode);
		};
		apply();
		const watch = new MutationObserver(apply);
		watch.observe(root, { attributes: true, attributeFilter: ["class"] });
		return () => watch.disconnect();
	}, [appearance]);
	useEffect(() => () => void document.getElementById(ID)?.remove(), []);
	return null;
}
