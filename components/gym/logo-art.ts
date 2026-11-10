/**
 * THE RENFY LOGO, drawn flat (2026-11-10: the owner found the 3D one "too
 * 3dish"). Still a one-eyed R whose leg is a dumbbell: a blue stem, a coral
 * bowl with a white eye, an ink bar and two plates. No shading, no shadow.
 *
 * Pure data on a 100 x 100 grid, safe to import anywhere. RenfyLogo draws it
 * in the app (its pupil follows the pointer); scripts/render-logo.mjs turns
 * it into the app icon and the Dock icon.
 */

export const LOGO_COLORS = {
	stem: "#2f5bff",
	bowl: "#ff6b4a",
	bigPlate: "#ffc53d",
	smallPlate: "#2cc69a",
	ink: "#1b1d26",
	eye: "#ffffff",
} as const;

/** The leg's slope, in degrees (0 would point straight right). */
const ANGLE = 47;
const DIR = [Math.cos((ANGLE * Math.PI) / 180), Math.sin((ANGLE * Math.PI) / 180)] as const;
const along = (p: readonly [number, number], t: number): [number, number] => [round(p[0] + DIR[0] * t), round(p[1] + DIR[1] * t)];
function round(n: number): number {
	return Math.round(n * 100) / 100;
}

const LEG_FROM = [45, 53] as const;
const LEG_TO = along(LEG_FROM, 30);

export interface LogoPlate {
	cx: number;
	cy: number;
	w: number;
	h: number;
	color: string;
}

export const LOGO = {
	stem: { x: 20, y: 17, w: 19, h: 69 },
	/** The bowl: a half disc that starts in the middle of the stem, its top corner rounded. */
	bowl: "M35.5 10 h2 a25 25 0 0 1 0 50 h-8 v-44 a6 6 0 0 1 6 -6 z",
	eye: { cx: 43.5, cy: 35, r: 11.5 },
	/** The pupil's size, where it rests (looking at the page) and how far it can travel. */
	pupil: { r: 6, rest: { x: 2.6, y: 0.4 }, reach: 3.6, glint: { x: -1.6, y: -1.7, r: 1.85 } },
	leg: { from: LEG_FROM, to: LEG_TO, width: 8 },
	angle: ANGLE,
	/** Drawn in this order: the small plate sits behind the big one. */
	plates: [
		{ ...xy(along(LEG_TO, 9)), w: 8, h: 21, color: LOGO_COLORS.smallPlate },
		{ ...xy(LEG_TO), w: 12, h: 32, color: LOGO_COLORS.bigPlate },
	] as readonly LogoPlate[],
} as const;

function xy([cx, cy]: [number, number]): { cx: number; cy: number } {
	return { cx, cy };
}

/** A plate's rectangle, upright, before it is turned square to the bar. */
export function plateRect(p: LogoPlate): { x: number; y: number; width: number; height: number; rx: number; transform: string } {
	return { x: p.cx - p.w / 2, y: p.cy - p.h / 2, width: p.w, height: p.h, rx: p.w / 2, transform: `rotate(${LOGO.angle} ${p.cx} ${p.cy})` };
}

/**
 * The logo as a standalone SVG document (for the icon renderer). `bar` is
 * the leg's colour; in the app it follows the text colour instead.
 */
export function renfyLogoSvg({ bar = LOGO_COLORS.ink, size = 100 }: { bar?: string; size?: number } = {}): string {
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="${size}" height="${size}">${logoBody(bar)}</svg>`;
}

/** The logo's shapes as SVG markup, without the outer <svg>. */
export function logoBody(bar: string = LOGO_COLORS.ink): string {
	const { stem, eye, pupil, leg } = LOGO;
	const plate = (p: LogoPlate) => {
		const r = plateRect(p);
		return `<rect x="${r.x}" y="${r.y}" width="${r.width}" height="${r.height}" rx="${r.rx}" fill="${p.color}" transform="${r.transform}"/>`;
	};
	const px = eye.cx + pupil.rest.x;
	const py = eye.cy + pupil.rest.y;
	return [
		`<path d="M${leg.from.join(" ")} L${leg.to.join(" ")}" stroke="${bar}" stroke-width="${leg.width}" stroke-linecap="round"/>`,
		...LOGO.plates.map(plate),
		`<rect x="${stem.x}" y="${stem.y}" width="${stem.w}" height="${stem.h}" rx="${stem.w / 2}" fill="${LOGO_COLORS.stem}"/>`,
		`<path d="${LOGO.bowl}" fill="${LOGO_COLORS.bowl}"/>`,
		`<circle cx="${eye.cx}" cy="${eye.cy}" r="${eye.r}" fill="${LOGO_COLORS.eye}"/>`,
		`<circle cx="${px}" cy="${py}" r="${pupil.r}" fill="${LOGO_COLORS.ink}"/>`,
		`<circle cx="${px + pupil.glint.x}" cy="${py + pupil.glint.y}" r="${pupil.glint.r}" fill="${LOGO_COLORS.eye}"/>`,
	].join("");
}
