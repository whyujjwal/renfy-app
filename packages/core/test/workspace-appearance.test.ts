import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
	appearanceCss,
	cleanAppearance,
	DEFAULT_APPEARANCE,
	exportTheme,
	parseThemeFile,
	readableOn,
	READING_FONTS,
	type Appearance,
} from "../src/appearance.ts";

const FILE = {
	name: "My Theme",
	mode: "dark",
	colors: {
		background: "#1e1e2e",
		surface: "#313244",
		border: "#45475a",
		text: "#cdd6f4",
		textMuted: "#a6adc8",
		accent: "#cba6f7",
		bold: "#b4befe",
		italic: "#f5c2e7",
		code: "#fab387",
		error: "#f38ba8",
		success: "#a6e3a1",
		warning: "#f9e2af",
	},
};

describe("theme files", () => {
	it("reads a complete file", () => {
		const r = parseThemeFile(JSON.stringify(FILE));
		assert.equal(r.ok, true);
		if (r.ok) {
			assert.equal(r.theme.name, "My Theme");
			assert.equal(r.theme.mode, "dark");
			assert.equal(r.theme.colors.accent, "#cba6f7");
		}
	});

	it("accepts three-digit hex and lower-cases it", () => {
		const r = parseThemeFile(JSON.stringify({ ...FILE, colors: { ...FILE.colors, accent: "#ABC" } }));
		assert.equal(r.ok && r.theme.colors.accent, "#aabbcc");
	});

	it("names the missing or invalid key", () => {
		const { code: _c, ...rest } = FILE.colors;
		const missing = parseThemeFile(JSON.stringify({ ...FILE, colors: rest }));
		assert.equal(missing.ok, false);
		if (!missing.ok) assert.match(missing.error, /code/);
		const bad = parseThemeFile(JSON.stringify({ ...FILE, colors: { ...FILE.colors, border: "red" } }));
		assert.equal(bad.ok, false);
		if (!bad.ok) assert.match(bad.error, /border/);
	});

	it("refuses a file that is not JSON, has no name, or has a wrong mode", () => {
		assert.equal(parseThemeFile("{nope").ok, false);
		assert.equal(parseThemeFile(JSON.stringify({ ...FILE, name: "  " })).ok, false);
		const m = parseThemeFile(JSON.stringify({ ...FILE, mode: "sepia" }));
		assert.equal(m.ok, false);
		if (!m.ok) assert.match(m.error, /mode/);
	});

	it("refuses a very long name and a file that is too big", () => {
		assert.equal(parseThemeFile(JSON.stringify({ ...FILE, name: "x".repeat(61) })).ok, false);
		assert.equal(parseThemeFile(" ".repeat(50_000) + JSON.stringify(FILE)).ok, false);
	});

	it("exports with overrides applied, and the export reads back the same", () => {
		const r = parseThemeFile(JSON.stringify(FILE));
		assert.ok(r.ok);
		const text = exportTheme(r.theme, { background: "#000000", bold: null, italic: null });
		const back = parseThemeFile(text);
		assert.ok(back.ok);
		assert.equal(back.theme.colors.background, "#000000");
		assert.equal(back.theme.colors.bold, FILE.colors.bold);
	});
});

describe("appearance", () => {
	it("starts as the Renfy look", () => {
		assert.deepEqual(DEFAULT_APPEARANCE, { background: null, bold: null, italic: null, readingFont: "default", readingSize: 16, headingWeight: 500, customTheme: null });
		assert.equal(appearanceCss(DEFAULT_APPEARANCE), "");
	});

	it("cleans anything saved: bad colours, sizes and fonts fall back", () => {
		const a = cleanAppearance({ background: "#ABCDEF", bold: "nope", readingFont: "comic", readingSize: 99, headingWeight: 650 });
		assert.equal(a.background, "#abcdef");
		assert.equal(a.bold, null);
		assert.equal(a.readingFont, "default");
		assert.equal(a.readingSize, 16);
		assert.equal(a.headingWeight, 500);
		assert.deepEqual(cleanAppearance(null), DEFAULT_APPEARANCE);
		assert.equal(cleanAppearance({ readingSize: 18.4 }).readingSize, 18);
	});

	it("has the fonts the reading text can use", () => {
		assert.deepEqual(READING_FONTS.map((f) => f.id), ["default", "serif", "sans", "mono"]);
	});

	it("writes css only for what the learner changed", () => {
		const a: Appearance = { ...DEFAULT_APPEARANCE, background: "#101820", bold: "#ff0000", readingFont: "serif", readingSize: 18, headingWeight: 600 };
		const css = appearanceCss(a);
		assert.match(css, /--rf-background:\s*#101820/);
		assert.match(css, /\.rf-prose strong[^}]*color:\s*#ff0000/);
		assert.doesNotMatch(css, /em[^}]*color/);
		assert.match(css, /font-size:\s*18px/);
		assert.match(css, /font-weight:\s*600/);
		assert.match(css, /serif/);
	});

	it("a custom theme sets the palette and its mode, and overrides sit on top", () => {
		const r = parseThemeFile(JSON.stringify(FILE));
		assert.ok(r.ok);
		const css = appearanceCss({ ...DEFAULT_APPEARANCE, customTheme: r.theme, background: "#000000" });
		assert.match(css, /--rf-primary:\s*#cba6f7/);
		assert.match(css, /--rf-card:\s*#313244/);
		assert.match(css, /--rf-background:\s*#000000/);
		assert.doesNotMatch(css, /--rf-background:\s*#1e1e2e/);
		assert.match(css, /color-scheme:\s*dark/);
		assert.match(css, /\.rf-prose code[^}]*#fab387/);
	});

	it("never lets a value break out of the stylesheet", () => {
		const css = appearanceCss(cleanAppearance({ background: "#fff;} body{display:none", readingSize: 16 }));
		assert.equal(css, "");
	});
});

import { THEME_PRESETS } from "../src/theme-presets.ts";

describe("theme presets", () => {
	it("are all valid theme files with distinct names, light and dark both present", () => {
		assert.ok(THEME_PRESETS.length >= 8);
		assert.equal(new Set(THEME_PRESETS.map((t) => t.name)).size, THEME_PRESETS.length);
		for (const t of THEME_PRESETS) assert.equal(parseThemeFile(JSON.stringify(t)).ok, true, t.name);
		assert.ok(THEME_PRESETS.some((t) => t.mode === "light"));
		assert.ok(THEME_PRESETS.some((t) => t.mode === "dark"));
	});

	it("have readable text on the page: text against background is well separated", () => {
		const lum = (hex: string) => {
			const n = parseInt(hex.slice(1), 16);
			const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
				const c = v / 255;
				return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
			});
			return 0.2126 * ch[0]! + 0.7152 * ch[1]! + 0.0722 * ch[2]!;
		};
		for (const t of THEME_PRESETS) {
			const a = lum(t.colors.text);
			const b = lum(t.colors.background);
			const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
			assert.ok(ratio >= 4.5, `${t.name} text contrast ${ratio.toFixed(1)}`);
		}
	});
});

describe("learner themes and the new buttons", () => {
	const mocha = THEME_PRESETS.find((p) => p.name === "Catppuccin Mocha")!;
	const ivory = THEME_PRESETS.find((p) => p.name === "Ivory")!;

	it("headings default to 500 and only other weights write a rule", () => {
		assert.equal(DEFAULT_APPEARANCE.headingWeight, 500);
		assert.equal(cleanAppearance({ headingWeight: 650 }).headingWeight, 500);
		assert.ok(!appearanceCss(DEFAULT_APPEARANCE).includes("font-weight"));
		assert.ok(appearanceCss({ ...DEFAULT_APPEARANCE, headingWeight: 700 }).includes("font-weight:700"));
	});

	it("text on a themed button is whichever of white or navy reads better", () => {
		assert.equal(readableOn("#1e66f5"), "#ffffff");
		assert.equal(readableOn("#cba6f7"), "#041722");
	});

	it("a learner's theme drives the brand and the button text, and turns the glass flat", () => {
		const css = appearanceCss({ ...DEFAULT_APPEARANCE, customTheme: mocha });
		assert.match(css, /--rf-primary-foreground:#041722/);
		assert.match(css, /--rf-brand:#cba6f7/);
		assert.match(css, /\.rf-rib\{display:none\}/);
		// The sheen over the ribs goes too, so the glass is one flat colour.
		assert.match(css, /\.rf-ribs::after\{display:none\}/);
		assert.match(css, /\.rf-glass\{background:var\(--rf-primary\);--rf-on-glass:var\(--rf-primary-foreground\)\}/);
		assert.match(css, /\.rf-frost\{background:transparent;backdrop-filter:none;-webkit-backdrop-filter:none;border-color:color-mix\(in srgb,var\(--rf-on-glass\) 40%,transparent\)\}/);
	});

	it("pink stays pink on a theme where it reads, and follows the accent where it does not", () => {
		const light = appearanceCss({ ...DEFAULT_APPEARANCE, customTheme: ivory });
		assert.match(light, /--rf-now:#d83995/);
		assert.match(light, /--rf-now-deep:#b32478/);
		assert.match(light, /--rf-now-soft:color-mix\(in srgb, #d83995 16%, transparent\)/);
		const clash = { ...ivory, colors: { ...ivory.colors, background: "#d0408f" } };
		const css = appearanceCss({ ...DEFAULT_APPEARANCE, customTheme: clash });
		assert.match(css, new RegExp(`--rf-now:${ivory.colors.accent}`));
		assert.match(css, new RegExp(`--rf-now-deep:${ivory.colors.accent}`));
	});

	it("checks pink against the background the learner actually sees", () => {
		const over = appearanceCss({ ...DEFAULT_APPEARANCE, customTheme: ivory, background: "#d0408f" });
		assert.match(over, new RegExp(`--rf-now:${ivory.colors.accent}`));
		assert.match(over, new RegExp(`--rf-now-deep:${ivory.colors.accent}`));
		const plain = appearanceCss({ ...DEFAULT_APPEARANCE, background: "#d0408f" });
		assert.match(plain, /--rf-now:var\(--rf-primary\)/);
		assert.match(plain, /--rf-now-deep:var\(--rf-primary\)/);
		assert.doesNotMatch(appearanceCss({ ...DEFAULT_APPEARANCE, background: "#ffffff" }), /--rf-now/);
	});
});
