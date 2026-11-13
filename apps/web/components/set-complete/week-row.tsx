import type { WeekDay } from "@renfy/core/study";
import { cn } from "@/lib/cn";

const NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function dayName(day: string): string {
	const [y, m, d] = day.split("-").map(Number) as [number, number, number];
	return NAMES[new Date(y, m - 1, d).getDay()]!;
}

/** What a screen reader hears for a day: "Tuesday, studied, today". */
export function dayWords(d: WeekDay): string {
	return `${dayName(d.day)}, ${d.studied ? "studied" : "not studied"}${d.isToday ? ", today" : ""}`;
}

/** The last seven days as seven round markers on glass: filled with the brand colour for a day studied, an outline for the rest. Today is last and ringed. */
export function WeekRow({ days, className }: { days: readonly WeekDay[]; className?: string }) {
	return (
		<ol data-testid="week-row" aria-label="This week" className={cn("flex items-start justify-center gap-1.5 sm:gap-2", className)}>
			{days.map((d) => (
				<li key={d.day} data-day={d.day} data-studied={d.studied ? "" : undefined} data-today={d.isToday ? "" : undefined} className="flex w-9 flex-col items-center gap-1.5 sm:w-10">
					<span aria-hidden="true" className={cn("block size-6 rounded-full sm:size-7", d.studied ? "bg-brand" : "border border-[color-mix(in_srgb,var(--rf-on-glass)_50%,transparent)]", d.isToday && "ring-2 ring-[var(--rf-on-glass)] ring-offset-2 ring-offset-transparent")} />
					<span aria-hidden="true" className={cn("text-sm leading-none", d.isToday && "font-bold")}>
						{d.letter}
					</span>
					<span className="sr-only">{dayWords(d)}</span>
				</li>
			))}
		</ol>
	);
}
