"use client";

import type { ReactNode } from "react";
import { Check } from "lucide-react";
import type { SetKey, TodaySet } from "@renfy/core/today-sets";
import { cn } from "@/lib/cn";
import { Chip, Equipment } from "@/components/ui";

/** One row of the plan: the set, its planned minutes, what it holds and what it shows when open. */
export interface PlanRow {
	set: TodaySet;
	minutes: number;
	/** What the set holds, said while its row is closed. */
	line: ReactNode;
	/** The set itself (its items and actions), shown inside the row while it is open. */
	content: ReactNode;
}

/**
 * Today's sets as one hairline panel, a row per set. Each row's header is a real button
 * (expanded while its set is open), so the plan works from the keyboard. One set is open at a
 * time and shows its content inside its row; the set the learner is on carries the "Now" tag.
 * Sets that are not the learner's turn show their equipment grey.
 */
export function WorkoutRack({ rows, selected, onSelect, className }: { rows: readonly PlanRow[]; selected: SetKey | null; onSelect: (key: SetKey) => void; className?: string }) {
	return (
		<div data-testid="workout-rack" className={cn("overflow-hidden rounded-[14px] border border-border", className)}>
			<ol>
				{rows.map(({ set, minutes, line, content }, i) => {
					const open = set.key === selected;
					const panel = `today-set-${set.key}`;
					return (
						<li key={set.key} className={cn(i > 0 && "border-t border-border")}>
							<button
								type="button"
								data-testid={`rack-${set.key}`}
								data-state={set.state}
								aria-expanded={open}
								aria-controls={panel}
								onClick={() => onSelect(set.key)}
								className={cn(
									"grid w-full grid-cols-[48px_minmax(0,1fr)_auto] items-center gap-x-3 px-4 pt-4 text-left outline-offset-[-2px] transition-colors sm:gap-x-4 sm:px-[22px] sm:pt-5",
									open ? "pb-3" : "pb-4 hover:bg-accent sm:pb-5",
								)}
							>
								<Equipment kind={set.equipment} size={48} dim={set.state === "next" || set.state === "rest"} />
								<span className="min-w-0">
									<span className="block font-mono text-[12px] leading-4 text-muted-foreground">Set {i + 1}</span>
									<span className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[18px] font-medium leading-tight tracking-[-0.02em] text-foreground">
										{set.title}
										{set.state === "now" ? <Chip tone="now" className="px-[9px] py-0.5 text-[11.5px] leading-4">Now</Chip> : null}
									</span>
									{open ? null : (
										<span className={cn("mt-1 block text-pretty text-base leading-snug", set.state === "done" ? "font-medium text-success" : "text-muted-foreground")}>
											{set.state === "done" ? <Check className="mr-1 inline-block size-3.5 align-[-2px]" strokeWidth={3} aria-hidden="true" /> : null}
											{line}
										</span>
									)}
								</span>
								<span className="self-start pt-0.5 text-right font-mono text-[12px] text-foreground">{minutes > 0 ? `${minutes} min` : null}</span>
							</button>
							<div id={panel} data-testid={`workout-${set.key}`} hidden={!open} className="px-4 pb-5 sm:pb-6 sm:pl-[86px] sm:pr-[22px]">
								{content}
							</div>
						</li>
					);
				})}
			</ol>
		</div>
	);
}
