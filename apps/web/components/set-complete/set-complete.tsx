"use client";

import { useEffect, useRef, useState, type ReactNode, type Ref } from "react";
import { createPortal } from "react-dom";
import { Check } from "lucide-react";
import type { WeekDay } from "@renfy/core/study";
import { cn } from "@/lib/cn";
import { Button, Equipment, Frost, Glass, buttonClass } from "@/components/ui";
import type { EquipmentKind } from "@/components/ui";
import { StartError } from "@/components/today/start-error";
import type { BudgetNotice } from "@renfy/core/budget";
import { WeekRow } from "./week-row";
import { setCompleteButtons, setCompleteWords, type NextSetKind, type SetFacts } from "./words";

/** The piece that stands for a set: cards for a warm up, the book for a lesson, the cube for a problem, the dumbbell for practice. */
export function pieceFor(role: SetFacts["role"], problem: boolean): EquipmentKind {
	if (role === "review") return "cards";
	if (role === "practice") return "dumbbell";
	return problem ? "cube" : "book";
}

/** The set's piece, flat, with a tick. */
function SetPiece({ kind }: { kind: EquipmentKind }) {
	return (
		<div data-testid="set-piece" className="relative flex w-full items-center justify-center pt-2">
			<span className="relative">
				<Equipment kind={kind} size={96} />
				<span data-testid="set-tick" className="absolute -right-3 top-1 flex size-8 items-center justify-center rounded-full bg-success text-white">
					<Check className="size-5" strokeWidth={3} aria-hidden="true" />
				</span>
			</span>
		</div>
	);
}

/** Fades its children in when they first appear (not with "reduce motion"). */
function FadeIn({ children }: { children: ReactNode }) {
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
	gear: EquipmentKind;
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
	mainRef?: Ref<HTMLButtonElement>;
	/** The numbers and the week have arrived (or have failed to). While false their space is held, so nothing jumps. */
	ready?: boolean;
	/** The main button is starting the next set. */
	busy?: boolean;
	error?: string | null;
	errorNotice?: BudgetNotice | null;
}

/** The panel itself: pure props in, markup out. */
export function SetCompleteView({ facts, takeaway, week, streak, next, titleId = "set-complete-title", onMain = () => {}, onStay = () => {}, mainRef, ready = true, busy = false, error = null, errorNotice = null }: SetCompleteProps) {
	const words = setCompleteWords(facts);
	const buttons = setCompleteButtons({ next, workoutDone: facts.workoutDone });
	const [lead, ...rest] = words.sentences;
	return (
		<Glass field="hero" className="w-full">
			<div className="flex min-h-dvh items-center justify-center px-4 py-10 sm:py-16">
				<Frost className="w-full max-w-md p-2">
					<div data-testid="set-complete" data-title={words.title}>
						<SetPiece kind={pieceFor(facts.role, facts.problem)} />
						<div className="space-y-5 px-4 pb-4 pt-5 text-center sm:px-5">
							<div className="space-y-2">
								<h2 id={titleId} data-testid="set-complete-title" className="font-display text-[30px] font-medium leading-[1.05] tracking-[-0.02em]">
									{words.title}
								</h2>
								<p data-testid="set-complete-lead" className="text-lg">
									{lead}
								</p>
								{rest.length > 0 || !ready ? (
									<div data-testid="set-complete-later" className={cn(!ready && "min-h-5 max-sm:min-h-10")}>
										{rest.length > 0 ? (
											<FadeIn>
												<div className="space-y-2">
													{rest.map((s) => (
														<p key={s} data-testid="set-complete-more" className="text-lg">
															{s}
														</p>
													))}
												</div>
											</FadeIn>
										) : null}
									</div>
								) : null}
							</div>
							{takeaway ? (
								<div data-testid="set-complete-takeaway" className="rounded-[14px] bg-[color-mix(in_srgb,var(--rf-on-glass)_15%,transparent)] px-4 py-3 text-left">
									<p className="break-words text-lg leading-[1.5]">{takeaway.text}</p>
									<div className="mt-2 flex items-start gap-2 text-sm leading-[18px]">
										<Equipment kind={takeaway.gear} size={24} />
										<span className="min-w-0 flex-1 break-words py-[3px]">
											{takeaway.source}, {takeaway.trackTitle}
										</span>
										<span className="shrink-0 py-[3px] tabular-nums">{takeaway.day}</span>
									</div>
								</div>
							) : null}
							{week || !ready ? (
								<div data-testid="set-complete-week" className={cn(!ready && "min-h-[90px]")}>
									{week ? (
										<FadeIn>
											<div className="space-y-2">
												<WeekRow days={week} />
												{streak ? (
													<p data-testid="set-complete-streak" className="text-base">
														{streak}
													</p>
												) : null}
											</div>
										</FadeIn>
									) : null}
								</div>
							) : null}
							{/* A next set the budget refused shows as the calm notice, anything else as one plain line. */}
							{error || errorNotice ? (
								<div className="text-left">
									<StartError className="text-center text-base text-[var(--rf-on-glass)]" message={error ?? ""} notice={errorNotice} />
								</div>
							) : null}
							<div className="flex flex-col gap-2">
								<button ref={mainRef} type="button" className={buttonClass("glass", "xl")} data-testid="set-complete-main" disabled={busy} onClick={onMain}>
									{busy ? "Starting" : buttons.main}
								</button>
								<Button variant="ghost" size="lg" className="text-[var(--rf-on-glass)] hover:bg-[color-mix(in_srgb,var(--rf-on-glass)_15%,transparent)] hover:text-[var(--rf-on-glass)] focus-visible:outline-[var(--rf-on-glass)]" data-testid="set-complete-stay" onClick={onStay}>
									{buttons.stay}
								</Button>
							</div>
						</div>
					</div>
				</Frost>
			</div>
		</Glass>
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
				// Tab never leaves the panel: from inside it wraps at the ends, and from anywhere else it lands inside.
				const items = [...panel.current.querySelectorAll<HTMLElement>("button:not([disabled]), a[href]")];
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
		<div className="fixed inset-0 z-50 flex overflow-y-auto overscroll-contain bg-primary">
			{/* The glass fills the window and scrolls with it when the panel is taller; a press outside the frosted panel closes it. */}
			<div ref={panel} role="dialog" aria-modal="true" aria-labelledby="set-complete-title" data-testid="set-complete-dialog" className="flex w-full" onMouseDown={(e) => !(e.target as HTMLElement).closest(".rf-frost") && onClose()}>
				<SetCompleteView {...view} mainRef={main} onStay={onClose} />
			</div>
		</div>,
		document.body,
	);
}
