import { cn } from "@/lib/cn";

/** The Renfy mark: a post and a ball that read as a lowercase r. */
export function Logo({ size = 28, className, color = "var(--rf-brand)" }: { size?: number; className?: string; color?: string }) {
	return (
		<svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true" className={cn("shrink-0", className)}>
			<rect x="22.5" y="29" width="19" height="52" rx="9.5" fill={color} />
			<circle cx="62.5" cy="34" r="15" fill={color} />
		</svg>
	);
}

export function Wordmark({ className, color }: { className?: string; color?: string }) {
	return (
		<span className={cn("inline-flex items-center gap-2", className)}>
			<Logo color={color} />
			<span className="font-display text-[22px] font-semibold tracking-[-0.02em]">Renfy</span>
		</span>
	);
}
