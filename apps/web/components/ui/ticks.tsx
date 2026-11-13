import { cn } from "@/lib/cn";
import { tickStates } from "@/lib/ticks";

/** A row of thin upright bars, filled from the left, counting `done` against `total`. */
export function Ticks({
	total,
	done,
	label,
	tone = "page",
	className,
}: {
	total: number;
	done: number;
	label: string;
	/** "page" for brand on the page; "glass" for white on a glass surface. */
	tone?: "page" | "glass";
	className?: string;
}) {
	const filled = tone === "glass" ? "bg-white" : "bg-brand";
	const empty = tone === "glass" ? "bg-white/30" : "bg-border";
	return (
		<span role="img" aria-label={label} className={cn("inline-flex items-center gap-[3px]", className)}>
			{tickStates(total, done).map((on, i) => (
				<i key={i} className={cn("block h-[14px] w-[3px] rounded-[1px]", on ? filled : empty)} />
			))}
		</span>
	);
}
