import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { cleanup, render, screen } from "@testing-library/react";
import { coverFor, DESIGNED_COVER_IDS, INK } from "@renfy/art";
import { Art, Equipment, EQUIPMENT_KINDS, TrackCover } from "@/components/ui";
import ArtSheet from "@/app/dev/art/page";

vi.mock("next/navigation", () => ({
	notFound: () => {
		throw new Error("NEXT_NOT_FOUND");
	},
}));

afterEach(() => {
	cleanup();
	vi.unstubAllEnvs();
});

describe("Equipment", () => {
	it("lists all nineteen pieces", () => expect(new Set(EQUIPMENT_KINDS).size).toBe(19));

	it.each(EQUIPMENT_KINDS)("draws %s as a picture, not an image file", (kind) => {
		const { container } = render(<Equipment kind={kind} />);
		expect(container.querySelector("img")).toBeNull();
		expect(container.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
	});

	it("lays grain only where it shows: from 48px up", () => {
		expect((render(<Equipment kind="cube" size={24} />).container.firstElementChild as HTMLElement).className).not.toContain("rf-grain");
		expect((render(<Equipment kind="cube" size={96} />).container.firstElementChild as HTMLElement).className).toContain("rf-grain");
	});
	it("sits on a rounded tile of the size asked for, with paper grain, and still floats", () => {
		const { container } = render(<Equipment kind="cube" size={48} float className="-ml-1" />);
		const tile = container.firstElementChild as HTMLElement;
		expect(tile.className).toContain("rounded-[25%]");
		expect(tile.className).toContain("rf-grain");
		expect(tile.className).toContain("rf-float");
		expect(tile.className).toContain("-ml-1");
		// An image never shrank below its size in a row; the tile must not either.
		expect(tile.className).toContain("shrink-0");
		expect(tile.style.width).toBe("48px");
		expect(tile.style.height).toBe("48px");
	});

	it("goes grey at half strength when it is not yet the learner's turn", () => {
		const { container } = render(<Equipment kind="dumbbell" dim />);
		expect((container.firstElementChild as HTMLElement).className).toMatch(/\bgrayscale\b.*\bopacity-50\b|\bopacity-50\b.*\bgrayscale\b/);
	});

	it("draws the ghost kettlebell dimmed, and a studied one in full", () => {
		const ghost = render(<Equipment kind="kettlebell-ghost" />).container.firstElementChild as HTMLElement;
		expect(ghost.className).toContain("grayscale");
		expect(ghost.className).toContain("opacity-50");
		cleanup();
		const studied = render(<Equipment kind="kettlebell-cobalt" />).container.firstElementChild as HTMLElement;
		expect(studied.className).not.toContain("grayscale");
		expect(studied.className).not.toContain("opacity-50");
	});
});

describe("TrackCover", () => {
	it("draws a track's cover, and names it only when asked", () => {
		render(<TrackCover id="ostep" variant="shelf" title="Operating systems" />);
		expect(screen.getByRole("img", { name: "Operating systems" })).toBeTruthy();
		cleanup();
		const { container } = render(<TrackCover id="ostep" variant="shelf" />);
		expect(screen.queryByRole("img")).toBeNull();
		expect(container.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
	});

	it("fills a shelf with the whole picture, cropped to the box", () => {
		const { container } = render(<TrackCover id="distsys" variant="shelf" className="h-[190px]" />);
		const svg = container.querySelector("svg")!;
		expect(svg.getAttribute("viewBox")).toBe("0 0 288 200");
		expect(svg.getAttribute("preserveAspectRatio")).toBe("xMidYMid slice");
		expect((container.firstElementChild as HTMLElement).className).toContain("h-[190px]");
	});

	it("crops to a small portrait thumbnail beside a track's name", () => {
		const { container } = render(<TrackCover id="my-own-track" variant="thumb" />);
		const box = container.firstElementChild as HTMLElement;
		expect(box.style.width).toBe("38px");
		expect(box.style.height).toBe("50px");
		expect(box.className).toContain("rounded-[5px]");
		expect(container.querySelector("svg")?.getAttribute("preserveAspectRatio")).toBe("xMidYMid slice");
	});
});

describe("Art", () => {
	it("draws the accent last so the pink sits on top", () => {
		const { container } = render(<Art scene={coverFor("distsys")} />);
		const drawn = container.querySelectorAll("svg *");
		expect(drawn[drawn.length - 1]!.getAttribute("fill")).toBe(INK.pink);
	});

	it("lays the paper down first, across the whole picture", () => {
		const { container } = render(<Art scene={coverFor("crypto")} />);
		const paper = container.querySelector("svg > :first-child")!;
		expect(paper.tagName).toBe("rect");
		expect(paper.getAttribute("width")).toBe("288");
		expect(paper.getAttribute("height")).toBe("200");
		expect(paper.getAttribute("fill")).toBe(INK.navy);
	});

	it("leaves an unfilled shape empty rather than black, and strokes only what has a stroke", () => {
		const scene = {
			w: 10,
			h: 10,
			paper: INK.white,
			shapes: [
				{ t: "circle" as const, cx: 5, cy: 5, r: 3, stroke: INK.navy, sw: 2 },
				{ t: "path" as const, d: "M1 1h8", stroke: INK.sky, sw: 1.5, cap: "round" as const, opacity: 0.4 },
				{ t: "rect" as const, x: 1, y: 1, w: 2, h: 2, fill: INK.sky, transform: "rotate(10)" },
			],
		};
		const { container } = render(<Art scene={scene} />);
		const [circle, path, rect] = [...container.querySelectorAll("svg > :not(:first-child)")];
		expect(circle!.getAttribute("fill")).toBe("none");
		expect(circle!.getAttribute("stroke-width")).toBe("2");
		expect(path!.getAttribute("fill")).toBe("none");
		expect(path!.getAttribute("stroke-linecap")).toBe("round");
		expect(path!.getAttribute("opacity")).toBe("0.4");
		expect(rect!.getAttribute("fill")).toBe(INK.sky);
		expect(rect!.hasAttribute("stroke")).toBe(false);
		expect(rect!.getAttribute("transform")).toBe("rotate(10)");
	});

	it("is named by its title, with a <title> inside", () => {
		const { container } = render(<Art scene={coverFor("sicp")} title="Programming and computation" />);
		const svg = screen.getByRole("img", { name: "Programming and computation" });
		expect(svg.hasAttribute("aria-hidden")).toBe(false);
		expect(container.querySelector("svg > title")?.textContent).toBe("Programming and computation");
	});

	it("takes a square size or a width and height", () => {
		const square = render(<Art scene={coverFor("t3")} size={64} />).container.firstElementChild as HTMLElement;
		expect([square.style.width, square.style.height]).toEqual(["64px", "64px"]);
		cleanup();
		const wide = render(<Art scene={coverFor("t3")} size={{ w: 144, h: 100 }} />).container.firstElementChild as HTMLElement;
		expect([wide.style.width, wide.style.height]).toEqual(["144px", "100px"]);
	});

	it("lays paper grain over the picture only when asked", () => {
		expect((render(<Art scene={coverFor("t1")} grain />).container.firstElementChild as HTMLElement).className).toContain("rf-grain");
		cleanup();
		expect((render(<Art scene={coverFor("t1")} />).container.firstElementChild as HTMLElement).className).not.toContain("rf-grain");
	});

	it("multiplies a still grain over the picture at 22%", () => {
		const css = readFileSync(resolve(__dirname, "../app/globals.css"), "utf8");
		const rule = css.match(/\.rf-grain::after\s*\{([^}]*)\}/)?.[1] ?? "";
		expect(rule).toMatch(/feTurbulence/);
		expect(rule).toMatch(/mix-blend-mode:\s*multiply/);
		expect(rule).toMatch(/opacity:\s*\.22/);
		expect(css).not.toMatch(/\.rf-grain[^{]*\{[^}]*animation/);
	});
});

describe("the art sheet", () => {
	it("shows every designed cover, twelve generated ones and every piece of equipment", () => {
		vi.stubEnv("NODE_ENV", "development");
		render(<ArtSheet />);
		for (const id of [...DESIGNED_COVER_IDS, ...Array.from({ length: 12 }, (_, i) => `t${i}`)]) expect(screen.getAllByText(id).length).toBeGreaterThan(0);
		for (const kind of EQUIPMENT_KINDS) expect(screen.getAllByText(kind).length).toBeGreaterThan(0);
	});

	it("is not there in production", () => {
		vi.stubEnv("NODE_ENV", "production");
		expect(() => render(<ArtSheet />)).toThrow("NEXT_NOT_FOUND");
	});
});
