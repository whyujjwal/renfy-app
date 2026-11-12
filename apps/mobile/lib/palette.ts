/** Pure colour choice: no React Native imports, so it can be tested with Node. */
import { colors, type ColorTokens } from "@renfy/tokens";

export type ThemePreference = "light" | "dark" | "system";
export type Scheme = "light" | "dark";

/** The scheme to draw with: the learner's choice, or the device's when they chose system. */
export function resolveScheme(preference: ThemePreference | undefined, device: Scheme | null | undefined): Scheme {
	if (preference === "light" || preference === "dark") return preference;
	return device === "dark" ? "dark" : "light";
}

export function paletteFor(scheme: Scheme): ColorTokens {
	return colors[scheme];
}
