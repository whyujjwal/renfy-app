import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/** A titled block inside a settings section. One level only: never put one inside another. */
export function Panel({ title, intro, children, className }: { title: string; intro?: string; children: ReactNode; className?: string }) {
	return (
		<section className={cn("rounded-2xl border border-border bg-card p-5", className)}>
			<h2 className="text-xl">{title}</h2>
			{intro ? <p className="mt-1 text-base text-muted-foreground">{intro}</p> : null}
			<div className="mt-4 space-y-4">{children}</div>
		</section>
	);
}

/** Small status line under a control: saved, or what went wrong. */
export function Status({ saved, error }: { saved?: boolean; error?: string | null }) {
	if (error) {
		return (
			<p role="alert" className="text-sm text-destructive">
				{error}
			</p>
		);
	}
	return (
		<p role="status" aria-live="polite" className="min-h-5 text-sm text-muted-foreground">
			{saved ? "Saved." : ""}
		</p>
	);
}
