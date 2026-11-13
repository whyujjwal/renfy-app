"use client";

/**
 * The map: every idea as a dot, every argument as lines, regions outlined by the session that
 * taught them. One canvas, redrawn only when something changes. Pan by dragging the background,
 * move an idea by dragging it, zoom with the wheel or the buttons. Colours are read from the
 * theme's CSS variables each time it draws, so light and dark both look right.
 * Ported in spirit from LearnHarness's graph canvas (AGPL-3.0); layout is core/graph-layout.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Minus, Plus, Maximize2 } from "lucide-react";
import type { GraphSnapshot, Position } from "@renfy/core/graph";
import { fitTransform, layoutGraph, nodeAt, screenToWorld, zoomAt, type RenderSettings, type Transform } from "@renfy/core/graph-layout";

interface Palette {
	background: string;
	foreground: string;
	muted: string;
	border: string;
	primary: string;
	card: string;
	hues: string[];
	font: string;
}

function readPalette(): Palette {
	const css = getComputedStyle(document.documentElement);
	const v = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
	return {
		background: v("--rf-background", "transparent"),
		foreground: v("--rf-foreground", "currentColor"),
		muted: v("--rf-muted-foreground", "gray"),
		border: v("--rf-border", "gray"),
		primary: v("--rf-primary", "blue"),
		card: v("--rf-card", "white"),
		// Sky first, then navy, then light sky: the graph never leaves the one hue.
		hues: [v("--rf-brand", "#1a9bdc"), v("--rf-foreground", "#062c40"), `color-mix(in srgb, ${v("--rf-brand", "#1a9bdc")} 45%, ${v("--rf-card", "white")})`],
		font: getComputedStyle(document.body).fontFamily || "sans-serif",
	};
}

/** Re-read the palette when the theme changes. */
function usePalette(): Palette | null {
	const [palette, setPalette] = useState<Palette | null>(null);
	useEffect(() => {
		const update = () => setPalette(readPalette());
		update();
		const observer = new MutationObserver(update);
		observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-theme", "style"] });
		const media = window.matchMedia?.("(prefers-color-scheme: dark)");
		media?.addEventListener?.("change", update);
		return () => {
			observer.disconnect();
			media?.removeEventListener?.("change", update);
		};
	}, []);
	return palette;
}

const hueOf = (id: string, hues: string[]) => {
	let h = 0;
	for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
	return hues[h % hues.length]!;
};

export interface GraphCanvasProps {
	graph: GraphSnapshot;
	render: RenderSettings;
	selectedId: string | null;
	picked: ReadonlySet<string>;
	onSelect: (id: string | null) => void;
	/** Called when ideas are given places (first layout) or moved by hand. */
	onPlaced: (positions: Record<string, Position>) => void;
}

export function GraphCanvas({ graph, render, selectedId, picked, onSelect, onPlaced }: GraphCanvasProps) {
	const wrap = useRef<HTMLDivElement>(null);
	const canvas = useRef<HTMLCanvasElement>(null);
	const palette = usePalette();
	const [size, setSize] = useState({ w: 0, h: 0 });
	const view = useRef<Transform>({ x: 0, y: 0, k: 1 });
	const places = useRef<Record<string, Position>>({});
	const drag = useRef<{ mode: "pan" | "node"; id?: string; sx: number; sy: number; moved: boolean; start: Transform } | null>(null);
	const frame = useRef(0);
	const fitted = useRef(false);
	const latest = useRef({ graph, render, selectedId, picked, palette, size });
	latest.current = { graph, render, selectedId, picked, palette, size };

	const ideaIds = useMemo(() => new Set(graph.propositions.map((n) => n.id)), [graph.propositions]);

	const draw = useCallback(() => {
		frame.current = 0;
		const el = canvas.current;
		const ctx = el?.getContext("2d");
		const { graph: g, render: r, selectedId: sel, picked: pk, palette: pal, size: sz } = latest.current;
		if (!el || !ctx || !pal || sz.w === 0) return;
		const dpr = window.devicePixelRatio || 1;
		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		ctx.clearRect(0, 0, sz.w, sz.h);
		const t = view.current;
		const at = places.current;
		ctx.save();
		ctx.translate(t.x, t.y);
		ctx.scale(t.k, t.k);

		// Regions: a soft circle round each session's ideas.
		for (const c of g.clusters) {
			const pts = c.members.map((m) => at[m]).filter((p): p is Position => !!p);
			if (pts.length < 3) continue;
			const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length;
			const cy = pts.reduce((s, p) => s + p.y, 0) / pts.length;
			const rad = Math.max(...pts.map((p) => Math.hypot(p.x - cx, p.y - cy))) + 34;
			const hue = hueOf(c.id, pal.hues);
			ctx.globalAlpha = 0.1;
			ctx.fillStyle = hue;
			ctx.beginPath();
			ctx.arc(cx, cy, rad, 0, Math.PI * 2);
			ctx.fill();
			ctx.globalAlpha = 0.5;
			ctx.strokeStyle = hue;
			ctx.lineWidth = 1 / t.k;
			ctx.setLineDash([5 / t.k, 5 / t.k]);
			ctx.stroke();
			ctx.setLineDash([]);
			if (r.clusterLabels && c.label) {
				ctx.globalAlpha = 0.9;
				ctx.fillStyle = pal.muted;
				ctx.font = `${12.5 / t.k}px ${pal.font}`;
				ctx.textAlign = "center";
				ctx.fillText(c.label.length > 40 ? `${c.label.slice(0, 38)}...` : c.label, cx, cy - rad - 6 / t.k);
			}
		}
		ctx.globalAlpha = 1;

		// Lines, with a small arrowhead at the conclusion.
		ctx.strokeStyle = pal.muted;
		ctx.fillStyle = pal.muted;
		ctx.lineWidth = r.edgeWidth / t.k;
		ctx.globalAlpha = 0.7;
		for (const e of g.edges) {
			const a = at[e.from];
			const b = at[e.to];
			if (!a || !b) continue;
			const toIdea = ideaIds.has(e.to);
			const back = toIdea ? r.nodeSize + 2 : 0;
			const angle = Math.atan2(b.y - a.y, b.x - a.x);
			const ex = b.x - Math.cos(angle) * back;
			const ey = b.y - Math.sin(angle) * back;
			ctx.beginPath();
			ctx.moveTo(a.x, a.y);
			ctx.lineTo(ex, ey);
			ctx.stroke();
			if (toIdea) {
				const head = 8;
				ctx.beginPath();
				ctx.moveTo(ex, ey);
				ctx.lineTo(ex - Math.cos(angle - 0.4) * head, ey - Math.sin(angle - 0.4) * head);
				ctx.lineTo(ex - Math.cos(angle + 0.4) * head, ey - Math.sin(angle + 0.4) * head);
				ctx.closePath();
				ctx.fill();
			}
		}
		ctx.globalAlpha = 1;

		// Junctions of arguments with several premises: a small dot.
		for (const j of g.impLinks) {
			const p = at[j.id];
			if (!p) continue;
			ctx.fillStyle = pal.muted;
			ctx.beginPath();
			ctx.arc(p.x, p.y, 2.5, 0, Math.PI * 2);
			ctx.fill();
		}

		// Ideas.
		const showNames = t.k >= r.labelZoom;
		ctx.font = `${12.5 / Math.max(t.k, 0.6)}px ${pal.font}`;
		ctx.textAlign = "center";
		for (const n of g.propositions) {
			const p = at[n.id];
			if (!p) continue;
			const isSel = sel === n.id;
			const isPick = pk.has(n.id);
			const birth = n.provenance[0]?.chatId ?? n.id;
			ctx.fillStyle = hueOf(birth, pal.hues);
			ctx.beginPath();
			ctx.arc(p.x, p.y, r.nodeSize, 0, Math.PI * 2);
			ctx.fill();
			ctx.lineWidth = (isSel || isPick ? 3 : 1.5) / t.k;
			ctx.strokeStyle = isSel || isPick ? pal.primary : pal.card;
			ctx.stroke();
			if (showNames || isSel || isPick) {
				ctx.fillStyle = pal.foreground;
				ctx.fillText(n.name.length > 28 ? `${n.name.slice(0, 26)}...` : n.name, p.x, p.y + r.nodeSize + 14 / Math.max(t.k, 0.6));
			}
		}
		ctx.restore();
	}, [ideaIds]);

	const redraw = useCallback(() => {
		if (!frame.current) frame.current = requestAnimationFrame(draw);
	}, [draw]);

	// Size.
	useEffect(() => {
		const el = wrap.current;
		if (!el) return;
		const measure = () => {
			const w = el.clientWidth;
			const h = el.clientHeight;
			setSize({ w, h });
			const c = canvas.current;
			if (c) {
				const dpr = window.devicePixelRatio || 1;
				c.width = Math.round(w * dpr);
				c.height = Math.round(h * dpr);
			}
		};
		measure();
		if (typeof ResizeObserver === "undefined") return;
		const ro = new ResizeObserver(measure);
		ro.observe(el);
		return () => ro.disconnect();
	}, []);

	// Places: keep saved ones, lay out the rest next to them.
	useEffect(() => {
		const saved = graph.positions ?? {};
		const ids = graph.nodes.map((n) => n.id);
		const missing = ids.some((id) => !places.current[id] && !saved[id]);
		if (missing || Object.keys(places.current).length === 0) {
			const next = layoutGraph({ ids, edges: graph.edges, clusters: graph.clusters, anchors: { ...saved, ...places.current } });
			places.current = next;
			if (missing && Object.keys(next).length > 0) onPlaced(Object.fromEntries(ids.map((id) => [id, next[id]!])));
		} else {
			places.current = { ...saved, ...places.current };
		}
		if (!fitted.current && size.w > 0) {
			view.current = fitTransform(places.current, size.w, size.h, 56);
			fitted.current = true;
		}
		redraw();
	}, [graph, size, onPlaced, redraw]);

	useEffect(() => {
		redraw();
	}, [render, selectedId, picked, palette, size, redraw]);

	// React's development mode mounts, unmounts and mounts again. Forget the cancelled frame, or nothing is ever drawn again.
	useEffect(
		() => () => {
			cancelAnimationFrame(frame.current);
			frame.current = 0;
		},
		[],
	);

	// The wheel zooms. It must not scroll the page, so it is attached by hand, not passive.
	useEffect(() => {
		const el = canvas.current;
		if (!el) return;
		const onWheel = (e: WheelEvent) => {
			e.preventDefault();
			const box = el.getBoundingClientRect();
			view.current = zoomAt(view.current, Math.exp(-e.deltaY * 0.0015), e.clientX - box.left, e.clientY - box.top);
			redraw();
		};
		el.addEventListener("wheel", onWheel, { passive: false });
		return () => el.removeEventListener("wheel", onWheel);
	}, [redraw]);

	const point = (e: React.PointerEvent) => {
		const box = canvas.current!.getBoundingClientRect();
		return { sx: e.clientX - box.left, sy: e.clientY - box.top };
	};
	const ideaPlaces = () => Object.fromEntries(Object.entries(places.current).filter(([id]) => ideaIds.has(id)));
	const hit = (sx: number, sy: number) => {
		const w = screenToWorld(view.current, sx, sy);
		return nodeAt(ideaPlaces(), w.x, w.y, (latest.current.render.nodeSize + 6) / Math.max(view.current.k, 0.5));
	};

	function down(e: React.PointerEvent) {
		const { sx, sy } = point(e);
		canvas.current?.setPointerCapture?.(e.pointerId);
		const id = hit(sx, sy);
		drag.current = { mode: id ? "node" : "pan", id: id ?? undefined, sx, sy, moved: false, start: { ...view.current } };
	}
	function move(e: React.PointerEvent) {
		const d = drag.current;
		if (!d) return;
		const { sx, sy } = point(e);
		if (!d.moved && Math.hypot(sx - d.sx, sy - d.sy) < 4) return;
		d.moved = true;
		if (d.mode === "pan") view.current = { ...d.start, x: d.start.x + (sx - d.sx), y: d.start.y + (sy - d.sy) };
		else if (d.id) places.current[d.id] = screenToWorld(view.current, sx, sy);
		redraw();
	}
	function up() {
		const d = drag.current;
		drag.current = null;
		if (!d) return;
		if (!d.moved) onSelect(d.id ?? null);
		else if (d.mode === "node" && d.id) onPlaced({ [d.id]: places.current[d.id]! });
	}
	function zoomBy(f: number) {
		view.current = zoomAt(view.current, f, size.w / 2, size.h / 2);
		redraw();
	}
	function keys(e: React.KeyboardEvent) {
		const step = 40;
		const t = view.current;
		if (e.key === "ArrowLeft") view.current = { ...t, x: t.x + step };
		else if (e.key === "ArrowRight") view.current = { ...t, x: t.x - step };
		else if (e.key === "ArrowUp") view.current = { ...t, y: t.y + step };
		else if (e.key === "ArrowDown") view.current = { ...t, y: t.y - step };
		else if (e.key === "+" || e.key === "=") view.current = zoomAt(t, 1.2, size.w / 2, size.h / 2);
		else if (e.key === "-") view.current = zoomAt(t, 1 / 1.2, size.w / 2, size.h / 2);
		else return;
		e.preventDefault();
		redraw();
	}

	const button = "flex size-10 items-center justify-center rounded-[10px] border border-input bg-card text-foreground hover:bg-accent md:size-9";
	return (
		<div ref={wrap} className="relative h-[34rem] overflow-hidden rounded-2xl border border-border bg-card" data-testid="graph-canvas">
			<canvas
				ref={canvas}
				tabIndex={0}
				role="img"
				aria-label="Map of your ideas and how they connect. Drag to move around, scroll to zoom. The Chains view lists the same ideas."
				onPointerDown={down}
				onPointerMove={move}
				onPointerUp={up}
				onPointerCancel={up}
				onKeyDown={keys}
				className="size-full touch-none cursor-grab rounded-[14px] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary active:cursor-grabbing"
				style={{ width: "100%", height: "100%" }}
			/>
			<div className="absolute bottom-3 right-3 flex flex-col gap-2">
				<button type="button" aria-label="Zoom in" title="Zoom in" className={button} onClick={() => zoomBy(1.3)}>
					<Plus className="size-4" aria-hidden="true" />
				</button>
				<button type="button" aria-label="Zoom out" title="Zoom out" className={button} onClick={() => zoomBy(1 / 1.3)}>
					<Minus className="size-4" aria-hidden="true" />
				</button>
				<button
					type="button"
					aria-label="Fit everything"
					title="Fit everything"
					className={button}
					onClick={() => {
						view.current = fitTransform(places.current, size.w, size.h, 56);
						redraw();
					}}
				>
					<Maximize2 className="size-4" aria-hidden="true" />
				</button>
			</div>
		</div>
	);
}
