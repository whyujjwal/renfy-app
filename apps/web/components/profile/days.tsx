import type { PublicProfile } from "@renfy/core/profile";
import { cn } from "@/lib/cn";
import { count, daysGrid, WEEKS_NARROW, WEEKS_WIDE } from "./model";

/** A tile is at most 17px with a 4px gap; the weekday names take 34px and an 8px gap. */
const TILE = 21;
const NAMES = 42;
import { Section } from "./section";

const LEVEL = ["bg-[var(--pf-day-0)]", "pf-day-1", "pf-day-2", "pf-day-3", "pf-day-4"] as const;

/** "about 4 hours a week", or nothing when there is no recent figure. */
function pace(hoursPerWeek: number | null): string {
	if (hoursPerWeek === null || !Number.isFinite(hoursPerWeek)) return "";
	if (hoursPerWeek < 1) return "under an hour a week";
	const n = Math.round(hoursPerWeek);
	return `about ${n} ${n === 1 ? "hour" : "hours"} a week`;
}

/**
 * Days studied: days as small tiles, one column a week, Monday at the top. The grid grows with the
 * learner, from sixteen weeks to a year; phones show at most the last 26. The last column ends on the
 * learner's own day, which is outlined in pink. It is a plain record: no count of days in a row, no goal.
 */
export function DaysSection({ data }: { data: PublicProfile }) {
	if (!data.days || data.days.length === 0) return null;
	const grid = daysGrid(data.days, data.builtOn);
	const pacing = pace(data.hoursPerWeek);
	const year = grid.weeks.length >= WEEKS_WIDE;
	const firstHiddenOnPhone = Math.max(0, grid.weeks.length - WEEKS_NARROW);
	// A short grid keeps its tiles small; the words under it still get room to sit on one line.
	const width = NAMES + grid.weeks.length * TILE - 4;
	const monthRow = (which: "wide" | "narrow") =>
		grid.months[which].map((m) => (
			<span key={`${which}-${m.text}-${m.at}`} className="absolute top-0 font-mono text-[11.5px] text-muted-foreground" style={{ left: `${m.at.toFixed(2)}%` }}>
				{m.text}
			</span>
		));
	return (
		<Section title="Days studied" note={year ? "Every day with a session on it, for the last year. A plain record, not a score." : "Every day with a session on it. A plain record, not a score."}>
			<div role="img" aria-label={`Studied on ${count(grid.studied, "day")} ${grid.span}`} className="grid grid-cols-1 @min-[640px]:grid-cols-[34px_1fr] @min-[640px]:gap-x-2" style={{ maxWidth: width }}>
				<div className="relative mb-1 h-4 @max-[639px]:hidden @min-[640px]:col-start-2 @min-[640px]:row-start-1">{monthRow("wide")}</div>
				<div className="relative mb-1 h-4 @min-[640px]:hidden">{monthRow("narrow")}</div>
				<div aria-hidden="true" className="hidden grid-rows-7 gap-1 font-mono text-[11px] leading-none text-muted-foreground/80 @min-[640px]:col-start-1 @min-[640px]:row-start-2 @min-[640px]:grid">
					{["", "Mon", "", "Wed", "", "Fri", ""].map((d, i) => (
						<span key={i} className="flex items-center">
							{d}
						</span>
					))}
				</div>
				<div aria-hidden="true" className="grid auto-cols-fr grid-flow-col gap-[3px] @min-[640px]:col-start-2 @min-[640px]:row-start-2 @min-[640px]:gap-1">
					{grid.weeks.map((w, wi) => (
						<div key={wi} className={cn("grid grid-rows-7 gap-[3px] @min-[640px]:gap-1", wi < firstHiddenOnPhone && "@max-[639px]:hidden")}>
							{w.cells.map((c, ci) => (
								<i
									key={ci}
									title={c.day && c.level > 0 ? `Studied on ${c.day}` : undefined}
									className={cn(
										"block aspect-square w-full rounded-[3px] @min-[640px]:rounded-[4px]",
										c.day === null ? "bg-transparent" : LEVEL[c.level],
										c.today && "shadow-[inset_0_0_0_1.5px_var(--rf-now)]",
									)}
								/>
							))}
						</div>
					))}
				</div>
			</div>
			<div className="mt-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-[13.5px] text-muted-foreground" style={{ maxWidth: Math.max(width, 620) }}>
				<p>
					<b className="font-semibold text-foreground">{`Studied on ${count(grid.studied, "day")}`}</b>
					{` ${grid.span}`}
					{pacing ? (
						<>
							{", "}
							<b className="font-semibold text-foreground">{pacing}</b>
							{" lately"}
						</>
					) : null}
					{"."}
				</p>
				<p aria-hidden="true" className="inline-flex items-center gap-1 text-[12.5px]">
					Less
					{LEVEL.map((l) => (
						<i key={l} className={cn("block size-[13px] rounded-[3px]", l)} />
					))}
					More
				</p>
			</div>
		</Section>
	);
}
