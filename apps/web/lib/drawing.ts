/**
 * The drawing pad's pure half. A sheet is a fixed 1200 by 720 area; strokes are lists of points on it, so the picture
 * is the same whatever size the screen shows it at. Adapted from the LearnHarness "Drawing Pad" plugin, which
 * also erases whole strokes, undoes one stroke at a time, and caps what it sends at 2000 pixels either way.
 */
export const SHEET = { width: 1200, height: 720 } as const;
export const PEN_WIDTH = 3;
export const ERASER_RADIUS = 14;
/** The picture is sent at this fraction of the sheet. Half keeps a picture small and still easy to read. */
export const SEND_SCALE = 0.5;
export const MAX_SIDE = 2000;

export interface Point {
	x: number;
	y: number;
}
export interface Stroke {
	points: Point[];
}

export const hasInk = (strokes: readonly Stroke[]) => strokes.some((s) => s.points.length > 0);
export const undo = (strokes: readonly Stroke[]): Stroke[] => strokes.slice(0, -1);

function distanceToSegment(p: Point, a: Point, b: Point): number {
	const dx = b.x - a.x;
	const dy = b.y - a.y;
	const len2 = dx * dx + dy * dy;
	const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
	return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** Remove every stroke that comes within `radius` of the point. */
export function eraseAt(strokes: readonly Stroke[], at: Point, radius: number): Stroke[] {
	return strokes.filter((s) => {
		if (s.points.length === 1) return Math.hypot(at.x - s.points[0]!.x, at.y - s.points[0]!.y) > radius;
		for (let i = 1; i < s.points.length; i++) if (distanceToSegment(at, s.points[i - 1]!, s.points[i]!) <= radius) return false;
		return true;
	});
}

/** The size of the picture to send: scaled, then kept inside the cap with its shape. */
export function exportSize(width: number, height: number, scale: number): { width: number; height: number } {
	let w = width * scale;
	let h = height * scale;
	const over = Math.max(w, h) / MAX_SIDE;
	if (over > 1) {
		w /= over;
		h /= over;
	}
	return { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) };
}

/** Paint the strokes onto a 2D canvas context that is already scaled to the sheet. */
export function paint(ctx: CanvasRenderingContext2D, strokes: readonly Stroke[], ink: string): void {
	ctx.lineCap = "round";
	ctx.lineJoin = "round";
	ctx.strokeStyle = ink;
	ctx.fillStyle = ink;
	ctx.lineWidth = PEN_WIDTH;
	for (const s of strokes) {
		const [first, ...rest] = s.points;
		if (!first) continue;
		if (rest.length === 0) {
			ctx.beginPath();
			ctx.arc(first.x, first.y, PEN_WIDTH / 2, 0, Math.PI * 2);
			ctx.fill();
			continue;
		}
		ctx.beginPath();
		ctx.moveTo(first.x, first.y);
		for (const p of rest) ctx.lineTo(p.x, p.y);
		ctx.stroke();
	}
}

/** The strokes as a PNG, base64 without a prefix, or null when there is nothing to send. Colours come from the page. */
export function exportPng(strokes: readonly Stroke[], ink: string, background: string, scale = SEND_SCALE): string | null {
	if (!hasInk(strokes)) return null;
	const size = exportSize(SHEET.width, SHEET.height, scale);
	const canvas = document.createElement("canvas");
	canvas.width = size.width;
	canvas.height = size.height;
	const ctx = canvas.getContext("2d");
	if (!ctx) return null;
	ctx.fillStyle = background;
	ctx.fillRect(0, 0, size.width, size.height);
	ctx.scale(size.width / SHEET.width, size.height / SHEET.height);
	paint(ctx, strokes, ink);
	return canvas.toDataURL("image/png").replace(/^data:image\/png;base64,/, "");
}
