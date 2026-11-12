import { describe, expect, it } from "vitest";
import { eraseAt, exportSize, hasInk, SHEET, undo, type Stroke } from "@/lib/drawing";

const stroke = (...pts: Array<[number, number]>): Stroke => ({ points: pts.map(([x, y]) => ({ x, y })) });

describe("the drawing sheet", () => {
	it("has no ink until something is drawn", () => {
		expect(hasInk([])).toBe(false);
		expect(hasInk([stroke([1, 1])])).toBe(true);
	});
	it("undo takes off the last stroke and leaves an empty sheet empty", () => {
		const a = stroke([0, 0], [5, 5]);
		const b = stroke([9, 9]);
		expect(undo([a, b])).toEqual([a]);
		expect(undo([])).toEqual([]);
	});
	it("the eraser removes a whole stroke it touches, and only that one", () => {
		const near = stroke([100, 100], [140, 100]);
		const far = stroke([500, 500], [540, 500]);
		expect(eraseAt([near, far], { x: 120, y: 104 }, 14)).toEqual([far]);
		expect(eraseAt([near, far], { x: 300, y: 300 }, 14)).toEqual([near, far]);
	});
	it("a single dot can be erased", () => {
		expect(eraseAt([stroke([50, 50])], { x: 52, y: 51 }, 10)).toEqual([]);
	});
});

describe("the picture that is sent", () => {
	it("is the sheet at half size by default, a small image that still reads", () => {
		expect(exportSize(SHEET.width, SHEET.height, 0.5)).toEqual({ width: SHEET.width / 2, height: SHEET.height / 2 });
	});
	it("never goes over 2000 pixels either way, keeping its shape", () => {
		const s = exportSize(6000, 4000, 1);
		expect(s.width).toBe(2000);
		expect(s.height).toBe(1333);
	});
	it("never goes below one pixel", () => {
		expect(exportSize(10, 10, 0.01)).toEqual({ width: 1, height: 1 });
	});
});
