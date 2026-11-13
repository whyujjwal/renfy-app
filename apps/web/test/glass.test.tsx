import { afterEach, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { cleanup, render, screen } from "@testing-library/react";
import { Glass } from "@/components/ui";
import { ribStrips } from "@/lib/glass";

afterEach(cleanup);

describe("ribStrips", () => {
	it("cuts four strips the same way the mockup does", () => {
		const s = ribStrips(4);
		expect(s.map((x) => x.left)).toEqual(["0%", "25%", "50%", "75%"]);
		expect(s[0]!.backgroundSize).toBe("200% 100%");
		expect(s[0]!.backgroundPosition).toBe("-25.000% 0");
		expect(s[3]!.backgroundPosition).toBe("125.000% 0");
	});
	it("never cuts fewer than four strips", () => expect(ribStrips(2)).toHaveLength(4));
});

describe("Glass", () => {
	it("draws a wide and a phone set of ribs, hidden from screen readers, under its content", () => {
		render(
			<Glass field="hero">
				<h1>Three sets a day.</h1>
			</Glass>,
		);
		expect(document.querySelectorAll('.rf-ribs[data-at="wide"] .rf-rib')).toHaveLength(52);
		expect(document.querySelectorAll('.rf-ribs[data-at="phone"] .rf-rib')).toHaveLength(16);
		document.querySelectorAll(".rf-ribs").forEach((r) => expect(r.getAttribute("aria-hidden")).toBe("true"));
		expect(screen.getByRole("heading", { name: "Three sets a day." })).toBeTruthy();
	});
	it("sizes the sheen from the real rib count", () => {
		render(<Glass field="band" ribs={{ wide: 10, phone: 5 }} />);
		const wide = document.querySelector('.rf-ribs[data-at="wide"]') as HTMLElement;
		expect(wide.querySelectorAll(".rf-rib")).toHaveLength(10);
		expect(document.querySelectorAll('.rf-ribs[data-at="phone"] .rf-rib')).toHaveLength(5);
		expect(wide.style.getPropertyValue("--rf-rib-count")).toBe("10");
	});
	it("goes flat for people who ask for more contrast, and never animates", () => {
		const css = readFileSync(resolve(__dirname, "../app/globals.css"), "utf8");
		expect(css).toMatch(/@media \(prefers-contrast: more\)[\s\S]*?\.rf-rib\s*\{\s*display:\s*none/);
		// The sheen over the ribs goes too, so the glass is one flat colour.
		expect(css).toMatch(/@media \(prefers-contrast: more\)[\s\S]*?\.rf-ribs::after\s*\{\s*display:\s*none/);
		expect(css).not.toMatch(/\.rf-(glass|rib|frost)[^{]*\{[^}]*animation/);
	});
});
