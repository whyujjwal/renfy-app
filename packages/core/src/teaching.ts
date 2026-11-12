/**
 * The tutor's teaching tools, as plain facts the API and the apps share: the limits on learner files,
 * the marks the tutor may draw on an image, what a background job looks like to a learner, and the
 * two safety rules for model-written pictures and pages (an allow-list SVG filter, and the one place
 * a demo page gets its content security policy).
 */
import { z } from "zod";

// ------------------------------------------------------------------ learner files

export const FileKinds = ["image", "pdf"] as const;
export type FileKind = (typeof FileKinds)[number];

export const IMAGE_TYPES = ["image/png", "image/jpeg", "image/gif", "image/webp"] as const;
export const PDF_TYPE = "application/pdf";

export const FILE_LIMITS = {
	/** Anthropic refuses images over 5 MB, so we do too. */
	imageBytes: 5 * 1024 * 1024,
	pdfBytes: 20 * 1024 * 1024,
	/** Most files on one message. */
	perMessage: 4,
	/** Most bytes one learner may keep. */
	perLearnerBytes: 200 * 1024 * 1024,
	/** Largest picture, either side, in pixels. */
	maxSide: 12_000,
	/** PDFs longer than this cannot be read. */
	maxPages: 600,
} as const;

export interface FileView {
	id: string;
	name: string;
	kind: FileKind;
	mime: string;
	size: number;
	width: number | null;
	height: number | null;
	pageCount: number | null;
	createdAt: string;
}

/** The small reference kept on a learner's message. */
export interface FileRef {
	id: string;
	name: string;
	kind: FileKind;
}

// ------------------------------------------------------------------ marks on an image

const unit = z.number().min(0).max(1);
const mark = z.discriminatedUnion("type", [
	z.object({ type: z.literal("arrow"), x1: unit, y1: unit, x2: unit, y2: unit, label: z.string().trim().max(60).optional() }),
	z.object({ type: z.literal("box"), x: unit, y: unit, w: unit, h: unit, label: z.string().trim().max(60).optional() }),
	z.object({ type: z.literal("circle"), x: unit, y: unit, r: z.number().min(0.005).max(0.5), label: z.string().trim().max(60).optional() }),
	z.object({ type: z.literal("label"), x: unit, y: unit, text: z.string().trim().min(1).max(60) }),
]);
/** Marks are drawn by the page over the picture. Positions are fractions of its width and height, from the top left. */
export const ImageMarks = z.array(mark).max(16);
export type ImageMark = z.infer<typeof mark>;

/** Keep the marks that are well formed; the tutor's mistakes never break the page. */
export function cleanMarks(raw: unknown): ImageMark[] {
	if (!Array.isArray(raw)) return [];
	const out: ImageMark[] = [];
	for (const m of raw.slice(0, 16)) {
		const parsed = mark.safeParse(m);
		if (parsed.success) out.push(parsed.data);
	}
	return out;
}

// ------------------------------------------------------------------ background jobs, as a learner sees them

export const WorkKinds = ["research", "visual", "demo"] as const;
export type WorkKind = (typeof WorkKinds)[number];
export type WorkStatus = "queued" | "running" | "done" | "error";

export const WORK_LABELS: Record<string, string> = {
	research: "Research",
	visual: "Visual",
	demo: "Demonstration",
	design: "Track design",
};

/** One line in the Background agents list. */
export interface BackgroundJob {
	id: string;
	kind: string;
	/** "Research", "Visual", "Demonstration", "Track design", or the kind's own name. */
	label: string;
	title: string;
	status: WorkStatus;
	/** What it is doing now. */
	activity: string | null;
	/** The start of the result, in plain words. */
	summary: string | null;
	/** Research notes in full (capped). Pictures and pages are opened in their session. */
	text: string | null;
	error: string | null;
	chatId: string | null;
	trackId: string | null;
	designId: string | null;
	createdAt: string;
	updatedAt: string;
}

export interface BackgroundView {
	jobs: BackgroundJob[];
}

// ------------------------------------------------------------------ model-written SVG

export type SvgCheck = { ok: true; svg: string } | { ok: false; problem: string };

const SVG_TAGS = new Set([
	"svg", "g", "defs", "path", "line", "polyline", "polygon", "rect", "circle", "ellipse", "text", "tspan",
	"marker", "lineargradient", "radialgradient", "stop", "clippath", "title", "desc", "symbol", "use",
]);
const SVG_ATTRS = new Set([
	"xmlns", "viewbox", "width", "height", "x", "y", "x1", "y1", "x2", "y2", "cx", "cy", "r", "rx", "ry", "d", "points",
	"fill", "fill-opacity", "fill-rule", "stroke", "stroke-width", "stroke-opacity", "stroke-linecap", "stroke-linejoin",
	"stroke-dasharray", "stroke-dashoffset", "opacity", "transform", "id", "class", "style", "font-family", "font-size",
	"font-weight", "font-style", "text-anchor", "dominant-baseline", "alignment-baseline", "dx", "dy", "letter-spacing",
	"marker-start", "marker-mid", "marker-end", "markerwidth", "markerheight", "refx", "refy", "orient", "markerunits",
	"offset", "stop-color", "stop-opacity", "gradientunits", "gradienttransform", "clip-path", "href", "preserveaspectratio",
	"role", "aria-label", "aria-hidden", "xml:space", "text-decoration", "visibility", "display", "vector-effect",
]);
/** The most an SVG may weigh. */
export const MAX_SVG_BYTES = 100_000;

/**
 * Checks a model-written SVG against an allow-list of shapes and attributes and returns it unchanged,
 * or says what is wrong. It has no scripts, no event handlers, no outside links and no foreign content.
 * The page also shows it in an image element, where scripts cannot run, so this is a second lock.
 */
export function checkSvg(source: string): SvgCheck {
	const svg = source.trim();
	if (!svg) return { ok: false, problem: "The picture is empty." };
	if (svg.length > MAX_SVG_BYTES) return { ok: false, problem: "The picture is too large." };
	if (/<!DOCTYPE|<!ENTITY|<\?|<!\[CDATA\[/i.test(svg)) return { ok: false, problem: "A picture cannot declare entities, a document type or processing instructions." };
	if (/&#|\\/.test(svg.replace(/<text[\s\S]*?<\/text>/gi, ""))) return { ok: false, problem: "A picture cannot use escaped characters outside its text." };
	if (!/^<svg[\s>]/i.test(svg) || !/<\/svg>\s*$/i.test(svg)) return { ok: false, problem: "A picture must be one complete svg element." };
	const tag = /<(\/?)([A-Za-z][\w:-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g;
	let depth = 0;
	let rootClosed = false;
	let match: RegExpExecArray | null;
	let last = 0;
	while ((match = tag.exec(svg))) {
		const between = svg.slice(last, match.index);
		if (/</.test(between)) return { ok: false, problem: "A picture has markup that is not a plain tag." };
		last = tag.lastIndex;
		const [, closing, rawName = "", rest = ""] = match;
		const name = rawName.toLowerCase();
		if (rootClosed) return { ok: false, problem: "A picture must be one svg element and nothing after it." };
		if (!SVG_TAGS.has(name)) return { ok: false, problem: `The element ${name} is not allowed in a picture.` };
		if (closing) {
			depth -= 1;
			if (depth === 0) rootClosed = true;
			continue;
		}
		const selfClosed = /\/\s*$/.test(rest);
		const attrs = /([^\s=/"'<>]+)(?:\s*=\s*("[^"]*"|'[^']*'))?/g;
		let a: RegExpExecArray | null;
		const body = selfClosed ? rest.replace(/\/\s*$/, "") : rest;
		while ((a = attrs.exec(body))) {
			const key = (a[1] ?? "").toLowerCase();
			const value = (a[2] ?? "").slice(1, -1);
			if (!key) continue;
			if (key.startsWith("on")) return { ok: false, problem: "A picture cannot have event handlers." };
			if (key === "xmlns" || key === "xmlns:xlink") {
				if (key === "xmlns" && value !== "http://www.w3.org/2000/svg") return { ok: false, problem: "A picture must use the svg namespace." };
				continue;
			}
			if (key === "xlink:href") return { ok: false, problem: "Use href with a local reference, not xlink:href." };
			if (!SVG_ATTRS.has(key)) return { ok: false, problem: `The attribute ${key} is not allowed in a picture.` };
			if (key === "href" && !/^#[A-Za-z_][\w:.-]*$/.test(value)) return { ok: false, problem: "A picture can only point at parts of itself." };
			if (/javascript:|data:|@import|expression\s*\(/i.test(value)) return { ok: false, problem: "A picture cannot load anything from outside." };
			const urls = value.match(/url\s*\(\s*([^)]*)\)/gi) ?? [];
			for (const u of urls) {
				if (!/^url\(\s*['"]?#[A-Za-z_][\w:.-]*['"]?\s*\)$/i.test(u)) return { ok: false, problem: "A picture can only refer to its own parts with url(#id)." };
			}
		}
		if (!selfClosed) depth += 1;
		else if (depth === 0) rootClosed = true;
	}
	if (svg.slice(last).trim() !== "") return { ok: false, problem: "A picture has text outside its elements." };
	if (depth !== 0) return { ok: false, problem: "A picture has an element that is not closed." };
	return { ok: true, svg };
}

// ------------------------------------------------------------------ model-written pages

/** The most a demonstration page may weigh. */
export const MAX_DEMO_BYTES = 200_000;

/**
 * The policy every demonstration page runs under. No network of any kind, no frames, no forms:
 * the page can compute and draw, and that is all. Inline scripts and styles are the only code allowed.
 */
export const DEMO_CSP =
	"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; " +
	"connect-src 'none'; frame-src 'none'; form-action 'none'; base-uri 'none'";

/** The only attributes the iframe that shows a demonstration may carry for sandboxing. Never allow-same-origin. */
export const DEMO_SANDBOX = "allow-scripts";

const CSP_TAG = `<meta http-equiv="Content-Security-Policy" content="${DEMO_CSP}">`;

/**
 * The document to put in the iframe's srcdoc: the tutor's page with our policy as the first thing in its head.
 * The page shows in a sandboxed frame with an opaque origin, so it cannot reach Renfy's cookies, storage or API.
 */
export function demoSrcdoc(html: string): string {
	const source = html.trim();
	const head = /<head(\s[^>]*)?>/i.exec(source);
	if (head) return source.slice(0, head.index + head[0].length) + CSP_TAG + source.slice(head.index + head[0].length);
	const root = /<html(\s[^>]*)?>/i.exec(source);
	if (root) return source.slice(0, root.index + root[0].length) + `<head>${CSP_TAG}</head>` + source.slice(root.index + root[0].length);
	const doctype = /^<!doctype[^>]*>/i.exec(source);
	const body = doctype ? source.slice(doctype[0].length) : source;
	return `<!doctype html><html><head>${CSP_TAG}</head><body>${body}</body></html>`;
}

/** Why a demonstration page cannot be shown, or null when it can. */
export function demoProblem(html: string): string | null {
	const source = html.trim();
	if (!source) return "The page is empty.";
	if (source.length > MAX_DEMO_BYTES) return "The page is too large.";
	if (!/<script[\s>]/i.test(source)) return "The page has no script, so nothing on it can change.";
	return null;
}
