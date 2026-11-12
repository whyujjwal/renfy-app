import { createContext, useContext, useMemo, type ReactNode } from "react";
import { Platform, useColorScheme } from "react-native";
import { fonts as fontNames, typeScale, radii } from "@renfy/tokens";
import { paletteFor, resolveScheme, type Scheme, type ThemePreference } from "./palette";

/**
 * Font families. The brand fonts are not bundled yet (the token package ships no .ttf for them),
 * so every family falls back to the system font. When the files arrive, load them in app/_layout
 * with expo-font and put the loaded names here.
 */
const system = Platform.select({ ios: "System", android: "sans-serif", default: "system-ui, -apple-system, sans-serif" }) as string;
const mono = Platform.select({ ios: "Menlo", android: "monospace", default: "ui-monospace, Menlo, monospace" }) as string;
export const fonts = { display: system, ui: system, prose: system, mono, names: fontNames } as const;

export { typeScale, radii };

function build(scheme: Scheme) {
	return { scheme, colors: paletteFor(scheme), fonts, typeScale, radii };
}
export type Theme = ReturnType<typeof build>;

const ThemeContext = createContext<{ theme: Theme; preference: ThemePreference } | null>(null);

export function ThemeProvider({ preference, children }: { preference?: ThemePreference; children: ReactNode }) {
	const device = useColorScheme();
	const value = useMemo(() => {
		const scheme = resolveScheme(preference, device === "dark" ? "dark" : "light");
		return { theme: build(scheme), preference: preference ?? "system" };
	}, [preference, device]);
	return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): Theme {
	const ctx = useContext(ThemeContext);
	if (ctx) return ctx.theme;
	return build("light");
}
