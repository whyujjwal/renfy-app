import type { WeekDay } from "@renfy/core/study";
import { cn } from "@/lib/cn";
import { Equipment } from "@/components/ui";

const NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function dayName(day: string): string {
	const [y, m, d] = day.split("-").map(Number) as [number, number, number];
	return NAMES[new Date(y, m - 1, d).getDay()]!;
}

/** What a screen reader hears for a day: "Tuesday, studied, today". */
export function dayWords(d: WeekDay): string {
	return `${dayName(d.day)}, ${d.studied ? "studied" : "not studied"}${d.isToday ? ", today" : ""}`;
}

/** The last seven days as seven kettlebells: coloured for a day studied, a pale ghost for the rest. Today is last and marked. */
export function WeekRow({ days, className }: { days: readonly WeekDay[]; className?: string }) {
	return (
		<ol data-testid="week-row" aria-label="This week" className={cn("flex items-start justify-center gap-1.5 sm:gap-2", className)}>
			{days.map((d) => (
				<li key={d.day} data-day={d.day} data-studied={d.studied ? "" : undefined} data-today={d.isToday ? "" : undefined} className="flex w-9 flex-col items-center gap-1 sm:w-10">
					<Equipment kind={d.studied ? "kettlebell-cobalt" : "kettlebell-ghost"} size={36} className="size-9 sm:size-10" />
					<span aria-hidden="true" className={cn("text-sm leading-none", d.isToday ? "font-bold text-foreground" : "text-muted-foreground")}>
						{d.letter}
					</span>
					<span aria-hidden="true" className={cn("size-1 rounded-full", d.isToday ? "bg-primary" : "bg-transparent")} />
					<span className="sr-only">{dayWords(d)}</span>
				</li>
			))}
		</ol>
	);
}
