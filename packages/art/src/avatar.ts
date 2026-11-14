/**
 * Profile pictures: a small square print for a person, drawn from a key. The key picks one of
 * eight plain motifs, a paper, and a little more (counts, sizes, a turn), so two people rarely
 * look alike. Same key, same picture.
 *
 * The rules are the covers' rules: flat shapes on generous paper, at most two inks besides pink,
 * both chosen to read on the paper, and exactly one pink element. The picture is shown in a
 * circle, so everything that matters stays well inside it.
 */
import { between, hash, INKS_ON, int, polar, r1, seeded, type Drawing, type Kit } from "./generated.ts";
import { INK, PAPERS } from "./inks.ts";
import type { Scene, Shape } from "./scene.ts";

const SIZE = 96;
/** The centre of the picture. */
const C = SIZE / 2;
const AT_CENTRE = `translate(${C} ${C})`;

/** Orbit: a core, one ring and a planet on it. Pink: the planet. */
function orbit({ rand, ink, ink2 }: Kit): Drawing {
	const core = int(rand, 11, 15);
	const ring = int(rand, 25, 29);
	const planet = polar(C, C, ring, between(rand, 0, 360));
	return {
		shapes: [
			{ t: "group", opacity: 0.6, children: [{ t: "circle", cx: C, cy: C, r: ring, stroke: ink, sw: 2.5 }] },
			{ t: "circle", cx: C, cy: C, r: core, fill: ink2 },
		],
		accent: { t: "circle", cx: planet.x, cy: planet.y, r: int(rand, 6, 8), fill: INK.pink },
	};
}

/** Squares: three squares, each turned a little further than the one under it. Pink: the smallest. */
function squares({ rand, ink, ink2 }: Kit): Drawing {
	const turn = int(rand, 9, 20) * (rand() < 0.5 ? -1 : 1);
	const square = (half: number, rx: number, fill: string, deg: number): Shape => ({ t: "rect", x: -half, y: -half, w: half * 2, h: half * 2, rx, fill, transform: `rotate(${deg})` });
	return {
		shapes: [{ t: "group", transform: AT_CENTRE, children: [square(25, 5, ink2, 0), square(18, 4, ink, turn)] }],
		accent: { t: "group", transform: AT_CENTRE, children: [square(10.5, 3, INK.pink, turn * 2)] },
	};
}

/** Petals: a ring of discs round a middle. Pink: the middle. */
function petals({ rand, ink, ink2 }: Kit): Drawing {
	const n = int(rand, 3, 4) * 2;
	const start = between(rand, 0, 360);
	const reach = int(rand, 19, 22);
	const size = r1(Math.min(10.5, ((Math.PI * reach) / n) * 0.9));
	const discs = Array.from({ length: n }, (_, i): Shape => {
		const p = polar(C, C, reach, start + (360 / n) * i);
		return { t: "circle", cx: p.x, cy: p.y, r: size, fill: i % 2 === 0 ? ink2 : ink };
	});
	return { shapes: discs, accent: { t: "circle", cx: C, cy: C, r: int(rand, 8, 10), fill: INK.pink } };
}

/** Bars: a few upright bars of different heights, as a voice looks on a meter. Pink: one bar. */
function bars({ rand, ink, ink2 }: Kit): Drawing {
	const n = int(rand, 4, 5);
	const w = n === 4 ? 9 : 7.5;
	const gap = n === 4 ? 5 : 4;
	const x0 = C - (n * w + (n - 1) * gap) / 2;
	const pink = int(rand, 0, n - 1);
	const all = Array.from({ length: n }, (_, i): Shape => {
		// The outer bars are shorter, so the corners stay inside the round frame.
		const outer = i === 0 || i === n - 1;
		const h = int(rand, outer ? 14 : 24, outer ? 30 : 46);
		return { t: "rect", x: r1(x0 + i * (w + gap)), y: r1(C - h / 2), w, h, rx: r1(w / 2), fill: i === pink ? INK.pink : i % 2 === 0 ? ink2 : ink };
	});
	return { shapes: all.filter((_, i) => i !== pink), accent: all[pink]! };
}

/** Arcs: two half rings, one inside the other, over a dot. Pink: the dot. */
function arcs({ rand, ink, ink2 }: Kit): Drawing {
	const turn = int(rand, 0, 7) * 45;
	const place = `${AT_CENTRE} rotate(${turn}) translate(0 8)`;
	const arc = (r: number, stroke: string): Shape => ({ t: "path", d: `M${-r} 0A${r} ${r} 0 0 1 ${r} 0`, stroke, sw: 6.5, cap: "round" });
	return {
		shapes: [{ t: "group", transform: place, children: [arc(27, ink2), arc(16, ink)] }],
		accent: { t: "group", transform: place, children: [{ t: "circle", cx: 0, cy: 0, r: 6, fill: INK.pink }] },
	};
}

/** Dots: three rows of three. Pink: one of them. */
function dots({ rand, ink, ink2 }: Kit): Drawing {
	const gap = int(rand, 15, 17);
	const pink = int(rand, 0, 8);
	const all = Array.from({ length: 9 }, (_, i): Shape => {
		const fill = i === pink ? INK.pink : rand() < 0.5 ? ink : ink2;
		return { t: "circle", cx: C + ((i % 3) - 1) * gap, cy: C + (Math.floor(i / 3) - 1) * gap, r: 5.5, fill };
	});
	return { shapes: all.filter((_, i) => i !== pink), accent: all[pink]! };
}

/** Peaks: two hills, one in front of the other, and a sun. Pink: the sun. */
function peaks({ rand, ink, ink2 }: Kit): Drawing {
	const lean = between(rand, -5, 5);
	const floor = C + 18;
	const far = `M${C - 28} ${floor}L${r1(C - 7 + lean)} ${C - 14}L${C + 16} ${floor}Z`;
	const near = `M${C - 4} ${floor}L${r1(C + 13 + lean)} ${C - 1}L${C + 28} ${floor}Z`;
	const sunOnLeft = rand() < 0.5;
	return {
		shapes: [
			{ t: "path", d: far, fill: ink2 },
			{ t: "path", d: near, fill: ink },
		],
		accent: { t: "circle", cx: sunOnLeft ? C - 19 : C + 19, cy: C - 15, r: int(rand, 6, 7), fill: INK.pink },
	};
}

/** Halves: a disc cut in two with the halves slid apart, and a dot in the gap it leaves. Pink: the dot. */
function halves({ rand, ink, ink2 }: Kit): Drawing {
	const turn = int(rand, 0, 11) * 30;
	const r = 24;
	const slide = int(rand, 5, 8);
	const place = `${AT_CENTRE} rotate(${turn})`;
	const half = (over: boolean, fill: string): Shape => ({
		t: "group",
		transform: `translate(${over ? -slide : slide} 0)`,
		children: [{ t: "path", d: `M${-r} 0A${r} ${r} 0 0 ${over ? 1 : 0} ${r} 0Z`, fill }],
	});
	return {
		shapes: [{ t: "group", transform: place, children: [half(true, ink2), half(false, ink)] }],
		accent: { t: "group", transform: place, children: [{ t: "circle", cx: r - 3, cy: -r + 9, r: 5.5, fill: INK.pink }] },
	};
}

const MOTIFS = [orbit, squares, petals, bars, arcs, dots, peaks, halves] as const;

/** A profile picture for any key: the same key always gives the same picture. */
export function avatarScene(key: string): Scene {
	const rand = seeded(hash(`avatar:${key}`));
	// Both come from the generator, so the paper does not follow the motif.
	const paper = PAPERS[Math.floor(rand() * PAPERS.length)]!;
	const motif = MOTIFS[Math.floor(rand() * MOTIFS.length)]!;
	const { shapes, accent } = motif({ rand, ...INKS_ON[paper] });
	return { w: SIZE, h: SIZE, paper, shapes, accent };
}
