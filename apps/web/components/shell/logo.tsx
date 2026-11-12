import { cn } from "@/lib/cn";

/** The Renfy mark: a post and a ball that read as a lowercase r. */
export function Logo({ size = 28, className, color = "#2f5bff" }: { size?: number; className?: string; color?: string }) {
	return (
		<svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true" className={cn("shrink-0", className)}>
			<rect x="22.5" y="29" width="19" height="52" rx="9.5" fill={color} />
			<circle cx="62.5" cy="34" r="15" fill={color} />
		</svg>
	);
}

export function Wordmark({ className }: { className?: string }) {
	return (
		<span className={cn("inline-flex items-center gap-2", className)}>
			<Logo />
			<span className="font-display text-[22px] font-extrabold tracking-[-0.04em]">Renfy</span>
		</span>
	);
}
