import { parseBudgetRefusal, type BudgetNotice, type PublicBudget } from "@/src/core";

/** Shown when tutoring is paused. Calm and plain: what happened, what still works, who to ask. */
export function BudgetNoticeCard({ notice }: { notice: BudgetNotice }) {
	return (
		<div role="status" data-testid="budget-notice" className="rounded-2xl border border-border bg-card p-4">
			<p className="font-display text-[17px] font-bold leading-tight">{notice.title}</p>
			{notice.body && <p className="mt-1.5 text-sm text-muted-foreground">{notice.body}</p>}
			{notice.ask && <p className="mt-1.5 text-sm text-muted-foreground">{notice.ask}</p>}
		</div>
	);
}

/** "Tutoring this month", a thin bar and a percentage. Never dollars. Nothing for plans with no limit. */
export function TutoringMeter({ budget }: { budget: PublicBudget | null }) {
	if (!budget || budget.percentUsed === null) return null;
	return (
		<div data-testid="tutoring-meter" className="mt-6">
			<p className="text-sm font-medium">Tutoring this month</p>
			<span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-secondary" aria-hidden="true">
				<span className="block h-full rounded-full bg-primary" style={{ width: `${budget.percentUsed}%` }} />
			</span>
			<p className="mt-2 text-[13.5px] text-muted-foreground">
				<span className="tabular-nums">{budget.percentUsed}% used.</span>
				{budget.comesBack ? ` Comes back ${budget.comesBack}.` : budget.trialEnds ? ` Your free trial ends on ${budget.trialEnds}.` : ""}
			</p>
			{budget.notice && budget.state !== "ok" && <div className="mt-3"><BudgetNoticeCard notice={budget.notice} /></div>}
		</div>
	);
}

/** A failed start: the plain notice when the budget refused it, otherwise the usual red line. */
export function StartError({ message, className = "text-sm text-destructive" }: { message: string; className?: string }) {
	const notice = parseBudgetRefusal(message);
	return notice ? <div className="pointer-events-auto mb-2"><BudgetNoticeCard notice={notice} /></div> : <p role="alert" className={className}>{message}</p>;
}
