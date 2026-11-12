import type { Me } from "@renfy/core/contract";

export type ThemeSetting = Me["settings"]["theme"];
export const THEME_KEY = "renfy-theme";

/** Put the light or dark class on <html>. "system" removes both, so the media query decides. */
export function applyTheme(theme: ThemeSetting): void {
	const root = document.documentElement;
	root.classList.remove("light", "dark");
	if (theme === "light" || theme === "dark") root.classList.add(theme);
	try {
		localStorage.setItem(THEME_KEY, theme);
	} catch {
		// storage can be blocked; the class is already set for this visit
	}
}

/** Runs before first paint so a dark-mode learner never sees a white flash. */
export const THEME_SCRIPT = `(function(){try{var t=localStorage.getItem("${THEME_KEY}");var r=document.documentElement;if(t==="dark"||t==="light")r.classList.add(t);}catch(e){}})();`;
