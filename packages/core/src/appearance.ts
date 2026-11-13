/**
 * Appearance beyond light and dark: a theme file, three colour overrides, the reading font and size, and the
 * heading weight. Pure: the learner's saved choices in, a stylesheet out. Saved per learner on the server.
 *
 * The theme file format is LearnHarness's (docs/themes.md, AGPL-3.0): a name, a mode and twelve hex colours.
 * `background`, `bold` and `italic` can also be overridden on their own, and an override stays when the
 * theme changes.
 */

import { contrast } from "@renfy/tokens";

export const THEME_COLOR_KEYS = ["background", "surface", "border", "text", "textMuted", "accent", "bold", "italic", "code", "error", "success", "warning"] as const;
export type ThemeColorKey = (typeof THEME_COLOR_KEYS)[number];

export interface ThemeFile {
	name: string;
	mode: "light" | "dark";
	colors: Record<ThemeColorKey, string>;
}

export const MAX_THEME_FILE_CHARS = 20_000;
const NAME_MAX = 60;

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

/** "#ABC" as "#aabbcc", or null when it is not a hex colour. */
export function normalizeHex(value: unknown): string | null {
	if (typeof value !== "string") return null;
	const v = value.trim();
	if (!HEX.test(v)) return null;
	const h = v.slice(1).toLowerCase();
	return `#${h.length === 3 ? [...h].map((c) => c + c).join("") : h}`;
}

export type ParsedTheme = { ok: true; theme: ThemeFile } | { ok: false; error: string };

/** A theme file's text. All twelve colours are required; the error names the key that is wrong. */
export function parseThemeFile(text: string): ParsedTheme {
	if (text.length > MAX_THEME_FILE_CHARS) return { ok: false, error: "That file is too big to be a theme." };
	let raw: unknown;
	try {
		raw = JSON.parse(text);
	} catch {
		return { ok: false, error: "That file is not valid JSON." };
	}
	if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { ok: false, error: "A theme file is a JSON object with a name, a mode and colors." };
	const r = raw as Record<string, unknown>;
	const name = typeof r.name === "string" ? r.name.trim() : "";
	if (!name) return { ok: false, error: "The theme needs a name." };
	if (name.length > NAME_MAX) return { ok: false, error: `The theme name must be ${NAME_MAX} characters or fewer.` };
	if (r.mode !== "light" && r.mode !== "dark") return { ok: false, error: 'The theme "mode" must be "light" or "dark".' };
	const c = r.colors;
	if (!c || typeof c !== "object" || Array.isArray(c)) return { ok: false, error: 'The theme needs a "colors" object.' };
	const colors = {} as Record<ThemeColorKey, string>;
	for (const key of THEME_COLOR_KEYS) {
		const value = (c as Record<string, unknown>)[key];
		if (value === undefined) return { ok: false, error: `The color "${key}" is missing.` };
		const hex = normalizeHex(value);
		if (!hex) return { ok: false, error: `The color "${key}" must be a hex color such as #1e1e2e.` };
		colors[key] = hex;
	}
	return { ok: true, theme: { name, mode: r.mode, colors } };
}

/** Text on a button painted `background`: white or navy, whichever has the higher contrast. */
export function readableOn(background: string): "#ffffff" | "#041722" {
	return contrast("#ffffff", background) >= contrast("#041722", background) ? "#ffffff" : "#041722";
}

export type ColorOverrides = Pick<Appearance, "background" | "bold" | "italic">;

/** The theme as a file, with the learner's colour overrides applied. Reading it back gives the same look. */
export function exportTheme(theme: ThemeFile, overrides: ColorOverrides): string {
	const colors = { ...theme.colors };
	for (const key of ["background", "bold", "italic"] as const) {
		const v = overrides[key];
		if (v) colors[key] = v;
	}
	return JSON.stringify({ name: theme.name, mode: theme.mode, colors }, null, "\t");
}

export const READING_FONTS = [
	{ id: "default", label: "Renfy default", stack: null },
	{ id: "serif", label: "Serif", stack: 'Georgia, "Iowan Old Style", "Times New Roman", serif' },
	{ id: "sans", label: "Sans serif", stack: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif' },
	{ id: "mono", label: "Monospace", stack: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace' },
] as const;
export type ReadingFont = (typeof READING_FONTS)[number]["id"];

export const READING_SIZES = { min: 13, max: 24, default: 16 } as const;
export const HEADING_WEIGHTS = [500, 600, 700, 800] as const;
export type HeadingWeight = (typeof HEADING_WEIGHTS)[number];

export interface Appearance {
	/** Page background; null leaves the theme's own. */
	background: string | null;
	bold: string | null;
	italic: string | null;
	readingFont: ReadingFont;
	readingSize: number;
	headingWeight: HeadingWeight;
	/** An imported theme file; null uses Renfy's light and dark. */
	customTheme: ThemeFile | null;
}

export const DEFAULT_APPEARANCE: Appearance = {
	background: null,
	bold: null,
	italic: null,
	readingFont: "default",
	readingSize: READING_SIZES.default,
	headingWeight: 500,
	customTheme: null,
};

/** Anything saved or received, made into a safe Appearance. Bad parts fall back to the default. */
export function cleanAppearance(raw: unknown): Appearance {
	const r = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
	const size = typeof r.readingSize === "number" && Number.isFinite(r.readingSize) ? Math.round(r.readingSize) : READING_SIZES.default;
	const weight = (HEADING_WEIGHTS as readonly number[]).includes(r.headingWeight as number) ? (r.headingWeight as HeadingWeight) : 500;
	let custom: ThemeFile | null = null;
	if (r.customTheme && typeof r.customTheme === "object") {
		const parsed = parseThemeFile(JSON.stringify(r.customTheme));
		if (parsed.ok) custom = parsed.theme;
	}
	return {
		background: normalizeHex(r.background),
		bold: normalizeHex(r.bold),
		italic: normalizeHex(r.italic),
		readingFont: READING_FONTS.some((f) => f.id === r.readingFont) ? (r.readingFont as ReadingFont) : "default",
		readingSize: size >= READING_SIZES.min && size <= READING_SIZES.max ? size : READING_SIZES.default,
		headingWeight: weight,
		customTheme: custom,
	};
}

/** The stylesheet for an appearance, or "" when nothing differs from the Renfy look. Values are all validated, never raw text. */
export function appearanceCss(input: Appearance): string {
	const a = cleanAppearance(input);
	const rules: string[] = [];
	const vars = new Map<string, string>();
	const set = (name: string, value: string) => void vars.set(name, value);
	const t = a.customTheme;
	if (t) {
		const c = t.colors;
		// Renfy's pink is kept only where it reads on the learner's background; otherwise it follows their accent.
		const bg = a.background ?? c.background;
		const now = contrast("#d83995", bg) >= 3 ? "#d83995" : c.accent;
		const nowDeep = contrast("#b32478", bg) >= 4.5 ? "#b32478" : c.accent;
		const pairs: Array<[string, string]> = [
			["--rf-shell", c.background],
			["--rf-background", c.background],
			["--rf-card", c.surface],
			["--rf-border", c.border],
			["--rf-input", c.border],
			["--rf-foreground", c.text],
			["--rf-muted-foreground", c.textMuted],
			["--rf-primary", c.accent],
			["--rf-primary-edge", c.accent],
			["--rf-primary-foreground", readableOn(c.accent)],
			["--rf-brand", c.accent],
			["--rf-now", now],
			["--rf-now-deep", nowDeep],
			["--rf-now-soft", `color-mix(in srgb, ${now} 16%, transparent)`],
			["--rf-brand-soft", `color-mix(in srgb, ${c.accent} 18%, transparent)`],
			["--rf-secondary", `color-mix(in srgb, ${c.surface} 70%, ${c.background})`],
			["--rf-accent", `color-mix(in srgb, ${c.surface} 55%, ${c.background})`],
			["--rf-destructive", c.error],
			["--rf-success", c.success],
			["--rf-warning", c.warning],
			["color-scheme", t.mode],
		];
		for (const [k, v] of pairs) set(k, v);
	}
	if (a.background) {
		set("--rf-background", a.background);
		if (t) set("--rf-shell", a.background);
	}
	if (!t && a.background) {
		// No learner theme, but their own background: pink only stays where it reads on it.
		const nowFails = contrast("#d83995", a.background) < 3;
		const deepFails = contrast("#b32478", a.background) < 4.5;
		if (nowFails) set("--rf-now", "var(--rf-primary)");
		if (deepFails) set("--rf-now-deep", "var(--rf-primary)");
		if (nowFails) set("--rf-now-soft", "color-mix(in srgb, var(--rf-primary) 16%, transparent)");
	}
	if (vars.size) rules.push(`:root:root:root{${[...vars].map(([k, v]) => `${k}:${v}`).join(";")}}`);

	const boldColor = a.bold ?? t?.colors.bold ?? null;
	const italicColor = a.italic ?? t?.colors.italic ?? null;
	if (boldColor) rules.push(`.rf-prose strong,.rf-prose b{color:${boldColor}}`);
	if (italicColor) rules.push(`.rf-prose em,.rf-prose i{color:${italicColor}}`);
	if (t) rules.push(`.rf-prose code{color:${t.colors.code}}`);
	if (t) rules.push(".rf-rib{display:none}.rf-ribs::after{display:none}.rf-glass{background:var(--rf-primary);--rf-on-glass:var(--rf-primary-foreground)}.rf-frost{background:transparent;backdrop-filter:none;-webkit-backdrop-filter:none;border-color:color-mix(in srgb,var(--rf-on-glass) 40%,transparent)}");

	const font = READING_FONTS.find((f) => f.id === a.readingFont);
	const prose: string[] = [];
	if (font?.stack) prose.push(`font-family:${font.stack}`);
	if (a.readingSize !== READING_SIZES.default) prose.push(`font-size:${a.readingSize}px`);
	if (prose.length) rules.push(`.rf-prose{${prose.join(";")}}`);
	if (a.headingWeight !== 500) rules.push(`h1,h2,h3,.rf-prose h1,.rf-prose h2,.rf-prose h3,.rf-prose h4{font-weight:${a.headingWeight}}`);
	return rules.join("\n");
}
