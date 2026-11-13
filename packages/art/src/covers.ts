/**
 * The designed track covers, ported shape for shape from the `cv-<id>` symbols in the approved
 * mockup (docs/superpowers/specs/assets/2026-11-13-sky-glass-mockup.html). Every pink shape has
 * moved into the scene's `accent`, which is drawn last; in each picture that leaves the drawing
 * unchanged, because nothing drawn after the pink in the mockup overlaps it.
 */
import { INK } from "./inks.ts";
import type { Scene, Shape } from "./scene.ts";

const { navy, sky, deepSky, lightSky, paleSky, palerSky, white, pink } = INK;
const W = 288;
const H = 200;

const dot = (cx: number, cy: number, r: number, fill: string): Shape => ({ t: "circle", cx, cy, r, fill });

/** Operating systems: time slices on a scheduler, four rows of pills. Pink: the running slice. */
const pill = (x: number, row: number, w: number, fill: string): Shape => ({ t: "rect", x, y: 40 + row * 32, w, h: 24, rx: 12, fill });
const OSTEP: Scene = {
	w: W,
	h: H,
	paper: palerSky,
	shapes: [
		pill(28, 0, 70, navy), pill(106, 0, 38, sky), pill(152, 0, 108, white),
		pill(28, 1, 34, sky), pill(70, 1, 96, navy), pill(232, 1, 28, sky),
		pill(28, 2, 120, white), pill(156, 2, 44, navy), pill(208, 2, 52, sky),
		pill(28, 3, 52, navy), pill(88, 3, 30, white), pill(126, 3, 134, sky),
	],
	accent: pill(174, 1, 50, pink),
};

/** Distributed systems: five machines in a ring, all joined. Pink: the leader. */
const DISTSYS: Scene = {
	w: W,
	h: H,
	paper: sky,
	shapes: [
		{
			t: "group",
			transform: "translate(0 10)",
			children: [
				{
					t: "group",
					opacity: 0.6,
					children: [
						{ t: "path", d: "M144 38 203 81 180.4 150.2 107.6 150.2 85 81Z", stroke: white, sw: 1.5 },
						{ t: "path", d: "M144 38 180.4 150.2 85 81 203 81 107.6 150.2Z", stroke: white, sw: 1.5 },
					],
				},
				dot(203, 81, 12, white), dot(180.4, 150.2, 12, white), dot(107.6, 150.2, 12, white), dot(85, 81, 12, white),
				{ t: "circle", cx: 144, cy: 38, r: 20, stroke: white, sw: 2 },
			],
		},
	],
	accent: { t: "group", transform: "translate(0 10)", children: [dot(144, 38, 13, pink)] },
};

/** Deep learning: three layers of dots, every dot joined to every dot in the next. Pink: the output. */
const DL_IN = [61, 87, 113, 139];
const DL_HIDDEN = [35, 61, 87, 113, 139, 165];
const DL_OUT = [74, 100, 126];
const DL_LINES =
	DL_IN.flatMap((y) => DL_HIDDEN.map((y2) => `M70 ${y}L144 ${y2}`)).join("") +
	DL_HIDDEN.flatMap((y) => DL_OUT.map((y2) => `M144 ${y}L218 ${y2}`)).join("");
const DLPAPERS: Scene = {
	w: W,
	h: H,
	paper: paleSky,
	shapes: [
		{ t: "path", d: DL_LINES, stroke: navy, sw: 1, opacity: 0.22 },
		...DL_IN.map((y) => dot(70, y, 9, navy)),
		dot(218, 74, 9, navy), dot(218, 126, 9, navy),
		...DL_HIDDEN.map((y) => dot(144, y, 9, sky)),
	],
	accent: dot(218, 100, 10, pink),
};

/** LLM inference: rising bars under a smooth curve. Pink: the end of the curve. */
const INFERENCE_BARS: [x: number, y: number, h: number][] = [
	[28, 142, 30], [48, 140, 32], [68, 133, 39], [88, 123, 49], [108, 110, 62], [128, 95, 77],
	[148, 79, 93], [168, 64, 108], [188, 51, 121], [208, 41, 131], [228, 34, 138], [248, 32, 140],
];
const INFERENCE: Scene = {
	w: W,
	h: H,
	paper: navy,
	shapes: [
		...INFERENCE_BARS.map(([x, y, h]): Shape => ({ t: "rect", x, y, w: 14, h, rx: 2, fill: sky })),
		{ t: "path", d: "M35 142C125 142 165 32 255 32", stroke: white, sw: 2.5, cap: "round" },
	],
	accent: dot(255, 32, 7, pink),
};

/**
 * Real analysis: a sequence bouncing in toward its limit, inside a band. Pink: the last point.
 * The mockup's dashed limit line (`stroke-dasharray="3 5"`) is written out as its 36 dashes.
 */
const ANALYSIS_LIMIT = Array.from({ length: 36 }, (_, i) => `M${i * 8} 100h3`).join("");
const ANALYSIS: Scene = {
	w: W,
	h: H,
	paper: palerSky,
	shapes: [
		{ t: "rect", x: 0, y: 86, w: 288, h: 28, fill: white },
		{ t: "path", d: ANALYSIS_LIMIT, stroke: navy, sw: 1, opacity: 0.4 },
		{ t: "path", d: "M34 170 54 49.6 74 136.3 94 73.9 114 118.8 134 86.5 154 109.7 174 93 194 105 214 96.4 234 102.6 254 98.1", stroke: navy, sw: 1, opacity: 0.3 },
		dot(34, 170, 8, navy), dot(54, 49.6, 8, navy), dot(74, 136.3, 8, navy), dot(94, 73.9, 8, navy), dot(114, 118.8, 8, navy),
		dot(134, 86.5, 8, sky), dot(154, 109.7, 8, sky), dot(174, 93, 8, sky), dot(194, 105, 8, sky), dot(214, 96.4, 8, sky), dot(234, 102.6, 8, sky),
	],
	accent: dot(254, 98.1, 9, pink),
};

/** Proof-based linear algebra: a grid sheared by a matrix, with the unit square. Pink: where (1, 1) lands. */
const FCLA_SHEAR = "translate(132 112) matrix(1 -0.22 0.5 1 0 0)";
const FCLA_GRID =
	"M-150-170V170M-120-170V170M-90-170V170M-60-170V170M-30-170V170M0-170V170M30-170V170M60-170V170M90-170V170M120-170V170M150-170V170M180-170V170" +
	"M-240-150H240M-240-120H240M-240-90H240M-240-60H240M-240-30H240M-240 0H240M-240 30H240M-240 60H240M-240 90H240M-240 120H240";
const FCLA: Scene = {
	w: W,
	h: H,
	paper: deepSky,
	shapes: [
		{
			t: "group",
			transform: FCLA_SHEAR,
			children: [
				{ t: "path", d: FCLA_GRID, stroke: white, sw: 1.2, opacity: 0.4 },
				{ t: "path", d: "M0 0H60V-60H0Z", fill: lightSky },
				{ t: "path", d: "M0 0H60M0 0V-60", stroke: white, sw: 4, cap: "round" },
			],
		},
	],
	accent: { t: "group", transform: FCLA_SHEAR, children: [dot(60, -60, 7, pink)] },
};

/** Programming and computation: squares nested and turned inside each other. Pink: the innermost square. */
const SICP: Scene = {
	w: W,
	h: H,
	paper: paleSky,
	shapes: [
		{
			t: "group",
			transform: "translate(144 100)",
			children: [
				{ t: "rect", x: -75, y: -75, w: 150, h: 150, rx: 5, fill: navy },
				{ t: "rect", x: -61, y: -61, w: 122, h: 122, rx: 4, fill: white, transform: "rotate(12)" },
				{ t: "rect", x: -49.5, y: -49.5, w: 99, h: 99, rx: 4, fill: sky, transform: "rotate(24)" },
				{ t: "rect", x: -40, y: -40, w: 80, h: 80, rx: 3, fill: navy, transform: "rotate(36)" },
				{ t: "rect", x: -32.5, y: -32.5, w: 65, h: 65, rx: 3, fill: white, transform: "rotate(48)" },
			],
		},
	],
	accent: {
		t: "group",
		transform: "translate(144 100)",
		children: [{ t: "rect", x: -26.5, y: -26.5, w: 53, h: 53, rx: 2, fill: pink, transform: "rotate(60)" }],
	},
};

/** Cryptography: six wires crossing from top to bottom. Pink: one wire, with its two end dots. */
const wire = (d: string, stroke: string): Shape => ({ t: "path", d, stroke, sw: 6, cap: "round" });
const CRYPTO: Scene = {
	w: W,
	h: H,
	paper: navy,
	shapes: [
		wire("M54 34C54 100 162 100 162 166", white),
		wire("M126 34C126 100 198 100 198 166", white),
		wire("M198 34C198 100 234 100 234 166", white),
		wire("M90 34C90 100 54 100 54 166", sky),
		wire("M234 34C234 100 126 100 126 166", sky),
		dot(54, 34, 7, white), dot(126, 34, 7, white), dot(198, 34, 7, white), dot(162, 166, 7, white), dot(198, 166, 7, white), dot(234, 166, 7, white),
		dot(90, 34, 7, sky), dot(234, 34, 7, sky), dot(54, 166, 7, sky), dot(126, 166, 7, sky),
	],
	accent: { t: "group", children: [wire("M162 34C162 100 90 100 90 166", pink), dot(162, 34, 7, pink), dot(90, 166, 7, pink)] },
};

/** The covers drawn for the library's tracks, by track id. */
export const DESIGNED_COVERS: Record<string, Scene> = {
	ostep: OSTEP,
	distsys: DISTSYS,
	dlpapers: DLPAPERS,
	inference: INFERENCE,
	analysis: ANALYSIS,
	fcla: FCLA,
	sicp: SICP,
	crypto: CRYPTO,
};
