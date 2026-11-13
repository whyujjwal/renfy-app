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
