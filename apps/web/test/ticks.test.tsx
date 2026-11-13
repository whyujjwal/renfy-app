import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { Ticks } from "@/components/ui";
import { tickStates } from "@/lib/ticks";

afterEach(cleanup);

describe("tickStates", () => {
	it("fills from the left", () => expect(tickStates(5, 2)).toEqual([true, true, false, false, false]));
	it("never shows more done than total, or fewer than none", () => {
		expect(tickStates(3, 9)).toEqual([true, true, true]);
		expect(tickStates(3, -1)).toEqual([false, false, false]);
	});
	it("rounds fractions to whole ticks", () => expect(tickStates(2.5, 1.4)).toEqual([true, false, false]));
	it("keeps the count sane", () => {
		expect(tickStates(0, 0)).toHaveLength(1);
		expect(tickStates(500, 1)).toHaveLength(60);
	});
});

describe("Ticks", () => {
	it("is one picture with a spoken label", () => {
		render(<Ticks total={10} done={7} label="7 of 10 sections" />);
		const el = screen.getByRole("img", { name: "7 of 10 sections" });
		expect(el.querySelectorAll("i")).toHaveLength(10);
		expect(el.querySelectorAll("i.bg-brand")).toHaveLength(7);
	});
	it("uses the glass text colour on glass, at 30% for empty ticks", () => {
		render(<Ticks total={3} done={1} label="glass" tone="glass" />);
		const ticks = screen.getByRole("img", { name: "glass" }).querySelectorAll("i");
		expect(ticks[0]!.className).toContain("--rf-on-glass");
		expect(ticks[2]!.className).toContain("--rf-on-glass");
		expect(ticks[2]!.className).toContain("30%");
	});
	it("never lets a tick shrink", () => {
		render(<Ticks total={4} done={1} label="x" />);
		screen.getByRole("img", { name: "x" }).querySelectorAll("i").forEach((t) => expect(t.className).toContain("shrink-0"));
	});
});
