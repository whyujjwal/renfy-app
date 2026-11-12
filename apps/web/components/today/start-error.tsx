import { ApiError } from "@renfy/client";
import type { BudgetNotice as Notice } from "@renfy/core/budget";
import { BudgetNotice } from "@/components/ui";

export const START_FAILURE = "That did not start. Try again in a moment.";

/** What to tell the learner when starting something failed: the calm notice when the budget is used, else one plain line. */
export function describeStartError(err: unknown): { message: string; notice: Notice | null } {
	if (err instanceof ApiError) {
		return { message: err.notice ? err.notice.title : err.message || START_FAILURE, notice: err.notice ?? null };
	}
	return { message: START_FAILURE, notice: null };
}

export function StartError({ message, notice, className }: { message: string; notice?: Notice | null; className?: string }) {
	if (notice) return <BudgetNotice notice={notice} className={className} />;
	return (
		<p role="alert" className={className ?? "text-base text-destructive"}>
			{message}
		</p>
	);
}
