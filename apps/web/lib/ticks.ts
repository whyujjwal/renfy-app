/**
 * Rep ticks: `total` slots, the first `done` filled from the left.
 * `total` is rounded and clamped to 1..60; `done` is rounded and clamped to 0..total.
 */
export function tickStates(total: number, done: number): boolean[] {
	const safeTotal = Math.min(60, Math.max(1, Math.round(Number.isFinite(total) ? total : 1)));
	const safeDone = Math.min(safeTotal, Math.max(0, Math.round(Number.isFinite(done) ? done : 0)));
	return Array.from({ length: safeTotal }, (_, i) => i < safeDone);
}
