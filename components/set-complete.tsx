"use client";

/**
 * SET COMPLETE (Renfy coach): the panel that marks the end of a set. A small
 * live 3D scene of the set's piece (it lifts, a tick pops in, a burst of clay
 * shapes falls away), the title, a sentence or two about what happened, the
 * takeaway when there is one, the week and the streak, and two buttons.
 *
 * `SetCompleteView` is the markup (pure props: the render-test seam).
 * `SetCompleteDialog` adds the portal, Escape, a click outside, and focus.
 * The words come from src/core/set-complete.ts.
 */
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CheckIcon } from "lucide-react";
import { StartError } from "@/components/budget-notice";
import { Equipment } from "@/components/gym/equipment-img";
import type { EquipmentKind, GymColor } from "@/components/gym/palette";
import { WeekRow } from "@/components/week-row";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import type { WeekDay } from "@/src/core";
import { setCompleteButtons, setCompleteWords, type NextSetKind, type SetFacts } from "@/src/core";

/** The piece that stands for a set: cards for a warm up, the book for a lesson, the cube for a problem, the dumbbell for practice. */
export function pieceFor(role: SetFacts["role"], problem: boolean): EquipmentKind {
	if (role === "review") return "cards";
	if (role === "practice") return "dumbbell";
	return problem ? "cube" : "book";
}

/** The piece on a pedestal, live in 3D when it can be; the picture with a tick otherwise. */
function SetPiece({ kind }: { kind: EquipmentKind }) {
	const canvas = useRef<HTMLCanvasElement>(null);
	const [live, setLive] = useState(false);

	useEffect(() => {
		const el = canvas.current;
		if (!el) return;
		// With "reduce motion" on, the still picture with its tick stays.
		if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
		let dead = false;
		let handle: { dispose: () => void } | null = null;
		/** Release the scene once, whichever way it ends: closing, a lost context, or a failure. */
		const release = () => {
			const h = handle;
			handle = null;
			h?.dispose();
		};
		import("@/components/gym/set-scene")
			.then(({ mountSetPiece }) => {
				// Closed before the scene was ready: nothing was built, so nothing is left to free.
				if (dead) return;
				try {
					handle = mountSetPiece(el, {
						equipment: kind,
						onLost: () => {
							release();
							setLive(false);
						},
					});
					setLive(true);
				} catch {
					// The scene failed to build (it frees what it made): the picture stays.
					handle = null;
				}
			})
			.catch(() => {
				// No WebGL, or the scene could not be loaded: the picture stays.
			});
		return () => {
			dead = true;
			release();
		};
	}, [kind]);

	return (
		<div data-testid="set-piece" data-live={live ? "" : undefined} className="rf-stage rf-lanes relative aspect-[2/1] w-full rounded-[20px]">
			<span className={`absolute inset-0 flex items-center justify-center transition-opacity duration-500 ${live ? "opacity-0" : "opacity-100"}`}>
				<span className="relative">
					<Equipment kind={kind} size={120} className="size-[120px]" />
					<span data-testid="set-tick" className="absolute -right-3 top-1 flex size-8 items-center justify-center rounded-full bg-success text-white">
						<CheckIcon className="size-5" strokeWidth={3} aria-hidden="true" />
					</span>
				</span>
			</span>
			<canvas ref={canvas} aria-hidden="true" className={`pointer-events-none absolute inset-0 size-full transition-opacity duration-500 ${live ? "opacity-100" : "opacity-0"}`} />
		</div>
	);
}

/** Fades its children in when they first appear (not with "reduce motion"): used for what arrives after the panel opens. */
function FadeIn({ children }: { children: React.ReactNode }) {
	const [on, setOn] = useState(false);
	useEffect(() => {
		const id = requestAnimationFrame(() => setOn(true));
		return () => cancelAnimationFrame(id);
	}, []);
	return <div className={cn("transition-opacity duration-500 motion-reduce:opacity-100 motion-reduce:transition-none", on ? "opacity-100" : "opacity-0")}>{children}</div>;
}

/** A takeaway as the Notebook shows it: the line, then where it came from. */
export interface SetTakeaway {
	text: string;
	/** "Section 4.1: Softmax Regression". */
	source: string;
	trackTitle: string;
	gear: { kind: EquipmentKind; color: GymColor };
	/** "Tue 10 Nov". */
	day: string;
}

export interface SetCompleteProps {
	facts: SetFacts;
	takeaway?: SetTakeaway;
	/** The last seven days (today last) and the streak sentence; null while they are unknown. */
	week: readonly WeekDay[] | null;
	streak: string | null;
	/** The next set today, when there is one. */
	next: NextSetKind | null;
	titleId?: string;
	onMain?: () => void;
	onStay?: () => void;
	mainRef?: React.Ref<HTMLButtonElement>;
	/** The numbers and the week have arrived (or have failed to). While false their space is held, so nothing jumps. */
	ready?: boolean;
	/** The main button is starting the next set. */
	busy?: boolean;
	error?: string | null;
}

export function SetCompleteView({ facts, takeaway, week, streak, next, titleId = "set-complete-title", onMain = () => {}, onStay = () => {}, mainRef, ready = true, busy = false, error = null }: SetCompleteProps) {
	const words = setCompleteWords(facts);
	const buttons = setCompleteButtons({ next, workoutDone: facts.workoutDone });
	const [lead, ...rest] = words.sentences;
	return (
		<div data-testid="set-complete" data-title={words.title} className="w-full max-w-md rounded-3xl border border-border bg-card p-2">
			<SetPiece kind={pieceFor(facts.role, facts.problem)} />
			<div className="space-y-5 px-4 pb-4 pt-5 text-center sm:px-5">
				<div className="space-y-2">
					<h2 id={titleId} data-testid="set-complete-title" className="font-display text-[32px] font-bold leading-[1.05]">{words.title}</h2>
					<p data-testid="set-complete-lead" className="text-base">{lead}</p>
					{/* The numbers come later: their line is held (a phone wraps it to two) and fades in. */}
					{(rest.length > 0 || !ready) && (
						<div data-testid="set-complete-later" className={cn(!ready && "min-h-[20px] max-sm:min-h-[40px]")}>
							{rest.length > 0 && (
								<FadeIn>
									<div className="space-y-2">
										{rest.map((s) => (
											<p key={s} data-testid="set-complete-more" className="text-base text-muted-foreground">{s}</p>
										))}
									</div>
								</FadeIn>
							)}
						</div>
					)}
				</div>
				{takeaway && (
					<div data-testid="set-complete-takeaway" className="rounded-2xl bg-secondary px-4 py-3 text-left">
						<p className="break-words text-[17px] leading-[1.5] text-foreground">{takeaway.text}</p>
						<div className="mt-2 flex items-start gap-2 text-[13px] leading-[18px] text-muted-foreground">
							<Equipment kind={takeaway.gear.kind} color={takeaway.gear.color} size={24} />
							<span className="min-w-0 flex-1 break-words py-[3px]">{takeaway.source}, {takeaway.trackTitle}</span>
							<span className="shrink-0 py-[3px] tabular-nums">{takeaway.day}</span>
						</div>
					</div>
				)}
				{(week || !ready) && (
					<div data-testid="set-complete-week" className={cn(!ready && "min-h-[90px]")}>
						{week && (
							<FadeIn>
								<div className="space-y-2">
									<WeekRow days={week} fillToday />
									{streak && <p data-testid="set-complete-streak" className="text-sm text-muted-foreground">{streak}</p>}
								</div>
							</FadeIn>
						)}
					</div>
				)}
				{/* A next set the budget refused shows as the plain notice (hosted Renfy), anything else as the red line. */}
				{error && <div className="text-left"><StartError className="text-center text-sm text-destructive" message={error} /></div>}
				<div className="flex flex-col gap-2">
					<Button ref={mainRef} size="xl" className="max-md:h-12" data-testid="set-complete-main" disabled={busy} onClick={onMain}>
						{busy ? "Starting…" : buttons.main}
					</Button>
					<Button variant="ghost" size="lg" className="max-md:h-11" data-testid="set-complete-stay" onClick={onStay}>{buttons.stay}</Button>
				</div>
			</div>
		</div>
	);
}

/** The panel over the lesson. Escape and a click outside close it; focus goes back where it was. */
export function SetCompleteDialog(props: Omit<SetCompleteProps, "titleId" | "mainRef" | "onStay"> & { onClose: () => void }) {
	const { onClose, ...view } = props;
	const panel = useRef<HTMLDivElement>(null);
	const main = useRef<HTMLButtonElement>(null);
	const [mounted, setMounted] = useState(false);

	useEffect(() => setMounted(true), []);

	// The page behind does not scroll while the panel is open.
	useEffect(() => {
		const before = document.body.style.overflow;
		document.body.style.overflow = "hidden";
		return () => {
			document.body.style.overflow = before;
		};
	}, []);

	useEffect(() => {
		if (!mounted) return;
		const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
		main.current?.focus();
		return () => opener?.focus();
	}, [mounted]);

	useEffect(() => {
		const onKey = (e: KeyboardEvent) => {
			if (e.key === "Escape") {
				e.stopPropagation();
				onClose();
			} else if (e.key === "Tab" && panel.current) {
				// Tab never leaves the panel: from inside it wraps at the ends, and from anywhere else
				// (the chat input, say, when the panel opened after a wait) it lands inside.
				const items = [...panel.current.querySelectorAll<HTMLElement>("button:not([disabled])")];
				if (items.length === 0) {
					e.preventDefault();
					return;
				}
				const first = items[0]!;
				const last = items[items.length - 1]!;
				const here = document.activeElement;
				if (!here || !panel.current.contains(here as Node)) {
					e.preventDefault();
					(e.shiftKey ? last : first).focus();
				} else if (e.shiftKey && here === first) {
					e.preventDefault();
					last.focus();
				} else if (!e.shiftKey && here === last) {
					e.preventDefault();
					first.focus();
				}
			}
		};
		window.addEventListener("keydown", onKey, true);
		return () => window.removeEventListener("keydown", onKey, true);
	}, [onClose]);

	if (!mounted) return null;
	return createPortal(
		<div className="fixed inset-0 z-50 flex overflow-y-auto overscroll-contain bg-black/40 p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
			{/* m-auto centres the panel, and lets the overlay scroll when the window is shorter than the panel. */}
			<div ref={panel} role="dialog" aria-modal="true" aria-labelledby="set-complete-title" data-testid="set-complete-dialog" className="m-auto flex w-full justify-center" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
				<SetCompleteView {...view} mainRef={main} onStay={onClose} />
			</div>
		</div>,
		document.body,
	);
}
