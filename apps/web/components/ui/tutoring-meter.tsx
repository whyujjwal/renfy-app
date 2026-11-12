import type { PublicBudget } from "@renfy/core/budget";
import { ProgressBar } from "./progress-bar";
import { cn } from "@/lib/cn";

/** How much tutoring is left, in words and a bar. Never dollars, tokens or models. */
export function TutoringMeter({ budget, className }: { budget: PublicBudget; className?: string }) {
	const onTrial = budget.plan === "trial" && !!budget.trialEnds;
	const title = budget.plan === "free" ? "This month's free tutoring" : onTrial ? "Tutoring in your trial" : "Tutoring this month";
	if (budget.percentUsed === null) {
		return (
			<div className={cn("space-y-1.5", className)}>
				<p className="text-base font-medium">{title}</p>
				<p className="text-sm text-muted-foreground">You are using your own AI, so there is no limit from Renfy.</p>
			</div>
		);
	}
	const used = Math.max(0, Math.min(100, Math.round(budget.percentUsed)));
	const when = onTrial ? `Your trial ends ${budget.trialEnds}.` : budget.comesBack ? `Comes back ${budget.comesBack}.` : "";
	return (
		<div className={cn("space-y-1.5", className)}>
			<p className="text-base font-medium">{title}</p>
			<ProgressBar value={used} label={title} color={used >= 100 ? "var(--rf-warning)" : "var(--rf-primary)"} />
			<p className="text-sm text-muted-foreground">{`${used}% used.${when ? ` ${when}` : ""}`}</p>
		</div>
	);
}
