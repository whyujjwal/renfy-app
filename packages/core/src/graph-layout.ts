/**
 * Where things go on the graph canvas, and how the view moves. Pure, deterministic, no DOM.
 *
 * The old app used d3-force for layout. This is a small force layout of its own with the same
 * ideas: links are springs, nodes push each other apart, a weak pull keeps the graph together,
 * and nodes of one cluster are drawn toward their centre. A graph that has been laid out before
 * keeps its shape: nodes that have a saved place are tied to it, and a new node starts next to a
 * neighbour. The same input always gives the same picture.
 */
import type { GraphEdge, Position } from "./graph.ts";

export interface LayoutInput {
	ids: readonly string[];
	edges: readonly GraphEdge[];
	clusters?: ReadonlyArray<{ id: string; members: readonly string[] }>;
	/** Places from an earlier layout. Nodes here stay close to them. */
	anchors?: Readonly<Record<string, Position>>;
	/** Places that do not change. */
	pinned?: Readonly<Record<string, Position>>;
}

const LINK_DISTANCE = 70;
const LINK_STRENGTH = 0.06;
const REPULSION = 2400;
const GRAVITY = 0.012;
const CLUSTER_PULL = 0.035;
const ANCHOR_PULL = 0.09;
const GOLDEN = 2.399963;

function hashOf(id: string): number {
	let h = 2166136261;
	for (let i = 0; i < id.length; i++) {
		h ^= id.charCodeAt(i);
		h = Math.imul(h, 16777619);
	}
	return (h >>> 0) / 4294967296;
}

/** Work out a place for every node. */
export function layoutGraph(input: LayoutInput): Record<string, Position> {
	const ids = [...input.ids].sort();
	const n = ids.length;
	if (n === 0) return {};
	const index = new Map(ids.map((id, i) => [id, i]));
	const links: Array<[number, number]> = [];
	for (const e of input.edges) {
		const a = index.get(e.from);
		const b = index.get(e.to);
		if (a !== undefined && b !== undefined && a !== b) links.push([a, b]);
	}
	const neighbours: number[][] = ids.map(() => []);
	for (const [a, b] of links) {
		neighbours[a]!.push(b);
		neighbours[b]!.push(a);
	}

	const x = new Float64Array(n);
	const y = new Float64Array(n);
	const anchored = new Uint8Array(n);
	const ax = new Float64Array(n);
	const ay = new Float64Array(n);
	const fixed = new Uint8Array(n);

	ids.forEach((id, i) => {
		const pin = input.pinned?.[id];
		const anchor = input.anchors?.[id];
		if (pin) {
			x[i] = pin.x;
			y[i] = pin.y;
			fixed[i] = 1;
		} else if (anchor) {
			x[i] = ax[i] = anchor.x;
			y[i] = ay[i] = anchor.y;
			anchored[i] = 1;
		}
	});
	// New nodes: next to a placed neighbour when there is one, else along a spiral.
	let spiral = 0;
	ids.forEach((id, i) => {
		if (fixed[i] || anchored[i]) return;
		const placed = neighbours[i]!.filter((j) => fixed[j] || anchored[j]);
		const angle = hashOf(id) * Math.PI * 2;
		if (placed.length > 0) {
			const cx = placed.reduce((s, j) => s + x[j]!, 0) / placed.length;
			const cy = placed.reduce((s, j) => s + y[j]!, 0) / placed.length;
			x[i] = cx + Math.cos(angle) * LINK_DISTANCE * 0.6;
			y[i] = cy + Math.sin(angle) * LINK_DISTANCE * 0.6;
		} else {
			const r = 28 * Math.sqrt(spiral + 1);
			x[i] = Math.cos(spiral * GOLDEN) * r;
			y[i] = Math.sin(spiral * GOLDEN) * r;
			spiral++;
		}
	});

	const clusterOf: number[] = ids.map(() => -1);
	const groups: number[][] = [];
	for (const c of input.clusters ?? []) {
		const members = c.members.map((m) => index.get(m)).filter((m): m is number => m !== undefined);
		if (members.length < 2) continue;
		const g = groups.length;
		groups.push(members);
		for (const m of members) clusterOf[m] = g;
	}

	const incremental = anchored.some((v) => v === 1);
	const steps = Math.round(Math.min(300, Math.max(60, 320 - n / 3)) * (incremental ? 0.6 : 1));
	const vx = new Float64Array(n);
	const vy = new Float64Array(n);
	for (let step = 0; step < steps; step++) {
		const alpha = Math.max(0.02, Math.pow(0.02, step / steps));
		// Nodes push each other apart.
		for (let i = 0; i < n; i++) {
			for (let j = i + 1; j < n; j++) {
				let dx = x[i]! - x[j]!;
				let dy = y[i]! - y[j]!;
				let d2 = dx * dx + dy * dy;
				if (d2 < 1) {
					const nudge = (hashOf(ids[i]! + ids[j]!) - 0.5) * 2;
					dx = nudge;
					dy = 1 - Math.abs(nudge);
					d2 = 1;
				}
				if (d2 > 250_000) continue;
				const f = (REPULSION * alpha) / d2;
				const d = Math.sqrt(d2);
				const fx = (dx / d) * f;
				const fy = (dy / d) * f;
				vx[i]! += fx;
				vy[i]! += fy;
				vx[j]! -= fx;
				vy[j]! -= fy;
			}
		}
		// Links are springs.
		for (const [a, b] of links) {
			const dx = x[b]! - x[a]!;
			const dy = y[b]! - y[a]!;
			const d = Math.hypot(dx, dy) || 1;
			const f = (d - LINK_DISTANCE) * LINK_STRENGTH * alpha;
			const fx = (dx / d) * f;
			const fy = (dy / d) * f;
			vx[a]! += fx;
			vy[a]! += fy;
			vx[b]! -= fx;
			vy[b]! -= fy;
		}
		// Clusters draw their members toward their centre.
		for (const members of groups) {
			let cx = 0;
			let cy = 0;
			for (const m of members) {
				cx += x[m]!;
				cy += y[m]!;
			}
			cx /= members.length;
			cy /= members.length;
			for (const m of members) {
				vx[m]! += (cx - x[m]!) * CLUSTER_PULL * alpha * 4;
				vy[m]! += (cy - y[m]!) * CLUSTER_PULL * alpha * 4;
			}
		}
		for (let i = 0; i < n; i++) {
			vx[i]! -= x[i]! * GRAVITY * alpha;
			vy[i]! -= y[i]! * GRAVITY * alpha;
			if (anchored[i]) {
				vx[i]! += (ax[i]! - x[i]!) * ANCHOR_PULL;
				vy[i]! += (ay[i]! - y[i]!) * ANCHOR_PULL;
			}
		}
		for (let i = 0; i < n; i++) {
			if (fixed[i]) {
				vx[i] = 0;
				vy[i] = 0;
				continue;
			}
			// Keep one step from flinging a node across the page.
			const speed = Math.hypot(vx[i]!, vy[i]!);
			const cap = 40;
			const scale = speed > cap ? cap / speed : 1;
			x[i]! += vx[i]! * scale;
			y[i]! += vy[i]! * scale;
			vx[i]! *= 0.55;
			vy[i]! *= 0.55;
		}
	}

	const out: Record<string, Position> = {};
	ids.forEach((id, i) => {
		out[id] = fixed[i] ? { x: x[i]!, y: y[i]! } : { x: Math.round(x[i]! * 100) / 100, y: Math.round(y[i]! * 100) / 100 };
	});
	return out;
}

// ------------------------------------------------------------------ the view

/** The canvas camera: a screen point is world * k + (x, y). */
export interface Transform {
	x: number;
	y: number;
	k: number;
}

export const MIN_ZOOM = 0.1;
export const MAX_ZOOM = 8;

/** A camera that shows every node inside the box with a margin. Never zooms in past 2. */
export function fitTransform(positions: Readonly<Record<string, Position>>, width: number, height: number, margin = 40): Transform {
	const points = Object.values(positions);
	if (points.length === 0) return { x: width / 2, y: height / 2, k: 1 };
	let minX = Infinity;
	let minY = Infinity;
	let maxX = -Infinity;
	let maxY = -Infinity;
	for (const p of points) {
		minX = Math.min(minX, p.x);
		minY = Math.min(minY, p.y);
		maxX = Math.max(maxX, p.x);
		maxY = Math.max(maxY, p.y);
	}
	const w = Math.max(maxX - minX, 1);
	const h = Math.max(maxY - minY, 1);
	const k = Math.min(Math.max(Math.min((width - 2 * margin) / w, (height - 2 * margin) / h), MIN_ZOOM), 2);
	return { k, x: width / 2 - ((minX + maxX) / 2) * k, y: height / 2 - ((minY + maxY) / 2) * k };
}

export function screenToWorld(t: Transform, sx: number, sy: number): Position {
	return { x: (sx - t.x) / t.k, y: (sy - t.y) / t.k };
}

/** Zoom by a factor about a screen point, so the point under the pointer stays put. */
export function zoomAt(t: Transform, factor: number, sx: number, sy: number): Transform {
	const k = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, t.k * factor));
	const ratio = k / t.k;
	return { k, x: sx - (sx - t.x) * ratio, y: sy - (sy - t.y) * ratio };
}

/** The node nearest to a world point, if one is within `radius`. */
export function nodeAt(positions: Readonly<Record<string, Position>>, wx: number, wy: number, radius: number): string | null {
	let best: string | null = null;
	let bestD = radius;
	for (const [id, p] of Object.entries(positions)) {
		const d = Math.hypot(p.x - wx, p.y - wy);
		if (d <= bestD) {
			best = id;
			bestD = d;
		}
	}
	return best;
}

// ------------------------------------------------------------------ saved data

/** Read saved positions from anything: numbers only, and only for ids that still exist. */
export function sanitizePositions(raw: unknown, ids: ReadonlySet<string>): Record<string, Position> {
	if (typeof raw !== "object" || raw === null) return {};
	const out: Record<string, Position> = {};
	for (const [id, v] of Object.entries(raw as Record<string, unknown>)) {
		if (!ids.has(id) || typeof v !== "object" || v === null) continue;
		const { x, y } = v as { x?: unknown; y?: unknown };
		if (typeof x === "number" && typeof y === "number" && Number.isFinite(x) && Number.isFinite(y)) out[id] = { x, y };
	}
	return out;
}

export interface RenderSettings {
	/** Radius of a node, in world units. */
	nodeSize: number;
	/** Width of a line between nodes. */
	edgeWidth: number;
	/** Names show once the view is zoomed in at least this far. */
	labelZoom: number;
	/** Show the session name over each outlined region. */
	clusterLabels: boolean;
}

export const DEFAULT_RENDER_SETTINGS: RenderSettings = { nodeSize: 8, edgeWidth: 1.2, labelZoom: 0.7, clusterLabels: true };

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

export function sanitizeRenderSettings(raw: unknown): RenderSettings {
	const r = (raw ?? {}) as Record<string, unknown>;
	const num = (v: unknown, min: number, max: number, fallback: number) => (typeof v === "number" && Number.isFinite(v) ? clamp(v, min, max) : fallback);
	return {
		nodeSize: num(r.nodeSize, 4, 20, DEFAULT_RENDER_SETTINGS.nodeSize),
		edgeWidth: num(r.edgeWidth, 0.5, 4, DEFAULT_RENDER_SETTINGS.edgeWidth),
		labelZoom: num(r.labelZoom, 0.2, 3, DEFAULT_RENDER_SETTINGS.labelZoom),
		clusterLabels: typeof r.clusterLabels === "boolean" ? r.clusterLabels : DEFAULT_RENDER_SETTINGS.clusterLabels,
	};
}
