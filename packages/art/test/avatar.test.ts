import assert from "node:assert/strict";
import { test } from "node:test";
import { avatarScene, INK, INKS, PAPERS, type Shape } from "../src/index.ts";

const walk = (s: Shape): Shape[] => (s.t === "group" ? s.children.flatMap(walk) : [s]);
const paints = (s: Shape) => [s.t !== "group" ? s.fill : undefined, s.t !== "group" ? s.stroke : undefined].filter(Boolean) as string[];
const keys = ["maya42", "k3x9p0aa1b", "aaaaaa", "zzzzzzzzzzzzzzzz", ...Array.from({ length: 80 }, (_, i) => `key${i}xx`)];

for (const key of keys) test(`${key}: a square print with one pink element and only Renfy's inks`, () => {
	const a = avatarScene(key);
	assert.equal(a.w, 96); assert.equal(a.h, 96);
	assert.ok((PAPERS as readonly string[]).includes(a.paper));
	assert.ok(a.accent, "has an accent");
	assert.ok(walk(a.accent!).some((s) => paints(s).includes(INK.pink)));
	for (const s of a.shapes.flatMap(walk)) assert.ok(!paints(s).includes(INK.pink), "pink outside the accent");
	for (const s of [...a.shapes, a.accent!].flatMap(walk)) for (const p of paints(s)) assert.ok(INKS.includes(p as never), `${p} is not an ink`);
	for (const s of [...a.shapes, a.accent!].flatMap(walk)) for (const p of paints(s)) assert.notEqual(p, a.paper, "a shape printed in the paper's own colour cannot be seen");
});

test("a picture is the same every time for the same key", () => assert.deepEqual(avatarScene("maya42"), avatarScene("maya42")));
test("different keys give different pictures", () => assert.ok(new Set(keys.map((k) => JSON.stringify(avatarScene(k)))).size > 70));
test("every motif turns up", () => {
	const kinds = new Set(Array.from({ length: 200 }, (_, i) => avatarScene(`motif${i}`).shapes.length + ":" + avatarScene(`motif${i}`).shapes[0]!.t));
	assert.ok(kinds.size >= 5, `only ${kinds.size} kinds of picture`);
});
// The picture is shown in a circle: a plain circle that matters must sit inside it.
test("plain circles stay inside the round frame", () => {
	for (const key of keys) for (const s of [...avatarScene(key).shapes, avatarScene(key).accent!]) {
		if (s.t === "circle") assert.ok(Math.hypot(s.cx - 48, s.cy - 48) + s.r <= 44, `${key}: a circle reaches the edge`);
	}
});
