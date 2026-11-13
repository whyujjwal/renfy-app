import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Glass } from "./glass";

/**
 * The band at the top of every page: ribbed glass with the page's title, one sentence and the main
 * action. About 148px tall on a wide screen; on a phone the title and sentence stack and the action
 * wraps below. Buttons in `action` should use the `glass` variant (a white pill) or sit in a Frost.
 */
export function Stage({
	title,
	children,
	action,
	className,
}: {
	title: ReactNode;
	children?: ReactNode;
	action?: ReactNode;
	className?: string;
}) {
	return (
		<Glass field="band" className={cn("rounded-[18px] px-5 py-6 sm:min-h-[148px] sm:px-9 sm:py-7", className)}>
			<div className="flex flex-col gap-4 sm:min-h-[92px] sm:flex-row sm:items-end sm:justify-between sm:gap-6">
				<div className="min-w-0 max-w-xl">
					<h1 className="text-balance font-display text-[32px] font-medium leading-[1.05] tracking-[-0.02em] text-[var(--rf-on-glass)] sm:text-[36px]">{title}</h1>
					{children ? <p className="mt-2 text-lg text-[var(--rf-on-glass)]">{children}</p> : null}
				</div>
				{action ? <div className="flex flex-wrap items-center gap-3 sm:shrink-0 sm:justify-end">{action}</div> : null}
			</div>
		</Glass>
	);
}
