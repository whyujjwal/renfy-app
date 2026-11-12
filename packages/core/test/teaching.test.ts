/** The teaching tools' safety rules: the SVG allow-list, the demonstration page policy, and the image marks. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { checkSvg, cleanMarks, DEMO_CSP, demoProblem, demoSrcdoc } from "../src/teaching.ts";

const good = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><marker id="a" markerWidth="4" markerHeight="4" refX="2" refY="2" orient="auto"><path d="M0 0L4 2L0 4z" fill="#333"/></marker></defs><line x1="10" y1="10" x2="90" y2="90" stroke="#333" marker-end="url(#a)"/><text x="5" y="95" font-size="8">Slope</text></svg>`;

describe("checkSvg", () => {
	it("accepts a plain figure", () => {
		const r = checkSvg(good);
		assert.equal(r.ok, true);
	});
	it("refuses scripts, handlers, foreign content, styles and outside links", () => {
		const bad = [
			`<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>`,
			`<svg xmlns="http://www.w3.org/2000/svg"><rect width="1" height="1" onclick="x()"/></svg>`,
			`<svg xmlns="http://www.w3.org/2000/svg"><foreignObject><div/></foreignObject></svg>`,
			`<svg xmlns="http://www.w3.org/2000/svg"><image href="https://evil.example/x.png"/></svg>`,
			`<svg xmlns="http://www.w3.org/2000/svg"><use href="https://evil.example/x.svg#a"/></svg>`,
			`<svg xmlns="http://www.w3.org/2000/svg"><rect width="1" height="1" fill="url(https://evil.example/x)"/></svg>`,
			`<svg xmlns="http://www.w3.org/2000/svg"><rect width="1" height="1" style="background:url(javascript:1)"/></svg>`,
			`<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg"></svg>`,
			`<!DOCTYPE svg [<!ENTITY x "y">]><svg xmlns="http://www.w3.org/2000/svg"></svg>`,
			`<svg xmlns="http://www.w3.org/2000/svg"><animate attributeName="x"/></svg>`,
			`<svg xmlns="http://www.w3.org/2000/svg"></svg><script>1</script>`,
			`<div>not a picture</div>`,
			``,
		];
		for (const svg of bad) assert.equal(checkSvg(svg).ok, false, svg);
	});
	it("refuses a picture that is not closed", () => {
		assert.equal(checkSvg(`<svg xmlns="http://www.w3.org/2000/svg"><g></svg>`).ok, false);
	});
});

describe("demoSrcdoc", () => {
	it("puts the policy first in the head, whatever the page looks like", () => {
		for (const page of [
			`<!doctype html><html><head><title>x</title></head><body><script>1</script></body></html>`,
			`<html><body><script>1</script></body></html>`,
			`<script>1</script><p>hi</p>`,
			`<!doctype html><head><script>1</script></head>`,
		]) {
			const out = demoSrcdoc(page);
			const csp = out.indexOf("Content-Security-Policy");
			const script = out.indexOf("<script");
			assert.ok(csp !== -1 && csp < script, out);
			assert.ok(out.includes(DEMO_CSP));
		}
	});
	it("allows no network and no outside code", () => {
		assert.match(DEMO_CSP, /default-src 'none'/);
		assert.match(DEMO_CSP, /connect-src 'none'/);
		assert.doesNotMatch(DEMO_CSP, /https?:/);
	});
	it("says why a page cannot be shown", () => {
		assert.ok(demoProblem(""));
		assert.ok(demoProblem("<p>no script</p>"));
		assert.ok(demoProblem(`<script>1</script><!--${"x".repeat(300_000)}-->`));
		assert.equal(demoProblem("<script>1</script>"), null);
	});
});

describe("cleanMarks", () => {
	it("keeps good marks and drops the rest", () => {
		const marks = cleanMarks([
			{ type: "arrow", x1: 0.1, y1: 0.1, x2: 0.5, y2: 0.5, label: "here" },
			{ type: "arrow", x1: 2, y1: 0, x2: 0, y2: 0 },
			{ type: "label", x: 0.2, y: 0.2, text: "" },
			{ type: "circle", x: 0.5, y: 0.5, r: 0.1 },
			"nonsense",
		]);
		assert.deepEqual(marks.map((m) => m.type), ["arrow", "circle"]);
	});
	it("keeps at most sixteen", () => {
		const many = Array.from({ length: 40 }, () => ({ type: "label", x: 0.5, y: 0.5, text: "a" }));
		assert.equal(cleanMarks(many).length, 16);
	});
});
