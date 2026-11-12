import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/** The hero at the top of every page: a title, one sentence, one main action, a piece of equipment. */
export function Stage({
	title,
	children,
	action,
	equipment,
	className,
}: {
	title: ReactNode;
	children?: ReactNode;
	action?: ReactNode;
	equipment?: ReactNode;
	className?: string;
}) {
	return (
		<section className={cn("rf-stage px-5 py-7 sm:px-9 sm:py-10", className)}>
			<div className="relative z-10 flex flex-col gap-5 sm:min-h-40 sm:flex-row sm:items-end sm:justify-between">
				<div className="min-w-0 max-w-xl">
					<h1 className="text-balance text-[34px] leading-[1.05] sm:text-[46px]">{title}</h1>
					{children ? <p className="mt-3 text-lg text-muted-foreground">{children}</p> : null}
					{action ? <div className="mt-5 flex flex-wrap items-center gap-3">{action}</div> : null}
				</div>
				{equipment ? <div className="flex shrink-0 justify-end max-sm:-mb-2 max-sm:mt-1 sm:-mb-2">{equipment}</div> : null}
			</div>
		</section>
	);
}
