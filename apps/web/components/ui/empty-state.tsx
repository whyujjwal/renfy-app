import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/** What to do next, instead of blank space. */
export function EmptyState({ title, children, action, equipment, className }: { title: string; children?: ReactNode; action?: ReactNode; equipment?: ReactNode; className?: string }) {
	return (
		<div className={cn("flex flex-col items-center gap-3 rounded-2xl border border-dashed border-input px-6 py-10 text-center", className)}>
			{equipment}
			<h2 className="text-xl">{title}</h2>
			{children ? <p className="max-w-md text-base text-muted-foreground">{children}</p> : null}
			{action ? <div className="mt-1 flex flex-wrap items-center justify-center gap-3">{action}</div> : null}
		</div>
	);
}
