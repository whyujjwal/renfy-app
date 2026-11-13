/** One vertical strip of ribbed glass: each shows a squeezed slice of the colour field. */
export type RibStrip = { left: string; width: string; backgroundSize: string; backgroundPosition: string };

const SQUEEZE = 0.5;

export function ribStrips(n: number): RibStrip[] {
	const count = Math.max(4, Math.round(n));
	const m = SQUEEZE;
	return Array.from({ length: count }, (_, i) => ({
		left: `${(i * 100) / count}%`,
		width: `calc(${100 / count}% + 0.6px)`,
		backgroundSize: `${count * m * 100}% 100%`,
		// The two end strips would otherwise slide past the picture's edge and leave a bare gap that
		// shows the glass's base colour; clamping keeps the picture covering the strip.
		backgroundPosition: `${Math.min(100, Math.max(0, (((i + 0.5) * m - 0.5) / (count * m - 1)) * 100)).toFixed(3)}% 0`,
	}));
}
