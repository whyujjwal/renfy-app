import assert from "node:assert/strict";
import { test } from "node:test";
import { EQUIPMENT_SCENES, equipmentScene, INK, INKS, type Shape } from "../src/index.ts";

const walk = (s: Shape): Shape[] => (s.t === "group" ? s.children.flatMap(walk) : [s]);
const paints = (s: Shape) => [s.t !== "group" ? s.fill : undefined, s.t !== "group" ? s.stroke : undefined].filter(Boolean) as string[];

test("ten pieces of equipment are drawn", () =>
	assert.deepEqual(Object.keys(EQUIPMENT_SCENES).sort(), ["book", "cards", "closedBook", "cube", "dumbbell", "kettlebell", "molecule", "notebook", "pencil", "stopwatch"]));

for (const [name, scene] of Object.entries(EQUIPMENT_SCENES)) {
	test(`${name}: a 56 by 56 tile on pale sky, in Renfy's inks, with no pink`, () => {
		assert.equal(scene.w, 56);
		assert.equal(scene.h, 56);
		assert.equal(scene.paper, INK.palerSky);
		assert.equal(scene.accent, undefined);
		assert.ok(scene.shapes.length > 0, "draws something");
		for (const s of scene.shapes.flatMap(walk)) {
			for (const p of paints(s)) {
				assert.notEqual(p, INK.pink, "pink in equipment");
				assert.ok(INKS.includes(p as never), `${p} is not an ink`);
			}
		}
	});
}

test("every web name finds its picture", () => {
	for (const c of ["cobalt", "coral", "mint", "violet", "sun", "ghost"]) assert.equal(equipmentScene(`kettlebell-${c}`), EQUIPMENT_SCENES.kettlebell);
	for (const c of ["cobalt", "coral", "mint", "violet", "sun"]) assert.equal(equipmentScene(`book-closed-${c}`), EQUIPMENT_SCENES.closedBook);
	assert.equal(equipmentScene("book-closed-sun"), EQUIPMENT_SCENES.closedBook);
	for (const k of ["cards", "book", "cube", "dumbbell", "notebook", "pencil", "stopwatch", "molecule"] as const) assert.equal(equipmentScene(k), EQUIPMENT_SCENES[k]);
});

test("a name with no picture is a mistake, not a blank tile", () => {
	assert.throws(() => equipmentScene("trampoline"), /trampoline/);
	assert.throws(() => equipmentScene("toString"), /toString/);
});
