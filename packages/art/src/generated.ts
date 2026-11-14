/**
 * Covers for tracks that have no designed cover: a learner's own track, one the tutor builds, a
 * community track. The track id picks one of eight plain motifs, a paper, where the pink sits, and
 * a little more (counts, sizes, a tilt) so neighbours on a shelf differ. Same id, same cover.
 *
 * Each motif follows the designed covers' rules: flat shapes on generous paper, at most two inks
 * besides pink, both chosen to read on the paper, and exactly one pink element, the point of it.
 */
import { INK, PAPERS, type Paper } from "./inks.ts";
import type { Scene, Shape } from "./scene.ts";

/** The same string hash as `trackColor` in @renfy/tokens (copied: tokens keeps it private). */
export function hash(text: string): number {
	let h = 0;
	for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) >>> 0;
	return h;
}

/** A tiny seeded generator (mulberry32): numbers in [0, 1), the same ones for the same seed. */
export function seeded(seed: number): () => number {
	let a = seed >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

/** The two inks that read on each paper: `ink` for lines and small marks, `ink2` for the rest. */
export const INKS_ON: Record<Paper, { ink: string; ink2: string }> = {
	[INK.palerSky]: { ink: INK.navy, ink2: INK.sky },
	[INK.paleSky]: { ink: INK.navy, ink2: INK.sky },
	[INK.sky]: { ink: INK.navy, ink2: INK.white },
	[INK.deepSky]: { ink: INK.white, ink2: INK.navy },
	// Navy cannot read on navy, so the dark paper takes white and sky, as the inference and crypto covers do.
	[INK.navy]: { ink: INK.white, ink2: INK.sky },
};

export interface Kit {
	rand: () => number;
	ink: string;
	ink2: string;
}
export interface Drawing {
	shapes: Shape[];
	accent: Shape;
}

/** Rounds to one decimal, which keeps scenes small and easy to read. */
export const r1 = (n: number) => Math.round(n * 10) / 10;
/** A whole number from `lo` to `hi`, both included. */
export const int = (rand: () => number, lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1));
/** A number between `lo` and `hi`, to one decimal. */
export const between = (rand: () => number, lo: number, hi: number) => r1(lo + rand() * (hi - lo));
/** The point `r` from (cx, cy) at `deg` degrees (0 is to the right, 90 is down). */
export const polar = (cx: number, cy: number, r: number, deg: number) => {
	const a = (deg * Math.PI) / 180;
	return { x: r1(cx + r * Math.cos(a)), y: r1(cy + r * Math.sin(a)) };
};

/** Rings: a core with orbits round it and a planet on one of them. Pink: the planet. */
function rings({ rand, ink, ink2 }: Kit): Drawing {
	const cx = r1(144 + between(rand, -32, 32));
	const cy = 100;
	const n = int(rand, 2, 4);
	const core = int(rand, 14, 20);
	const first = core + int(rand, 16, 22);
	const gap = Math.min(between(rand, 16, 24), (82 - first) / (n - 1));
	const radii = Array.from({ length: n }, (_, i) => r1(first + gap * i));
	const orbit = int(rand, 0, n - 1);
	const angle = between(rand, 0, 360);
	const moonOrbit = (orbit + 1 + int(rand, 0, n - 2)) % n;
	const moon = polar(cx, cy, radii[moonOrbit]!, angle + between(rand, 110, 250));
	const planet = polar(cx, cy, radii[orbit]!, angle);
	return {
		shapes: [
			{ t: "group", opacity: 0.55, children: radii.map((r): Shape => ({ t: "circle", cx, cy, r, stroke: ink, sw: 2 })) },
			{ t: "circle", cx, cy, r: core, fill: ink2 },
			{ t: "circle", cx: moon.x, cy: moon.y, r: 6, fill: ink },
		],
		accent: { t: "circle", cx: planet.x, cy: planet.y, r: int(rand, 8, 10), fill: INK.pink },
	};
}

/** Steps: a staircase standing on a line, with a ball resting on one tread. Pink: the ball. */
function steps({ rand, ink, ink2 }: Kit): Drawing {
	const n = int(rand, 4, 6);
	const left = 56;
	const right = 232;
	const base = 156;
	const run = (right - left) / n;
	const rise = (between(rand, 80, 100) - 12) / n;
	const upToRight = rand() < 0.5;
	const height = (i: number) => r1(12 + rise * (upToRight ? i + 1 : n - i));
	let d = `M${left} ${base}`;
	for (let i = 0; i < n; i++) d += `V${r1(base - height(i))}H${r1(left + run * (i + 1))}`;
	d += `V${base}Z`;
	const tread = int(rand, 0, n - 1);
	const ball = r1(Math.min(run * 0.3, 11));
	return {
		shapes: [
			{ t: "path", d, fill: ink2 },
			{ t: "path", d: `M${left - 28} ${base}H${right + 28}`, stroke: ink, sw: 3, cap: "round" },
		],
		accent: { t: "circle", cx: r1(left + run * (tread + 0.5)), cy: r1(base - height(tread) - ball), r: ball, fill: INK.pink },
	};
}

/** Grid: rows of cells, one row filled in up to the cell being worked on. Pink: that cell. */
function grid({ rand, ink, ink2 }: Kit): Drawing {
	const cols = int(rand, 5, 7);
	const rows = int(rand, 3, 4);
	const cell = int(rand, 16, 20);
	const gap = int(rand, 10, 14);
	const x0 = r1(144 - (cols * cell + (cols - 1) * gap) / 2);
	const y0 = r1(100 - (rows * cell + (rows - 1) * gap) / 2);
	const row = int(rand, 0, rows - 1);
	const col = int(rand, 1, cols - 1);
	const at = (c: number, r: number, fill: string): Shape => ({ t: "rect", x: r1(x0 + c * (cell + gap)), y: r1(y0 + r * (cell + gap)), w: cell, h: cell, rx: 3, fill });
	const shapes: Shape[] = [];
	for (let r = 0; r < rows; r++)
		for (let c = 0; c < cols; c++) if (r !== row || c !== col) shapes.push(at(c, r, r === row && c < col ? ink : ink2));
	return { shapes, accent: at(col, row, INK.pink) };
}

/**
 * A sine wave as cubic curves, `halves` half-periods of length `half`, starting upward unless
 * `flip`. Each quarter period uses the standard cubic fit to a quarter sine.
 */
function sine(left: number, cy: number, halves: number, half: number, amp: number, flip: boolean): string {
	const q = half / 2;
	const a = 0.3261;
	const b = 0.6381;
	const lift = 0.5123;
	let d = `M${r1(left)} ${r1(cy)}`;
	for (let i = 0; i < halves; i++) {
		const s = (i % 2 === 0) !== flip ? -1 : 1;
		const x = left + i * half;
		const peak = r1(cy + s * amp);
		const knee = r1(cy + s * lift * amp);
		d += `C${r1(x + a * q)} ${knee} ${r1(x + b * q)} ${peak} ${r1(x + q)} ${peak}`;
		d += `C${r1(x + q + (1 - b) * q)} ${peak} ${r1(x + q + (1 - a) * q)} ${knee} ${r1(x + half)} ${r1(cy)}`;
	}
	return d;
}

/** Wave: a wave with a second one beside it or twisted round it. Pink: a dot on one of its peaks. */
function wave({ rand, ink, ink2 }: Kit): Drawing {
	const halves = int(rand, 3, 5);
	const left = 44;
	const half = 200 / halves;
	const amp = between(rand, 22, 32);
	const twisted = rand() < 0.5;
	const cy = twisted ? 100 : 86;
	const crest = int(rand, 0, halves - 1);
	return {
		shapes: [
			twisted
				? { t: "path", d: sine(left, cy, halves, half, amp, true), stroke: ink2, sw: 5, cap: "round" }
				: { t: "path", d: sine(left, cy + 30, halves, half, amp, false), stroke: ink2, sw: 3, cap: "round" },
			{ t: "path", d: sine(left, cy, halves, half, amp, false), stroke: ink, sw: 5, cap: "round" },
		],
		accent: { t: "circle", cx: r1(left + half * (crest + 0.5)), cy: r1(cy + (crest % 2 === 0 ? -amp : amp)), r: int(rand, 8, 10), fill: INK.pink },
	};
}

/** Stack: slabs piled on each other, a little uneven, the pile slightly turned. Pink: one slab. */
function stack({ rand, ink, ink2 }: Kit): Drawing {
	const n = int(rand, 4, 6);
	const h = 16;
	const gap = 7;
	const top = 100 - (n * h + (n - 1) * gap) / 2;
	const turn = `rotate(${between(rand, -6, 6)} 144 100)`;
	const firstInk = rand() < 0.5;
	const pinkSlab = int(rand, 0, n - 1);
	const slabs = Array.from({ length: n }, (_, i): Shape => {
		const w = between(rand, 112, 184);
		const fill = i === pinkSlab ? INK.pink : (i % 2 === 0) === firstInk ? ink : ink2;
		return { t: "rect", x: r1(144 - w / 2 + between(rand, -10, 10)), y: r1(top + i * (h + gap)), w, h, rx: 3, fill };
	});
	return {
		shapes: [{ t: "group", transform: turn, children: slabs.filter((_, i) => i !== pinkSlab) }],
		accent: { t: "group", transform: turn, children: [slabs[pinkSlab]!] },
	};
}

/** Fan: blades opening from a pivot, standing up or hanging down. Pink: one blade. */
function fan({ rand, ink, ink2 }: Kit): Drawing {
	const n = int(rand, 4, 6);
	// Blades at least 16 degrees apart and starting well clear of the pivot, so they never crowd.
	const spread = Math.max(between(rand, 64, 100), 16 * (n - 1));
	const tilt = between(rand, -(56 - spread / 2), 56 - spread / 2);
	const down = rand() < 0.35;
	const px = r1(144 + between(rand, -20, 20));
	const py = down ? 34 : 166;
	const reach = int(rand, 104, 122);
	const chosen = int(rand, 0, n - 1);
	const blade = (i: number, stroke: string): Shape => {
		const deg = (down ? 90 : -90) + tilt - spread / 2 + (spread * i) / (n - 1);
		const from = polar(px, py, 38, deg);
		const to = polar(px, py, reach, deg);
		return { t: "path", d: `M${from.x} ${from.y}L${to.x} ${to.y}`, stroke, sw: 6, cap: "round" };
	};
	return {
		shapes: [
			...Array.from({ length: n }, (_, i) => i).filter((i) => i !== chosen).map((i) => blade(i, ink)),
			{ t: "circle", cx: px, cy: py, r: 14, fill: ink2 },
		],
		accent: blade(chosen, INK.pink),
	};
}

/** Dots: a triangle of dots with one path picked out from the apex down. Pink: where the path ends. */
function dots({ rand, ink, ink2 }: Kit): Drawing {
	const rows = int(rand, 4, 6);
	const r = rows === 6 ? 7 : rows === 5 ? 8 : 9;
	const step = r * 2 + between(rand, 7, 11);
	const rowH = step * 0.866;
	const apexUp = rand() < 0.6;
	const top = 100 - ((rows - 1) * rowH) / 2;
	const at = (row: number, i: number) => ({
		cx: r1(144 + (i - row / 2) * step),
		cy: r1(apexUp ? top + row * rowH : top + (rows - 1 - row) * rowH),
	});
	// The path drops one row at a time, going left or right, to a dot on the last row.
	const end = int(rand, 0, rows - 1);
	const path = [0];
	for (let row = 1, rights = end; row < rows; row++) {
		const right = rand() < rights / (rows - row) ? 1 : 0;
		rights -= right;
		path.push(path[row - 1]! + right);
	}
	const shapes: Shape[] = [];
	for (let row = 0; row < rows; row++)
		for (let i = 0; i <= row; i++) {
			if (row === rows - 1 && i === end) continue;
			shapes.push({ t: "circle", ...at(row, i), r, fill: path[row] === i ? ink : ink2 });
		}
	return { shapes, accent: { t: "circle", ...at(rows - 1, end), r: r + 1, fill: INK.pink } };
}

/** Weave: a patch of tape woven over and under, the cloth slightly turned. Pink: one thread. */
function weave({ rand, ink, ink2 }: Kit): Drawing {
	const cols = int(rand, 3, 4);
	const rows = 3;
	const w = int(rand, 24, 28);
	const pitch = w + int(rand, 7, 10);
	const xs = Array.from({ length: cols }, (_, i) => r1(144 + (i - (cols - 1) / 2) * pitch));
	const ys = Array.from({ length: rows }, (_, j) => r1(100 + (j - (rows - 1) / 2) * pitch));
	const hang = 16;
	const left = r1(xs[0]! - w / 2 - hang);
	const right = r1(xs[cols - 1]! + w / 2 + hang);
	const top = r1(ys[0]! - w / 2 - hang);
	const bottom = r1(ys[rows - 1]! + w / 2 + hang);
	const turn = `rotate(${between(rand, -6, 6)} 144 100)`;
	const pinkRow = int(rand, 0, rows - 1);
	const shift = int(rand, 0, 1);
	/** Whether horizontal thread `j` goes over vertical strip `i` where they cross; neighbouring rows alternate. */
	const over = (i: number, j: number) => (i + j + shift) % 2 === 0;
	const strip = (x0: number, x1: number, y: number, fill: string): Shape => ({ t: "rect", x: r1(x0), y: r1(y - w / 2), w: r1(x1 - x0), h: w, fill });
	// The plain threads: each horizontal laid in full, the verticals on top, then a patch of the horizontal
	// wherever it goes over. A patch runs half a unit past the crossing, so no seam shows at the edges.
	const cloth: Shape[] = [];
	for (let j = 0; j < rows; j++) if (j !== pinkRow) cloth.push(strip(left, right, ys[j]!, ink2));
	for (const x of xs) cloth.push({ t: "rect", x: r1(x - w / 2), y: top, w, h: r1(bottom - top), fill: ink });
	for (let j = 0; j < rows; j++)
		if (j !== pinkRow) xs.forEach((x, i) => over(i, j) && cloth.push(strip(x - w / 2 - 0.5, x + w / 2 + 0.5, ys[j]!, ink2)));
	// The pink thread is drawn last, on top of everything, so it is laid in pieces. Where it goes over a
	// strip, the current piece simply runs on across it. Where the strip goes over it, the piece stops at
	// the strip's edge and the next one starts past it, leaving the strip showing.
	const pieces: Shape[] = [];
	let from = left;
	xs.forEach((x, i) => {
		if (over(i, pinkRow)) return; // the pink goes over this strip: no cut, the piece runs across it
		pieces.push(strip(from, x - w / 2 + 0.5, ys[pinkRow]!, INK.pink));
		from = x + w / 2 - 0.5;
	});
	pieces.push(strip(from, right, ys[pinkRow]!, INK.pink));
	return {
		shapes: [{ t: "group", transform: turn, children: cloth }],
		accent: { t: "group", transform: turn, children: pieces },
	};
}

const MOTIFS = [rings, steps, grid, wave, stack, fan, dots, weave] as const;

/** A cover for any track id: the same id always gives the same cover. */
export function generatedCover(id: string): Scene {
	// A key from `coverKey` ("~" and the hash in base 36) draws what the id it came from draws.
	const h = id.startsWith("~") ? parseInt(id.slice(1), 36) >>> 0 : hash(id);
	const rand = seeded(h);
	const paper = PAPERS[Math.floor(rand() * PAPERS.length)]!;
	const motif = MOTIFS[h % MOTIFS.length]!;
	const { shapes, accent } = motif({ rand, ...INKS_ON[paper] });
	return { w: 288, h: 200, paper, shapes, accent };
}
