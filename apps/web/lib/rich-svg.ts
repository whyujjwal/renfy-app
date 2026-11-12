/**
 * Rebuilds an SVG that a drawing library produced from a lesson's code block, keeping only what a static picture needs.
 * Adapted from the LearnHarness "Rich code blocks" plugin (AGPL-3.0, see components/rich/THIRD-PARTY.md), with its
 * allowlist approach kept: the parsed tree is never inserted. Elements, attribute names and values are copied only if
 * they are on the list, so no script, event handler, style rule, animation, link or outside reference survives.
 */
const NS = "http://www.w3.org/2000/svg";
export const SVG_LIMIT = 2 * 1024 * 1024;
const ELEMENTS = new Set(["svg", "g", "defs", "path", "rect", "circle", "ellipse", "line", "polyline", "polygon", "text", "tspan", "title", "desc", "clipPath", "linearGradient", "radialGradient", "stop", "marker"]);
const NUMERIC = new Set(["x", "y", "x1", "y1", "x2", "y2", "cx", "cy", "r", "rx", "ry", "width", "height", "dx", "dy", "stroke-width", "stroke-dashoffset", "font-size", "offset", "markerWidth", "markerHeight", "refX", "refY"]);
const ENUMS: Record<string, readonly string[]> = {
	"stroke-linecap": ["butt", "round", "square"],
	"stroke-linejoin": ["miter", "round", "bevel"],
	"fill-rule": ["nonzero", "evenodd"],
	"text-anchor": ["start", "middle", "end"],
	"font-style": ["normal", "italic", "oblique"],
	"font-weight": ["normal", "bold", "100", "200", "300", "400", "500", "600", "700", "800", "900"],
	"dominant-baseline": ["auto", "middle", "central", "hanging", "alphabetic"],
	gradientUnits: ["userSpaceOnUse", "objectBoundingBox"],
	clipPathUnits: ["userSpaceOnUse", "objectBoundingBox"],
};
const num = "[-+]?(?:\\d+(?:\\.\\d*)?|\\.\\d+)(?:[eE][-+]?\\d+)?";
const LENGTH = new RegExp(`^${num}(?:px|pt|em|ex|%)?$`);
const NUMBER_LIST = new RegExp(`^${num}(?:[\\s,]+${num})*$`);
const TRANSFORM = new RegExp(`^(?:(?:matrix|translate|scale|rotate|skewX|skewY)\\(\\s*${num}(?:[\\s,]+${num})*\\s*\\)\\s*)+$`);
const STYLE_ATTRS = ["fill", "stroke", "color", "fill-opacity", "stroke-opacity", "opacity", "stroke-width", "stroke-dasharray", "stroke-linecap", "stroke-linejoin", "font-family", "font-size", "font-style", "font-weight", "text-anchor", "dominant-baseline"];
const COLOR = /^(?:none|currentcolor|[a-z]+|#[\da-f]{3,8}|(?:rgb|hsl)a?\([\d\s.,%+/-]+\))$/i;

/** The ink the drawing uses for its plain lines, by the colours the libraries draw them in. Both follow the page's colours. */
const INK: Record<string, string> = { "#000": "var(--rcb-ink)", "#000000": "var(--rcb-ink)", black: "var(--rcb-ink)", "rgb(0,0,0)": "var(--rcb-ink)", "#222": "var(--rcb-ink)", "#222222": "var(--rcb-ink)", "#666": "var(--rcb-soft)", "#666666": "var(--rcb-soft)" };
const inkFor = (value: string) => INK[value.toLowerCase().replace(/\s+/g, "")];

function viewBox(value: string): string | undefined {
	const n = value.trim().split(/[\s,]+/).map(Number);
	return n.length === 4 && n.every(Number.isFinite) && n[2]! > 0 && n[3]! > 0 ? n.join(" ") : undefined;
}

function safeValue(name: string, raw: string): string | undefined {
	const value = raw.trim();
	if (value === "") return undefined;
	if (NUMERIC.has(name)) return LENGTH.test(value) ? value : undefined;
	if (name === "viewBox") return viewBox(value);
	if (name === "d") return /^[MmZzLlHhVvCcSsQqTtAa0-9eE.,+\s-]+$/.test(value) ? value : undefined;
	if (name === "points") return NUMBER_LIST.test(value) ? value : undefined;
	if (["transform", "gradientTransform"].includes(name)) return TRANSFORM.test(value) ? value : undefined;
	if (["fill", "stroke", "color", "stop-color"].includes(name)) {
		if (!COLOR.test(value)) return undefined;
		return inkFor(value) ?? value;
	}
	if (["opacity", "fill-opacity", "stroke-opacity", "stop-opacity"].includes(name)) return LENGTH.test(value) ? value : undefined;
	if (name === "stroke-dasharray") return value === "none" || NUMBER_LIST.test(value) ? value : undefined;
	if (name === "font-family") return /^[a-z\d ,"'-]+$/i.test(value) ? value : undefined;
	if (name === "preserveAspectRatio") return /^(?:none|x(?:Min|Mid|Max)Y(?:Min|Mid|Max)(?:\s+(?:meet|slice))?)$/.test(value) ? value : undefined;
	return ENUMS[name]?.includes(value) ? value : undefined;
}

function copy(element: Element): SVGElement | undefined {
	if (element.namespaceURI !== NS || !ELEMENTS.has(element.localName)) return undefined;
	const out = document.createElementNS(NS, element.localName);
	for (const a of Array.from(element.attributes)) {
		if (a.namespaceURI) continue;
		const v = safeValue(a.localName, a.value);
		if (v !== undefined) out.setAttribute(a.localName, v);
	}
	// Style declarations are parsed by the browser, then only the listed properties are admitted, as attributes.
	const style = (element as SVGElement).style;
	if (style) for (const p of STYLE_ATTRS) {
		const v = safeValue(p, style.getPropertyValue(p));
		if (v !== undefined) out.setAttribute(p, v);
	}
	for (const child of Array.from(element.childNodes)) {
		if (child.nodeType === 3 && ["text", "tspan", "title", "desc"].includes(element.localName)) out.append(document.createTextNode(child.textContent ?? ""));
		else if (child.nodeType === 1) {
			const safe = copy(child as Element);
			if (safe) out.append(safe);
		}
	}
	return out;
}

/** A static, inert copy of `source`. Throws a plain Error when the picture cannot be made safely. */
export function sanitizeSvg(source: string, label: string): SVGSVGElement {
	if (source.length > SVG_LIMIT) throw new Error("This picture is too large to show.");
	if (/<!DOCTYPE|<!ENTITY/i.test(source)) throw new Error("This picture could not be shown.");
	const doc = new DOMParser().parseFromString(source, "image/svg+xml");
	if (doc.querySelector("parsererror") || doc.documentElement.localName !== "svg" || doc.documentElement.namespaceURI !== NS) throw new Error("This picture could not be drawn.");
	const svg = copy(doc.documentElement) as SVGSVGElement;
	if (!svg.getAttribute("viewBox")) {
		const w = parseFloat(svg.getAttribute("width") ?? "");
		const h = parseFloat(svg.getAttribute("height") ?? "");
		if (!(w > 0 && h > 0)) throw new Error("This picture has no size.");
		svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
	}
	const vb = svg.getAttribute("viewBox")!.split(" ").map(Number);
	svg.setAttribute("width", String(vb[2]));
	svg.removeAttribute("height");
	svg.setAttribute("role", "img");
	svg.setAttribute("aria-label", label);
	svg.setAttribute("preserveAspectRatio", "xMidYMid meet");
	// SVG's own default fill is black; make it follow the page.
	if (!svg.hasAttribute("fill")) svg.setAttribute("fill", "var(--rcb-ink)");
	return svg;
}
