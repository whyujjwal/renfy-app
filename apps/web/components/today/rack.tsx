"use client";

import { Check } from "lucide-react";
import type { SetKey, TodaySet } from "@renfy/core/today-sets";
import { cn } from "@/lib/cn";
import { Equipment } from "@/components/ui";

/**
 * Today's three sets as pieces of equipment on pedestals. Each set is a real button
 * (name, one line, pressed when picked), so the rack works from the keyboard.
 * A piece lifts when hovered or picked.
 */
export function WorkoutRack({ sets, selected, onSelect, className }: { sets: readonly TodaySet[]; selected: SetKey | null; onSelect: (key: SetKey) => void; className?: string }) {
	return (
		<div data-testid="workout-rack" className={cn("relative w-full select-none", className)}>
			<ol className="grid gap-1 sm:gap-3" style={{ gridTemplateColumns: `repeat(${Math.max(1, sets.length)}, minmax(0, 1fr))` }}>
				{sets.map((set) => {
					const on = set.key === selected;
					return (
						<li key={set.key} className="min-w-0">
							<button
								type="button"
								data-testid={`rack-${set.key}`}
								data-state={set.state}
								aria-pressed={on}
								onClick={() => onSelect(set.key)}
								className="group flex min-h-11 w-full flex-col items-center rounded-2xl px-1 pb-2 pt-1 text-center outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
							>
								<span className="relative flex h-28 w-full items-end justify-center sm:h-40">
									<Equipment
										kind={set.equipment}
										size={on ? 132 : 108}
										className={cn(
											"relative z-10 mb-3 transition-transform duration-300 ease-out motion-reduce:transition-none",
											on ? "-translate-y-2" : "group-hover:-translate-y-1.5",
											set.state === "rest" && "opacity-40 grayscale",
										)}
									/>
									<span aria-hidden="true" className={cn("absolute bottom-0 left-1/2 h-4 w-[78%] max-w-40 -translate-x-1/2 rounded-[50%] border transition-colors", on ? "border-primary/40 bg-brand-soft" : "border-stage-line bg-secondary")} />
								</span>
								<span className={cn("mt-1 block font-display text-lg font-bold leading-tight transition-colors", on ? "text-primary" : set.state === "rest" ? "text-muted-foreground" : "text-foreground group-hover:text-primary")}>{set.title}</span>
								{/* The tick sits in the line of text, so on a narrow phone it stays beside "done today" and never hangs alone. */}
								<span className={cn("mt-0.5 block text-pretty text-sm leading-snug", set.state === "done" ? "whitespace-nowrap font-medium text-success" : "text-muted-foreground")}>
									{set.state === "done" ? <Check className="mr-1 inline-block size-3.5 align-[-2px]" strokeWidth={3} aria-hidden="true" /> : null}
									{set.line}
								</span>
							</button>
						</li>
					);
				})}
			</ol>
		</div>
	);
}
