import type { HTMLAttributes } from "react";
import { cn } from "@/lib/cn";

/** A single actionable thing. Do not put a card inside a card. */
export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
	return <div className={cn("rounded-2xl border border-border bg-card p-5", className)} {...props} />;
}
