import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

const rowClass = "flex min-h-12 w-full items-center gap-3 rounded-[10px] px-2 py-1.5 text-left transition-colors";

/** A line in a list: a picture or icon tile, a title and sentence, something on the right. */
export function Row({
	icon,
	title,
	sub,
	right,
	href,
	onClick,
	className,
}: {
	icon?: ReactNode;
	title: ReactNode;
	sub?: ReactNode;
	right?: ReactNode;
	href?: string;
	onClick?: () => void;
	className?: string;
}) {
	const inner = (
		<>
			{icon ? <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-[9px] bg-brand-soft">{icon}</span> : null}
			<span className="min-w-0 flex-1">
				<span className="block truncate text-base font-medium text-foreground">{title}</span>
				{sub ? <span className="block truncate text-sm text-muted-foreground">{sub}</span> : null}
			</span>
			{right ? <span className="shrink-0 text-sm text-muted-foreground">{right}</span> : null}
		</>
	);
	if (href) {
		return (
			<Link href={href} className={cn(rowClass, "hover:bg-accent", className)}>
				{inner}
			</Link>
		);
	}
	if (onClick) {
		return (
			<button type="button" onClick={onClick} className={cn(rowClass, "hover:bg-accent", className)}>
				{inner}
			</button>
		);
	}
	return <div className={cn(rowClass, className)}>{inner}</div>;
}
