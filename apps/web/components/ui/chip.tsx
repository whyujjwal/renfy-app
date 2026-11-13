import type { ButtonHTMLAttributes, HTMLAttributes } from "react";
import { cn } from "@/lib/cn";

const chipBase = "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-sm font-medium";

/** A small label. */
export function Chip({ className, tone = "neutral", ...props }: HTMLAttributes<HTMLSpanElement> & { tone?: "neutral" | "brand" | "success" | "warning" | "now" }) {
	const tones = {
		neutral: "bg-secondary text-muted-foreground",
		brand: "bg-brand-soft text-primary",
		success: "bg-secondary text-success",
		warning: "bg-secondary text-warning",
		now: "bg-now-soft text-now-deep font-semibold",
	};
	return <span className={cn(chipBase, tones[tone], className)} {...props} />;
}

/** A chip you can choose, for filters and short option lists. */
export function ChipButton({ selected, className, type = "button", ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { selected?: boolean }) {
	return (
		<button
			type={type}
			aria-pressed={selected}
			className={cn(
				chipBase,
				"min-h-10 border px-3.5 transition-colors md:min-h-8",
				selected ? "border-primary bg-brand-soft text-primary" : "border-input bg-card text-foreground hover:bg-accent",
				className,
			)}
			{...props}
		/>
	);
}
