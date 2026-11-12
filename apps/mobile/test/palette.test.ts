import assert from "node:assert/strict";
import { test } from "node:test";
import { paletteFor, resolveScheme } from "../lib/palette.ts";

test("the learner's choice wins over the device", () => {
	assert.equal(resolveScheme("dark", "light"), "dark");
	assert.equal(resolveScheme("light", "dark"), "light");
});

test("system and unset follow the device, and default to light", () => {
	assert.equal(resolveScheme("system", "dark"), "dark");
	assert.equal(resolveScheme(undefined, "light"), "light");
	assert.equal(resolveScheme(undefined, null), "light");
});

test("palettes carry the Renfy blue and page colour for each scheme", () => {
	assert.equal(paletteFor("light").primary, "#2f5bff");
	assert.equal(paletteFor("light").background, "#fbfbf9");
	assert.equal(paletteFor("dark").primary, "#4268f5");
	assert.equal(paletteFor("dark").background, "#131419");
});
