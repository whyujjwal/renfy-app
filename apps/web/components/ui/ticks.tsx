import { cn } from "@/lib/cn";
import { tickStates } from "@/lib/ticks";

/** A row of thin upright bars, filled from the left, counting `done` against `total`. */
export function Ticks({
	total,
	done,
	label,
	decorative = false,
	tone = "page",
	className,
}: {
	total: number;
	done: number;
	label: string;
	/** Hide the row from screen readers when the same words sit beside it. */
	decorative?: boolean;
	/** "page" for brand on the page; "glass" for the text colour of a glass surface. */
	tone?: "page" | "glass";
	className?: string;
}) {
	const filled = tone === "glass" ? "bg-[var(--rf-on-glass)]" : "bg-brand";
	const empty = tone === "glass" ? "bg-[color-mix(in_srgb,var(--rf-on-glass)_30%,transparent)]" : "bg-border";
	return (
		<span {...(decorative ? { "aria-hidden": true } : { role: "img", "aria-label": label })} className={cn("inline-flex items-center gap-[3px]", className)}>
			{tickStates(total, done).map((on, i) => (
				<i key={i} className={cn("block h-[14px] w-[3px] shrink-0 rounded-[1px]", on ? filled : empty)} />
			))}
		</span>
	);
}
