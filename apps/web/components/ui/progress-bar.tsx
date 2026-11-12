import { cn } from "@/lib/cn";

export function ProgressBar({
	value,
	size = "sm",
	color = "var(--rf-primary)",
	label,
	className,
}: {
	/** 0 to 100 */
	value: number;
	size?: "sm" | "md";
	/** Any CSS colour, usually a track colour variable. */
	color?: string;
	label?: string;
	className?: string;
}) {
	const pct = Math.max(0, Math.min(100, Math.round(Number.isFinite(value) ? value : 0)));
	return (
		<div
			role="progressbar"
			aria-valuemin={0}
			aria-valuemax={100}
			aria-valuenow={pct}
			aria-label={label}
			className={cn("w-full overflow-hidden rounded-full bg-secondary", size === "sm" ? "h-1.5" : "h-2", className)}
		>
			<div className="h-full rounded-full transition-[width] duration-300" style={{ width: `${pct}%`, background: color }} />
		</div>
	);
}
