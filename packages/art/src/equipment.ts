/**
 * The gym equipment that stands for the sets and the app's places, drawn flat: navy and sky
 * shapes with white details on a pale sky tile, 56 by 56. Equipment is never pink and has no
 * accent. Cards, the open book and the dumbbell are ported shape for shape from the `g-warm`,
 * `g-learn` and `g-practise` symbols in the approved mockup
 * (docs/superpowers/specs/assets/2026-11-13-sky-glass-mockup.html); the rest are drawn to match.
 */
import { INK } from "./inks.ts";
import type { Scene, Shape } from "./scene.ts";

const { navy, sky, deepSky, white, palerSky } = INK;

const tile = (shapes: Shape[]): Scene => ({ w: 56, h: 56, paper: palerSky, shapes });

/** Warm up: a fanned hand of flash cards, the top one with two lines of question on it. */
const CARDS = tile([
	{ t: "rect", x: 13, y: 12, w: 26, h: 34, rx: 4, fill: sky, transform: "rotate(-14 26 29)" },
	{ t: "rect", x: 16, y: 11, w: 26, h: 34, rx: 4, fill: white, transform: "rotate(-2 29 28)" },
	{
		t: "group",
		transform: "rotate(10 33 30)",
		children: [
			{ t: "rect", x: 20, y: 13, w: 26, h: 34, rx: 4, fill: navy },
			{ t: "path", d: "M26 23h14M26 29.5h9", stroke: white, sw: 2.4, cap: "round" },
		],
	},
]);

/** Learn: an open book, a navy page and a sky page, two lines of text on each. */
const BOOK = tile([
	{ t: "path", d: "M7 15 27 19.5V46L7 41.5Z", fill: navy },
	{ t: "path", d: "M49 15 29 19.5V46L49 41.5Z", fill: sky },
	{ t: "path", d: "M12 23.5l10 2.2M12 30l10 2.2M44 23.5l-10 2.2M44 30l-10 2.2", stroke: white, sw: 2.2, cap: "round" },
]);

/** Practise: a dumbbell, tilted: a navy bar and plates with sky collars at the ends. */
const DUMBBELL = tile([
	{
		t: "group",
		transform: "rotate(-24 28 28)",
		children: [
			{ t: "rect", x: 10, y: 26, w: 36, h: 4, rx: 2, fill: navy },
			{ t: "rect", x: 12, y: 15, w: 7.5, h: 26, rx: 3, fill: navy },
			{ t: "rect", x: 36.5, y: 15, w: 7.5, h: 26, rx: 3, fill: navy },
			{ t: "rect", x: 5.5, y: 20, w: 5, h: 16, rx: 2.5, fill: sky },
			{ t: "rect", x: 45.5, y: 20, w: 5, h: 16, rx: 2.5, fill: sky },
		],
	},
]);

/**
 * A problem: a puzzle cube seen from a corner, a sky top over navy and deep sky sides, each face
 * cut into four by white lines.
 */
const CUBE = tile([
	{ t: "path", d: "M28 9 44.5 18.5 28 28 11.5 18.5Z", fill: sky },
	{ t: "path", d: "M11.5 18.5 28 28V47L11.5 37.5Z", fill: navy },
	{ t: "path", d: "M44.5 18.5 28 28V47L44.5 37.5Z", fill: deepSky },
	{ t: "path", d: "M19.75 13.75 36.25 23.25M36.25 13.75 19.75 23.25M19.75 23.25V42.25M11.5 28 28 37.5M36.25 23.25V42.25M44.5 28 28 37.5", stroke: white, sw: 1.8 },
]);

/** The notebook: a navy cover with a white label and two sky lines, bound by a row of sky spiral rings. */
const NOTEBOOK = tile([
	{ t: "rect", x: 16, y: 8, w: 28, h: 40, rx: 4, fill: navy },
	...[14, 21, 28, 35, 42].map((y): Shape => ({ t: "rect", x: 11, y: y - 1.75, w: 10, h: 3.5, rx: 1.75, fill: sky })),
	{ t: "rect", x: 25, y: 15, w: 14, h: 8, rx: 2, fill: white },
	{ t: "path", d: "M26 32h12M26 38h8", stroke: sky, sw: 2.2, cap: "round" },
]);

/**
 * Planning and writing: a pencil pointing up and to the right, a navy eraser, a deep sky band, a sky
 * body, white wood and a navy lead.
 */
const PENCIL = tile([
	{
		t: "group",
		transform: "rotate(-45 28 28)",
		children: [
			{ t: "rect", x: 6, y: 22, w: 10, h: 12, rx: 3.5, fill: navy },
			{ t: "rect", x: 13, y: 22, w: 24, h: 12, fill: sky },
			{ t: "rect", x: 13, y: 22, w: 4, h: 12, fill: deepSky },
			{ t: "path", d: "M37 22 50 28 37 34Z", fill: white },
			{ t: "path", d: "M45.2 25.6 50 28 45.2 30.4Z", fill: navy },
		],
	},
]);

/** Time: a navy stopwatch with a white face, the time gone by shaded sky, and one hand. */
const STOPWATCH = tile([
	{ t: "rect", x: 26, y: 10.5, w: 4, h: 5, rx: 1, fill: sky, transform: "rotate(45 28 31)" },
	{ t: "rect", x: 25.5, y: 10, w: 5, h: 6, fill: navy },
	{ t: "rect", x: 21.5, y: 6, w: 13, h: 5, rx: 2.5, fill: sky },
	{ t: "circle", cx: 28, cy: 31, r: 17, fill: navy },
	{ t: "circle", cx: 28, cy: 31, r: 12.5, fill: white },
	{ t: "path", d: "M28 31V18.5A12.5 12.5 0 0 1 38.83 37.25Z", fill: sky },
	{ t: "path", d: "M28 31 35.8 35.5", stroke: navy, sw: 2.4, cap: "round" },
	{ t: "circle", cx: 28, cy: 31, r: 2.6, fill: navy },
]);

/** The knowledge graph: a molecule, a navy atom bonded to three sky ones. */
const MOLECULE = tile([
	{ t: "path", d: "M28 31V15M28 31 41.86 39M28 31 14.14 39", stroke: navy, sw: 3, cap: "round" },
	{ t: "circle", cx: 28, cy: 15, r: 6, fill: sky },
	{ t: "circle", cx: 41.86, cy: 39, r: 6, fill: sky },
	{ t: "circle", cx: 14.14, cy: 39, r: 6, fill: sky },
	{ t: "circle", cx: 28, cy: 31, r: 8, fill: navy },
	{ t: "circle", cx: 28, cy: 31, r: 2.6, fill: white },
]);

/**
 * A day of study: a kettlebell, a navy bell with a flat foot under a wide sky handle that meets it
 * at the shoulders, and a white glint.
 */
const KETTLEBELL = tile([
	{ t: "path", d: "M17.5 31C15.5 22 16 12 23 12H33C40 12 40.5 22 38.5 31", stroke: sky, sw: 5, cap: "round" },
	{ t: "path", d: "M21.07 46A13 13 0 1 1 34.93 46Z", fill: navy },
	{ t: "path", d: "M20.5 34a8 8 0 0 1 4-6.5", stroke: white, sw: 2.2, cap: "round" },
]);

/** A track, before its cover takes over: a closed navy book with a white label and a sky bookmark. */
const CLOSED_BOOK = tile([
	{ t: "path", d: "M32 40h6v10l-3-2.5-3 2.5Z", fill: sky },
	{ t: "rect", x: 14, y: 7, w: 28, h: 36, rx: 3.5, fill: navy },
	{ t: "path", d: "M19.5 10.5v29", stroke: sky, sw: 2, cap: "round" },
	{ t: "rect", x: 24, y: 14, w: 13, h: 7, rx: 2, fill: white },
]);

export type EquipmentName = "cards" | "book" | "dumbbell" | "cube" | "notebook" | "pencil" | "stopwatch" | "molecule" | "kettlebell" | "closedBook";

/** Every piece of equipment, by name. */
export const EQUIPMENT_SCENES: Record<EquipmentName, Scene> = {
	cards: CARDS,
	book: BOOK,
	dumbbell: DUMBBELL,
	cube: CUBE,
	notebook: NOTEBOOK,
	pencil: PENCIL,
	stopwatch: STOPWATCH,
	molecule: MOLECULE,
	kettlebell: KETTLEBELL,
	closedBook: CLOSED_BOOK,
};

/**
 * The picture for one of the web app's equipment names. Every coloured kettlebell is the one
 * flat kettlebell (the grey "not yet" one is the same picture, dimmed where it is drawn) and
 * every coloured closed book is the one closed book. A name with no picture throws.
 */
export function equipmentScene(kind: string): Scene {
	if (kind.startsWith("kettlebell-")) return EQUIPMENT_SCENES.kettlebell;
	if (kind.startsWith("book-closed-")) return EQUIPMENT_SCENES.closedBook;
	if (Object.hasOwn(EQUIPMENT_SCENES, kind)) return EQUIPMENT_SCENES[kind as EquipmentName];
	throw new Error(`No equipment is drawn for "${kind}"`);
}
