import { Check } from "lucide-react";
import { cn } from "@/lib/cn";
import type { TranscriptItem } from "./types";

type PlanItem = Extract<TranscriptItem, { type: "plan" }>;

/** The tutor's plan for the lesson: the steps in order, with the one you are on picked out. */
export function PlanList({ plan }: { plan: PlanItem }) {
	const at = plan.current ? plan.nodes.findIndex((n) => n.id === plan.current) : -1;
	return (
		<section aria-label="Plan for this lesson" className="rounded-2xl border border-border bg-card p-5">
			<h2 className="text-lg">The plan</h2>
			<ol className="mt-3 space-y-1">
				{plan.nodes.map((n, i) => {
					const done = at !== -1 && i < at;
					const now = i === at;
					return (
						<li
							key={n.id}
							aria-current={now ? "step" : undefined}
							className={cn("flex min-h-10 items-center gap-3 rounded-xl px-3 py-2 text-lg", now ? "bg-brand-soft font-medium text-primary" : done ? "text-muted-foreground" : "")}
						>
							<span
								aria-hidden="true"
								className={cn(
									"flex size-6 shrink-0 items-center justify-center rounded-full border text-sm",
									now ? "border-primary bg-primary text-primary-foreground" : done ? "border-success text-success" : "border-input text-muted-foreground",
								)}
							>
								{done ? <Check className="size-3.5" /> : i + 1}
							</span>
							<span className="min-w-0">{n.title}</span>
							{now ? <span className="sr-only">(you are here)</span> : null}
						</li>
					);
				})}
			</ol>
		</section>
	);
}
