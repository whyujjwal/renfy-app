import { describe, expect, it } from "vitest";
import { sanitizeSvg } from "@/lib/rich-svg";

const wrap = (inner: string, attrs = 'width="100" height="50"') => `<svg xmlns="http://www.w3.org/2000/svg" ${attrs}>${inner}</svg>`;
const html = (svg: SVGElement) => svg.outerHTML;

describe("rebuilding a picture from a lesson's code block", () => {
	it("keeps shapes and text, and gives the picture a label and a size from its box", () => {
		const svg = sanitizeSvg(wrap('<path d="M0 0L10 10" stroke="#ff0000"/><text x="1" y="2">OH</text>'), "Chemical structure");
		expect(svg.getAttribute("viewBox")).toBe("0 0 100 50");
		expect(svg.getAttribute("aria-label")).toBe("Chemical structure");
		expect(svg.getAttribute("role")).toBe("img");
		expect(html(svg)).toContain('stroke="#ff0000"');
		expect(html(svg)).toContain("OH");
	});
	it("drops scripts, handlers, links, foreign content and style rules", () => {
		const evil = wrap(
			'<script>alert(1)</script><a href="https://x.test"><rect width="5" height="5" onclick="x()"/></a><foreignObject><div>hi</div></foreignObject><style>*{fill:red}</style><image href="https://x.test/a.png"/><use href="#a"/><rect width="5" height="5" style="fill:url(https://x.test/a)"/>',
		);
		const out = html(sanitizeSvg(evil, "x"));
		for (const bad of ["script", "onclick", "href", "foreignObject", "<style", "<image", "<use", "<a ", "https://"]) expect(out).not.toContain(bad);
		expect(out).toContain("<rect");
	});
	it("refuses values that are not plain numbers, paths or colours", () => {
		const out = html(sanitizeSvg(wrap('<rect width="javascript:1" height="5" fill="url(https://x.test)"/><path d="M0 0 alert(1)"/>'), "x"));
		expect(out).not.toContain("javascript");
		expect(out).not.toContain("url(");
		expect(out).not.toContain("alert");
	});
	it("makes plain black lines follow the page's text colour", () => {
		const out = html(sanitizeSvg(wrap('<line x1="0" y1="0" x2="5" y2="5" stroke="#222222"/><circle r="2" fill="#ff0000"/>'), "x"));
		expect(out).toContain('stroke="var(--rcb-ink)"');
		expect(out).toContain('fill="#ff0000"');
	});
	it("refuses a document with declarations, a broken one and one that is not an SVG", () => {
		expect(() => sanitizeSvg('<!DOCTYPE svg [<!ENTITY a "b">]>' + wrap(""), "x")).toThrow();
		expect(() => sanitizeSvg("<svg", "x")).toThrow();
		expect(() => sanitizeSvg("<div/>", "x")).toThrow();
		expect(() => sanitizeSvg(wrap("", ""), "x")).toThrow(/no size/);
	});
});
