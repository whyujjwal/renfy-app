import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { colors, contrast } from "../src/index.ts";

const css = readFileSync(new URL("../src/tokens.css", import.meta.url), "utf8");
const kebab = (k: string) => k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

/** The custom properties declared in the first block whose selector is exactly `selector`. */
function block(selector: string): Record<string, string> {
	const re = /([^{}]+)\{([^{}]*)\}/g;
	for (const match of css.matchAll(re)) {
		const name = match[1]!.replace(/\/\*[\s\S]*?\*\//g, "").trim();
		if (name !== selector) continue;
		const out: Record<string, string> = {};
		for (const decl of match[2]!.matchAll(/(--rf-[a-z0-9-]+)\s*:\s*([^;]+);/g)) out[decl[1]!] = decl[2]!.trim();
		return out;
	}
	throw new Error(`no block for ${selector}`);
}

type Mode = typeof colors.light;
/** Each colour token as the CSS declares it, keyed by its TS name. */
function expected(mode: Mode): Record<string, string> {
	const out: Record<string, string> = {};
	for (const [key, value] of Object.entries(mode)) {
		out[`--rf-${kebab(key)}`] = key === "stage" ? (value as Mode["stage"]).css : (value as string);
	}
	return out;
}
function pick(declared: Record<string, string>, names: string[]): Record<string, string> {
	return Object.fromEntries(names.map((n) => [n, declared[n]]));
}

test("light CSS matches the TS light colours", () => {
	const want = expected(colors.light);
	assert.deepEqual(pick(block(":root"), Object.keys(want)), want);
});

test("the .dark block, the system-dark block and the TS dark colours are identical", () => {
	const want = expected(colors.dark);
	const dark = block(".dark");
	assert.deepEqual(pick(dark, Object.keys(want)), want);
	assert.deepEqual(block(":root:not(.light)"), dark);
});

test("the owner's exact colours are the brand, the page and the accent", () => {
	assert.equal(colors.light.brand, "#0593c6");
	assert.equal(colors.light.background, "#fcffff");
	assert.equal(colors.light.now, "#d83995");
});

for (const mode of ["light", "dark"] as const) {
	const c = colors[mode];
	test(`${mode}: text colours read on every surface`, () => {
		for (const fg of ["foreground", "mutedForeground", "primary", "nowDeep", "destructive", "success", "warning"] as const)
			for (const bg of ["background", "card", "shell"] as const)
				assert.ok(contrast(c[fg], c[bg]) >= 4.5, `${fg} on ${bg}: ${contrast(c[fg], c[bg]).toFixed(2)}`);
	});
	test(`${mode}: text on a button reads, also when hovered`, () => {
		assert.ok(contrast(c.primaryForeground, c.primary) >= 4.5);
		assert.ok(contrast(c.primaryForeground, c.primaryEdge) >= 4.5);
	});
	test(`${mode}: control edges can be seen`, () => {
		assert.ok(contrast(c.input, c.background) >= 3);
		assert.ok(contrast(c.input, c.card) >= 3);
	});
}

test("contrast is the WCAG ratio", () => {
	assert.equal(contrast("#000000", "#ffffff").toFixed(2), "21.00");
	assert.equal(contrast("#ffffff", "#0593c6").toFixed(2), "3.50");
});
