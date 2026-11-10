/**
 * The mind gym's equipment (Renfy redesign): names, colours, the track-to-
 * object rule, and the picture component. The 3D builders need WebGL and are
 * checked by rendering them (scripts/render-equipment.mjs), not here.
 */
import React from "react";
(globalThis as Record<string, unknown>).React = React;

import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { Equipment } from "../components/gym/equipment-img.tsx";
import { equipmentFiles, equipmentSrc, GYM_COLORS, gymVar, LOGO_BLANK_SRC, trackColor, trackEquipment } from "../components/gym/palette.ts";

describe("equipment names", () => {
	it("gives one image to a plain object and one per colour to books and kettlebells", () => {
		assert.equal(equipmentSrc("cube"), "/gym/cube.webp");
		assert.equal(equipmentSrc("book"), "/gym/book.webp");
		assert.equal(equipmentSrc("bookClosed"), "/gym/book-closed-cobalt.webp");
		assert.equal(equipmentSrc("bookClosed", { color: "mint" }), "/gym/book-closed-mint.webp");
		assert.equal(equipmentSrc("kettlebell", { color: "coral" }), "/gym/kettlebell-coral.webp");
	});

	it("a ghost kettlebell is the day not studied yet, whatever colour was asked for", () => {
		assert.equal(equipmentSrc("kettlebell", { color: "coral", ghost: true }), "/gym/kettlebell-ghost.webp");
		// only the kettlebell has a ghost
		assert.equal(equipmentSrc("cube", { ghost: true }), "/gym/cube.webp");
	});

	it("every image the app can ask for has been rendered into public/gym", () => {
		const missing = equipmentFiles().filter((f) => !existsSync(join(import.meta.dirname, "..", "public", "gym", f)));
		assert.deepEqual(missing, []);
		assert.ok(equipmentFiles().includes(LOGO_BLANK_SRC.replace("/gym/", "")));
		assert.equal(equipmentFiles().length, 8 + 2 * GYM_COLORS.length + 1 + 2);
	});

	it("names the CSS variable for a colour", () => {
		assert.equal(gymVar("sun"), "var(--gym-sun)");
	});
});

describe("a track's object", () => {
	it("is the cube for a problem track and a closed book otherwise", () => {
		assert.equal(trackEquipment({ id: "a2z", unit: "problem" }).kind, "cube");
		assert.equal(trackEquipment({ id: "c-la01", unit: "section" }).kind, "bookClosed");
		assert.equal(trackEquipment({ id: "c-la01" }).kind, "bookClosed");
	});

	it("keeps the same colour for the same track, and blue for Dive into Deep Learning", () => {
		assert.equal(trackColor("d2l"), "cobalt");
		assert.equal(trackColor("c-la01"), trackColor("c-la01"));
		assert.ok(GYM_COLORS.includes(trackColor("anything at all")));
		assert.ok(GYM_COLORS.includes(trackColor("")));
	});

	it("spreads different tracks over more than one colour", () => {
		const seen = new Set(["c-1", "c-2", "c-3", "c-4", "c-5", "c-6", "c-7", "c-8"].map(trackColor));
		assert.ok(seen.size >= 3, `only ${seen.size} colours used`);
	});
});

describe("<Equipment>", () => {
	it("renders a decorative image with a fixed size", () => {
		const html = renderToStaticMarkup(<Equipment kind="dumbbell" size={48} />);
		assert.match(html, /src="\/gym\/dumbbell\.webp"/);
		assert.match(html, /alt=""/);
		assert.match(html, /width="48"/);
		assert.match(html, /height="48"/);
		assert.match(html, /data-equipment="dumbbell"/);
	});

	it("passes colour and ghost through", () => {
		assert.match(renderToStaticMarkup(<Equipment kind="bookClosed" color="violet" />), /book-closed-violet\.webp/);
		assert.match(renderToStaticMarkup(<Equipment kind="kettlebell" ghost />), /kettlebell-ghost\.webp/);
	});
});
