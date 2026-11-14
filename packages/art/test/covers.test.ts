import assert from "node:assert/strict";
import { test } from "node:test";
import { coverFor, DESIGNED_COVER_IDS, INK, INKS, PAPERS, type Shape } from "../src/index.ts";

const walk = (s: Shape): Shape[] => (s.t === "group" ? s.children.flatMap(walk) : [s]);
const paints = (s: Shape) => [s.t !== "group" ? s.fill : undefined, s.t !== "group" ? s.stroke : undefined].filter(Boolean) as string[];
const ids = [...DESIGNED_COVER_IDS, "my-track-x9", "community-42", "a", "zz-top", ...Array.from({ length: 40 }, (_, i) => `t${i}`)];

test("eight covers are designed", () => assert.deepEqual([...DESIGNED_COVER_IDS].sort(), ["analysis", "crypto", "distsys", "dlpapers", "fcla", "inference", "ostep", "sicp"]));
for (const id of ids) test(`${id}: one pink element, only Renfy's inks, a paper from the set`, () => {
	const c = coverFor(id);
	assert.equal(c.w, 288); assert.equal(c.h, 200);
	assert.ok((PAPERS as readonly string[]).includes(c.paper));
	assert.ok(c.accent, "has an accent");
	assert.ok(walk(c.accent!).some((s) => paints(s).includes(INK.pink)));
	for (const s of c.shapes.flatMap(walk)) assert.ok(!paints(s).includes(INK.pink), "pink outside the accent");
	for (const s of [...c.shapes, c.accent!].flatMap(walk)) for (const p of paints(s)) assert.ok(INKS.includes(p as never), `${p} is not an ink`);
});
test("a cover is the same every time for the same track", () => assert.deepEqual(coverFor("my-track-x9"), coverFor("my-track-x9")));
test("different tracks get different covers", () => assert.ok(new Set(ids.slice(8).map((id) => JSON.stringify(coverFor(id)))).size > 30));

type Rect = Extract<Shape, { t: "rect" }>;
const rects = (s: Shape | undefined): Rect[] => (s?.t === "group" ? s.children.filter((c): c is Rect => c.t === "rect") : []);
const covers = (r: Rect, x: number, y: number) => r.x <= x && x <= r.x + r.w && r.y <= y && y <= r.y + r.h;

// A woven cover is the only one whose pink is several rects: the pieces of one thread, cut where a strip crosses over it.
test("in a woven cover the pink thread goes over where the thread beside it goes under", () => {
	const woven = Array.from({ length: 200 }, (_, i) => coverFor(`t${i}`)).filter((c) => rects(c.accent).length > 1);
	assert.ok(woven.length > 10, "found woven covers");
	for (const c of woven) {
		const cloth = rects(c.shapes[0]);
		const thread = rects(c.accent);
		const tape = thread[0]!.h;
		const pinkY = thread[0]!.y + tape / 2;
		const columns = cloth.filter((r) => r.h > r.w).map((r) => r.x + r.w / 2);
		const rows = cloth.filter((r) => r.h === tape && r.w > 2 * tape).map((r) => r.y + tape / 2);
		const besideY = rows.sort((a, b) => Math.abs(a - pinkY) - Math.abs(b - pinkY))[0]!;
		// On top at each crossing: the pink thread if a pink piece runs across it; the row beside it if it has a patch there.
		const pinkOver = columns.map((x) => thread.some((r) => covers(r, x, pinkY)));
		const besideOver = columns.map((x) => cloth.some((r) => r.h === tape && r.w < 2 * tape && covers(r, x, besideY)));
		assert.ok(pinkOver.every((o, i) => i === 0 || o !== pinkOver[i - 1]), "the pink thread alternates over and under");
		assert.deepEqual(pinkOver, besideOver.map((o) => !o), "the pink thread is over where the thread beside it is under");
	}
});

test("a cover key draws the same cover without carrying a learner's track id", async () => {
	const { coverKey } = await import("../src/index.ts");
	for (const id of ["ostep", "sicp"]) assert.equal(coverKey(id), id);
	for (const id of ["my-track-x9", "js-cgo0", "community-42"]) {
		const key = coverKey(id);
		assert.ok(!key.includes(id) && key.startsWith("~"), `${key} carries the id`);
		assert.deepEqual(coverFor(key), coverFor(id));
		assert.equal(coverKey(key), key);
	}
});
