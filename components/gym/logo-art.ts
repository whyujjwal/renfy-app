/**
 * THE RENFY LOGO (redrawn from scratch on 2026-11-10: the owner asked for
 * "something simple and minimalistic"). Two shapes make a lowercase r: a
 * post and a ball. One colour, no detail.
 *
 * Pure data on a 100 x 100 grid, safe to import anywhere. RenfyLogo draws it
 * in the app; scripts/render-logo.mjs turns it into the app icon and the Dock
 * icon (a white mark on a blue tile).
 */

export const LOGO_BLUE = "#2f5bff";

export const LOGO = {
	/** The post: the r's stem, a rounded bar. */
	post: { x: 22.5, y: 29, w: 19, h: 52 },
	/** The ball: the r's shoulder, sitting just clear of the post. */
	ball: { cx: 62.5, cy: 34, r: 15 },
} as const;

/** How much of a tile the mark fills (the icons). */
export const TILE_MARK_SCALE = 0.82;

/** The logo's two shapes as SVG markup, without the outer <svg>. */
export function logoBody(color: string = LOGO_BLUE): string {
	const { post, ball } = LOGO;
	return (
		`<rect x="${post.x}" y="${post.y}" width="${post.w}" height="${post.h}" rx="${post.w / 2}" fill="${color}"/>` +
		`<circle cx="${ball.cx}" cy="${ball.cy}" r="${ball.r}" fill="${color}"/>`
	);
}

/** The logo on its own as a standalone SVG document. */
export function renfyLogoSvg({ color = LOGO_BLUE, size = 100 }: { color?: string; size?: number } = {}): string {
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="${size}" height="${size}">${logoBody(color)}</svg>`;
}

/** The mark in white on a blue rounded square, filling the 100 x 100 grid (the icons). */
export function tileBody(): string {
	const at = (100 * (1 - TILE_MARK_SCALE)) / 2;
	return `<rect width="100" height="100" rx="23" fill="${LOGO_BLUE}"/><g transform="translate(${at} ${at}) scale(${TILE_MARK_SCALE})">${logoBody("#ffffff")}</g>`;
}
