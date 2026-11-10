/**
 * The mind gym's equipment (Renfy redesign): names, colours, the track-to-
 * object rule, and the picture component. The 3D builders need WebGL and are
 * checked by rendering them (scripts/render-equipment.mjs), not here. Also the
 * Renfy logo (components/gym/logo-art.ts) and its icons.
 */
import React from "react";
(globalThis as Record<string, unknown>).React = React;

import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { Equipment } from "../components/gym/equipment-img.tsx";
import { LOGO, LOGO_BLUE, renfyLogoSvg, tileBody } from "../components/gym/logo-art.ts";
import { equipmentFiles, equipmentSrc, GYM_COLORS, gymVar, trackColor, trackEquipment } from "../components/gym/palette.ts";
import { RenfyLogo } from "../components/gym/renfy-logo.tsx";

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
		assert.equal(equipmentFiles().length, 8 + 2 * GYM_COLORS.length + 1);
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

describe("the Renfy logo", () => {
	it("is two shapes, a post and a ball, drawn as an SVG with no picture behind it", () => {
		const html = renderToStaticMarkup(<RenfyLogo size={42} />);
		assert.match(html, /^<svg[^>]*aria-hidden="true"[^>]*data-testid="renfy-logo"/);
		assert.match(html, /viewBox="0 0 100 100"/);
		assert.match(html, /width="42"[^>]*height="42"/);
		assert.equal((html.match(/<rect /g) ?? []).length, 1);
		assert.equal((html.match(/<circle /g) ?? []).length, 1);
		assert.doesNotMatch(html, /<img|\.webp|gradient|filter|<path/);
	});

	it("takes the blue of the current mode", () => {
		const html = renderToStaticMarkup(<RenfyLogo />);
		assert.match(html, /class="[^"]*text-primary/);
		assert.doesNotMatch(html, /fill="#/);
	});

	it("keeps the ball clear of the post", () => {
		const { post, ball } = LOGO;
		assert.ok(ball.cx - ball.r > post.x + post.w, "the ball touches the post");
		assert.ok(ball.cy - ball.r >= 0 && post.y + post.h <= 100, "the mark leaves its box");
	});

	it("has a standalone SVG, a tile, and both icons rendered from them", () => {
		assert.match(renfyLogoSvg({ size: 256 }), /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 100 100" width="256" height="256">/);
		assert.ok(renfyLogoSvg().includes(LOGO_BLUE));
		assert.match(tileBody(), new RegExp(`fill="${LOGO_BLUE}"[\\s\\S]*fill="#ffffff"`));
		for (const icon of ["app/icon.png", "electron/dev-icon.png"]) assert.ok(existsSync(join(import.meta.dirname, "..", icon)), icon);
	});

	it("is the packaged app's icon too: the Mac Icon Composer document and the Windows/Linux source", () => {
		const doc = join(import.meta.dirname, "..", "build", "icon.icon");
		const json = JSON.parse(readFileSync(join(doc, "icon.json"), "utf8")) as { groups: { layers: { "image-name": string }[] }[] };
		const layers = json.groups.flatMap((g) => g.layers.map((l) => l["image-name"]));
		assert.deepEqual(layers, ["renfy-r.svg"]);
		for (const l of layers) assert.ok(existsSync(join(doc, "Assets", l)), l);
		assert.ok(readFileSync(join(import.meta.dirname, "..", "build", "icon-flat.svg"), "utf8").includes(LOGO_BLUE));
	});
});
