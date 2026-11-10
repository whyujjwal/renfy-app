"use client";

/**
 * THE WEEK ROW (Renfy coach): the last seven days as seven kettlebells, a
 * coloured one for each day studied and a pale ghost for a day not studied.
 * Today is the last one and is marked. With `fillToday`, today's kettlebell
 * fills in once when the row appears (not with "reduce motion"). Decorative
 * pictures with the words for screen readers: "Tuesday, studied, today".
 */
import { useEffect, useRef } from "react";
import { Equipment } from "@/components/gym/equipment-img";
import { cn } from "@/lib/utils";
import type { WeekDay } from "@/src/core";

const NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function dayName(day: string): string {
	const [y, m, d] = day.split("-").map(Number) as [number, number, number];
	return NAMES[new Date(y, m - 1, d).getDay()]!;
}

/** What a screen reader hears for a day: "Tuesday, studied, today". */
export function dayWords(d: WeekDay): string {
	return `${dayName(d.day)}, ${d.studied ? "studied" : "not studied"}${d.isToday ? ", today" : ""}`;
}

export function WeekRow({ days, fillToday = false, size = 36, className = "" }: { days: readonly WeekDay[]; fillToday?: boolean; size?: number; className?: string }) {
	const fill = useRef<HTMLSpanElement>(null);
	useEffect(() => {
		const el = fill.current;
		if (!el || !fillToday || typeof el.animate !== "function") return;
		if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
		// Ghost first, then the coloured one pops in (the keyframe holds during the delay).
		const run = el.animate(
			[
				{ opacity: 0, transform: "scale(0.6)" },
				{ opacity: 1, transform: "scale(1.16)", offset: 0.6 },
				{ opacity: 1, transform: "scale(1)" },
			],
			{ duration: 650, delay: 450, easing: "ease-out", fill: "backwards" },
		);
		return () => run.cancel();
	}, [fillToday]);

	return (
		<ol data-testid="week-row" aria-label="This week" className={cn("flex items-start justify-center gap-1.5 sm:gap-2", className)}>
			{days.map((d) => {
				const pops = fillToday && d.isToday && d.studied;
				return (
					<li key={d.day} data-day={d.day} data-studied={d.studied ? "" : undefined} data-today={d.isToday ? "" : undefined} className="flex w-9 flex-col items-center gap-1 sm:w-10">
						<span className="relative block size-9 sm:size-10">
							{pops ? (
								<>
									<Equipment kind="kettlebell" ghost size={size} className="absolute inset-0 size-full" />
									<span ref={fill} className="absolute inset-0 block">
										<Equipment kind="kettlebell" size={size} className="size-full" />
									</span>
								</>
							) : (
								<Equipment kind="kettlebell" ghost={!d.studied} size={size} className="size-full" />
							)}
						</span>
						<span aria-hidden="true" className={cn("text-[12px] leading-none", d.isToday ? "font-semibold text-foreground" : "text-muted-foreground")}>{d.letter}</span>
						<span aria-hidden="true" className={cn("size-1 rounded-full", d.isToday ? "bg-primary" : "bg-transparent")} />
						<span className="sr-only">{dayWords(d)}</span>
					</li>
				);
			})}
		</ol>
	);
}
