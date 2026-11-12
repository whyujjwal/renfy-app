"use client";

import { useCallback, useEffect, useRef, useState, type MutableRefObject } from "react";
import { Eraser, Pencil, Trash2, Undo2 } from "lucide-react";
import type { TurnImage } from "@renfy/core/plugins";
import { ERASER_RADIUS, eraseAt, exportPng, hasInk, paint, SHEET, undo, type Point, type Stroke } from "@/lib/drawing";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui";

/** The learner's drawing for one place (a message box, a question, a problem). */
export interface Drawing {
	strokes: Stroke[];
	setStrokes: (s: Stroke[]) => void;
	open: boolean;
	setOpen: (o: boolean) => void;
	/** The PNG to send, or none when nothing is drawn. Uses the colours the page shows now. */
	images: () => TurnImage[];
	clear: () => void;
	/** The colours the page shows now, kept by the pad so the picture sent matches what the learner saw. */
	colours: MutableRefObject<{ ink: string; background: string }>;
}

export function useDrawing(): Drawing {
	const [strokes, setStrokes] = useState<Stroke[]>([]);
	const [open, setOpen] = useState(false);
	const colours = useRef({ ink: "#000", background: "#fff" });
	return {
		colours,
		strokes,
		setStrokes,
		open,
		setOpen,
		images: () => {
			const data = exportPng(strokes, colours.current.ink, colours.current.background);
			return data ? [{ mediaType: "image/png", data }] : [];
		},
		clear: () => {
			setStrokes([]);
			setOpen(false);
		},
	};
}

const tool = "flex size-10 items-center justify-center rounded-xl border border-input bg-card text-foreground hover:bg-accent md:size-9";

/** A sheet to draw on with a finger, a pen or a mouse. Pen and Eraser, Undo, Clear. */
export function DrawingPad({ drawing, label = "Drawing" }: { drawing: Drawing; label?: string }) {
	const canvas = useRef<HTMLCanvasElement>(null);
	const live = useRef<Stroke | null>(null);
	const [tool_, setTool] = useState<"pen" | "eraser">("pen");
	const { strokes, setStrokes } = drawing;

	const colours = useCallback(() => {
		const el = canvas.current;
		if (!el) return { ink: "#000", background: "#fff" };
		const style = getComputedStyle(el);
		return { ink: style.color, background: style.backgroundColor };
	}, []);

	const redraw = useCallback(
		(list: readonly Stroke[]) => {
			const el = canvas.current;
			const ctx = el?.getContext("2d");
			if (!el || !ctx) return;
			const c = colours();
			ctx.setTransform(1, 0, 0, 1, 0, 0);
			ctx.clearRect(0, 0, el.width, el.height);
			ctx.setTransform(el.width / SHEET.width, 0, 0, el.height / SHEET.height, 0, 0);
			drawing.colours.current = c;
			paint(ctx, list, c.ink);
		},
		[colours, drawing.colours],
	);

	// The bitmap is a fixed size; the page scales it. Redraw whenever the strokes or the theme change.
	useEffect(() => {
		const el = canvas.current;
		if (!el) return;
		el.width = Math.round(SHEET.width * 0.75);
		el.height = Math.round(SHEET.height * 0.75);
		redraw(strokes);
	}, [strokes, redraw]);

	useEffect(() => {
		const mq = new MutationObserver(() => redraw(strokes));
		mq.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-theme"] });
		return () => mq.disconnect();
	}, [redraw, strokes]);

	const at = (e: React.PointerEvent): Point => {
		const r = canvas.current!.getBoundingClientRect();
		return { x: ((e.clientX - r.left) / r.width) * SHEET.width, y: ((e.clientY - r.top) / r.height) * SHEET.height };
	};

	function down(e: React.PointerEvent<HTMLCanvasElement>) {
		if (e.button !== 0 && e.pointerType === "mouse") return;
		e.currentTarget.setPointerCapture(e.pointerId);
		const p = at(e);
		if (tool_ === "eraser") {
			live.current = { points: [] };
			setStrokes(eraseAt(strokes, p, ERASER_RADIUS));
			return;
		}
		live.current = { points: [p] };
		redraw([...strokes, live.current]);
	}
	function move(e: React.PointerEvent<HTMLCanvasElement>) {
		if (!live.current) return;
		const p = at(e);
		if (tool_ === "eraser") {
			setStrokes(eraseAt(strokes, p, ERASER_RADIUS));
			return;
		}
		live.current.points.push(p);
		redraw([...strokes, live.current]);
	}
	function up() {
		const s = live.current;
		live.current = null;
		if (s && tool_ === "pen" && s.points.length > 0) setStrokes([...strokes, s]);
	}

	return (
		<div className="space-y-2" role="group" aria-label={label}>
			<div className="flex flex-wrap items-center gap-2">
				<button type="button" className={cn(tool, tool_ === "pen" && "border-primary bg-brand-soft text-primary")} aria-label="Pen" aria-pressed={tool_ === "pen"} title="Pen" onClick={() => setTool("pen")}>
					<Pencil className="size-[18px]" aria-hidden="true" />
				</button>
				<button type="button" className={cn(tool, tool_ === "eraser" && "border-primary bg-brand-soft text-primary")} aria-label="Eraser" aria-pressed={tool_ === "eraser"} title="Eraser" onClick={() => setTool("eraser")}>
					<Eraser className="size-[18px]" aria-hidden="true" />
				</button>
				<button type="button" className={cn(tool, "disabled:opacity-50")} aria-label="Undo the last stroke" title="Undo" disabled={!hasInk(strokes)} onClick={() => setStrokes(undo(strokes))}>
					<Undo2 className="size-[18px]" aria-hidden="true" />
				</button>
				<button type="button" className={cn(tool, "disabled:opacity-50")} aria-label="Clear the drawing" title="Clear" disabled={!hasInk(strokes)} onClick={() => setStrokes([])}>
					<Trash2 className="size-[18px]" aria-hidden="true" />
				</button>
				<button type="button" className="ml-auto min-h-10 rounded-xl px-3 text-base text-muted-foreground hover:bg-accent hover:text-foreground md:min-h-9" onClick={() => drawing.setOpen(false)}>
					Close
				</button>
			</div>
			<canvas
				ref={canvas}
				role="img"
				aria-label="Drawing sheet. Draw with a finger, a pen or a mouse."
				onPointerDown={down}
				onPointerMove={move}
				onPointerUp={up}
				onPointerCancel={up}
				className="aspect-[5/3] max-h-[40dvh] w-full touch-none rounded-xl border border-input bg-card text-foreground"
			/>
			<p className="text-sm text-muted-foreground">{hasInk(strokes) ? "Your drawing is sent with your next answer." : "Draw here. It is sent with your next answer."}</p>
		</div>
	);
}

/** The button that opens the pad. */
export function DrawButton({ drawing, disabled }: { drawing: Drawing; disabled?: boolean }) {
	return (
		// The same quiet button as Attach and Dictate beside it; a drawing waiting to be sent turns it the primary colour.
		<Button
			variant="ghost"
			size="sm"
			disabled={disabled}
			aria-expanded={drawing.open}
			aria-label={drawing.open ? "Hide the drawing pad" : hasInk(drawing.strokes) ? "Show the drawing pad, you have a drawing" : "Draw an answer"}
			title="Draw"
			onClick={() => drawing.setOpen(!drawing.open)}
			className={cn(hasInk(drawing.strokes) && "text-primary", drawing.open && "bg-accent")}
		>
			<Pencil aria-hidden="true" />
			{hasInk(drawing.strokes) ? "Drawing added" : "Draw"}
		</Button>
	);
}

/** Drawings the learner sent earlier, shown small in the transcript. */
export function DrawingThumbs({ chatId, ids }: { chatId: string; ids?: string[] }) {
	if (!ids?.length) return null;
	return (
		<div className="flex flex-wrap justify-end gap-2">
			{ids.map((id, i) => (
				// eslint-disable-next-line @next/next/no-img-element
				<img key={id} src={`/api/v1/chats/${encodeURIComponent(chatId)}/drawings/${encodeURIComponent(id)}`} alt={`Your drawing ${i + 1}`} className="max-h-40 rounded-xl border border-border bg-card" loading="lazy" />
			))}
		</div>
	);
}
