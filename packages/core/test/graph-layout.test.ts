import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
	DEFAULT_RENDER_SETTINGS,
	fitTransform,
	layoutGraph,
	nodeAt,
	sanitizePositions,
	sanitizeRenderSettings,
	screenToWorld,
	zoomAt,
} from "../src/graph-layout.ts";

const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
const ring = (n: number) => Array.from({ length: n }, (_, i) => `n${i}`);

describe("laying out the graph", () => {
	const ids = ring(12);
	const edges = ids.slice(1).map((id, i) => ({ from: ids[i]!, to: id }));
	it("gives every node a finite place and no two the same one", () => {
		const out = layoutGraph({ ids, edges });
		assert.equal(Object.keys(out).length, 12);
		for (const p of Object.values(out)) assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
		const seen = new Set(Object.values(out).map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`));
		assert.equal(seen.size, 12);
	});
	it("is the same every time for the same graph", () => {
		assert.deepEqual(layoutGraph({ ids, edges }), layoutGraph({ ids, edges }));
	});
	it("puts linked nodes nearer than unlinked ones", () => {
		const out = layoutGraph({ ids, edges });
		const linked = edges.reduce((s, e) => s + dist(out[e.from]!, out[e.to]!), 0) / edges.length;
		let apart = 0;
		let pairs = 0;
		for (let i = 0; i < ids.length; i++) for (let j = i + 2; j < ids.length; j++) (apart += dist(out[ids[i]!]!, out[ids[j]!]!)), pairs++;
		assert.ok(linked < apart / pairs);
	});
	it("keeps a node you placed exactly where you put it", () => {
		const out = layoutGraph({ ids, edges, pinned: { n3: { x: 500, y: -200 } } });
		assert.deepEqual(out.n3, { x: 500, y: -200 });
	});
	it("lets old nodes stay roughly put when new ones join, and seats a new node near its neighbour", () => {
		const first = layoutGraph({ ids, edges });
		const more = [...ids, "fresh"];
		const next = layoutGraph({ ids: more, edges: [...edges, { from: "n5", to: "fresh" }], anchors: first });
		const moved = ids.reduce((s, id) => s + dist(first[id]!, next[id]!), 0) / ids.length;
		assert.ok(moved < 60, `old nodes moved ${moved.toFixed(1)} on average`);
		assert.ok(dist(next.fresh!, next.n5!) < 200);
	});
	it("handles no nodes and one node", () => {
		assert.deepEqual(layoutGraph({ ids: [], edges: [] }), {});
		const one = layoutGraph({ ids: ["a"], edges: [] });
		assert.ok(Number.isFinite(one.a!.x));
	});
	it("ignores edges that name a node that is not there", () => {
		const out = layoutGraph({ ids: ["a", "b"], edges: [{ from: "a", to: "ghost" }] });
		assert.deepEqual(Object.keys(out).sort(), ["a", "b"]);
	});
	it("pulls the nodes of a cluster toward each other", () => {
		const all = ring(10);
		const a = all.slice(0, 5);
		const b = all.slice(5);
		const plain = layoutGraph({ ids: all, edges: [] });
		const grouped = layoutGraph({ ids: all, edges: [], clusters: [{ id: "x", members: a }, { id: "y", members: b }] });
		const spread = (out: Record<string, { x: number; y: number }>, group: string[]) => {
			const cx = group.reduce((s, id) => s + out[id]!.x, 0) / group.length;
			const cy = group.reduce((s, id) => s + out[id]!.y, 0) / group.length;
			return group.reduce((s, id) => s + dist(out[id]!, { x: cx, y: cy }), 0) / group.length;
		};
		assert.ok(spread(grouped, a) < spread(plain, a));
	});
});

describe("moving around the canvas", () => {
	it("fits all nodes inside the view with a margin", () => {
		const t = fitTransform({ a: { x: 0, y: 0 }, b: { x: 400, y: 200 } }, 800, 600, 40);
		for (const p of [{ x: 0, y: 0 }, { x: 400, y: 200 }]) {
			const sx = p.x * t.k + t.x;
			const sy = p.y * t.k + t.y;
			assert.ok(sx >= 40 - 1e-6 && sx <= 760 + 1e-6);
			assert.ok(sy >= 40 - 1e-6 && sy <= 560 + 1e-6);
		}
		assert.deepEqual(fitTransform({}, 800, 600, 40), { x: 400, y: 300, k: 1 });
	});
	it("turns a screen point into the world and back", () => {
		const t = { x: 100, y: 50, k: 2 };
		assert.deepEqual(screenToWorld(t, 300, 250), { x: 100, y: 100 });
	});
	it("zooms about the pointer so the point under it stays put, within limits", () => {
		const t = { x: 0, y: 0, k: 1 };
		const z = zoomAt(t, 2, 200, 100);
		assert.deepEqual(screenToWorld(z, 200, 100), screenToWorld(t, 200, 100));
		assert.equal(zoomAt(t, 1000, 0, 0).k, 8);
		assert.equal(zoomAt(t, 0.0001, 0, 0).k, 0.1);
	});
	it("finds the node under a point, the nearest when two overlap, and none in empty space", () => {
		const pos = { a: { x: 0, y: 0 }, b: { x: 10, y: 0 }, c: { x: 200, y: 200 } };
		assert.equal(nodeAt(pos, 9, 0, 8), "b");
		assert.equal(nodeAt(pos, 0, 1, 8), "a");
		assert.equal(nodeAt(pos, 100, 100, 8), null);
	});
});

describe("saved positions and settings", () => {
	it("keeps only numbers and only ids that exist", () => {
		const out = sanitizePositions({ a: { x: 1, y: 2 }, b: { x: "1", y: 2 }, ghost: { x: 3, y: 4 }, c: null, d: { x: Infinity, y: 0 } }, new Set(["a", "b", "c", "d"]));
		assert.deepEqual(out, { a: { x: 1, y: 2 } });
		assert.deepEqual(sanitizePositions("nope", new Set()), {});
	});
	it("fills defaults and clamps render settings", () => {
		assert.deepEqual(sanitizeRenderSettings(undefined), DEFAULT_RENDER_SETTINGS);
		const s = sanitizeRenderSettings({ nodeSize: 999, edgeWidth: -4, labelZoom: "x", clusterLabels: false });
		assert.equal(s.nodeSize, 20);
		assert.equal(s.edgeWidth, 0.5);
		assert.equal(s.labelZoom, DEFAULT_RENDER_SETTINGS.labelZoom);
		assert.equal(s.clusterLabels, false);
	});
});
