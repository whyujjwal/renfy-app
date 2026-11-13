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
		expect(s[0]!.backgroundPosition).toBe("0.000% 0");
		expect(s[3]!.backgroundPosition).toBe("100.000% 0");
	});
	it("keeps every strip's picture inside the strip, so no bare gap shows at the band's edges", () => {
		for (const n of [4, 14, 44, 52]) {
			for (const s of ribStrips(n)) {
				const pct = parseFloat(s.backgroundPosition);
				expect(pct).toBeGreaterThanOrEqual(0);
				expect(pct).toBeLessThanOrEqual(100);
			}
		}
	});
	it("leaves the inner strips where the formula puts them", () => {
		const s = ribStrips(4);
		expect(s[1]!.backgroundPosition).toBe("25.000% 0");
		expect(s[2]!.backgroundPosition).toBe("75.000% 0");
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
	it("flattens frosted panels with the glass under more contrast", () => {
		const css = readFileSync(resolve(__dirname, "../app/globals.css"), "utf8");
		const block = css.slice(css.indexOf("@media (prefers-contrast: more)"));
		expect(block).toMatch(/\.rf-frost\s*\{[^}]*background:\s*transparent/);
		expect(block).toMatch(/\.rf-frost\s*\{[^}]*backdrop-filter:\s*none/);
		expect(block).toMatch(/\.rf-frost\s*\{[^}]*border-color:\s*color-mix\(in srgb, var\(--rf-on-glass\) 40%, transparent\)/);
	});
	describe("the stylesheet's contract", () => {
		const css = readFileSync(resolve(__dirname, "../app/globals.css"), "utf8");
		const count = (needle: string) => css.split(needle).length - 1;
		it("has one text colour on glass, and a flat-glass override", () => {
			expect(css).toMatch(/\.rf-glass\s*\{[^}]*--rf-on-glass:\s*#fff[^}]*color:\s*var\(--rf-on-glass\)/);
			expect(css).toMatch(/@media \(prefers-contrast: more\)[\s\S]*?--rf-on-glass:\s*var\(--rf-primary-foreground\)/);
			expect(css).not.toMatch(/\.dark \.rf-glass[^{]*\{\s*color:/);
		});
		it("rings focus on glass in the glass text colour", () => {
			expect(css).toMatch(/\.rf-glass :focus-visible\s*\{[^}]*outline-color:\s*var\(--rf-on-glass\)/);
		});
		it("writes each field's colour list once, with the base coming from a variable", () => {
			expect(count("rgb(255 176 128 / .95)")).toBe(1); // hero bloom
			expect(count("ellipse 74% 70% at 12% 100%")).toBe(1); // hero shade
			expect(count("ellipse 60% 160% at 10% 80%")).toBe(1); // band shade
			expect(count("#1aa6d8")).toBe(1); // light base
			expect(count("#035a8a")).toBe(2); // dark base: .dark and system dark
			expect(css).toMatch(/--rf-field-base:/);
			expect(css).toContain("var(--rf-field-base)");
		});
		it("keeps the glass rules inside an @layer components block", () => {
			// Bodies of every `@layer components { ... }`, found by brace matching.
			const bodies: string[] = [];
			for (let at = css.indexOf("@layer components"); at !== -1; at = css.indexOf("@layer components", at + 1)) {
				const open = css.indexOf("{", at);
				let depth = 0;
				let i = open;
				for (; i < css.length; i++) {
					if (css[i] === "{") depth++;
					else if (css[i] === "}" && --depth === 0) break;
				}
				bodies.push(css.slice(open + 1, i));
			}
			expect(bodies.length).toBeGreaterThan(0);
			for (const sel of [".rf-glass {", ".rf-ribs {", ".rf-rib {", ".rf-frost {", ".rf-grain::after {"]) {
				expect(bodies.some((b) => b.includes(sel)), `${sel} is outside @layer components`).toBe(true);
			}
			expect(css).not.toMatch(/\.rf-grain\s*\{[^}]*(position|overflow)/);
		});
		it("lets text in a frost panel follow the glass text colour", () => {
			expect(css).toMatch(/\.rf-frost\s*\{[^}]*color:\s*var\(--rf-on-glass,\s*#fff\)/);
		});
		it("keeps the sheen soft enough for white text", () => {
			expect(css).toContain("rgb(255 255 255 / .12) 0%, rgb(255 255 255 / 0) 42%");
			expect(css).not.toContain("rgb(255 255 255 / .2) 0%");
		});
	});
});
