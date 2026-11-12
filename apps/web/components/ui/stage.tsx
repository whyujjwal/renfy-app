import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * The hero at the top of every page: a title, one sentence, one main action, a piece of equipment.
 * On a wide screen the equipment stands at the right. On a phone it sits small in the top corner,
 * beside the title, so the hero is short and the page's own content starts on the first screen.
 */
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
		<section className={cn("rf-stage px-5 py-6 sm:px-9 sm:py-10", className)}>
			<div className="relative z-10 flex flex-col gap-5 sm:min-h-40 sm:flex-row sm:items-end sm:justify-between">
				<div className="min-w-0 max-w-xl">
					{/* On a phone the title keeps clear of the picture in the corner and is at least as tall as it. */}
					<h1 className={cn("text-balance text-[34px] leading-[1.05] sm:text-[46px]", equipment && "max-sm:flex max-sm:min-h-[4.25rem] max-sm:items-center max-sm:pr-[4.75rem]")}>{title}</h1>
					{children ? <p className="mt-3 text-lg text-muted-foreground">{children}</p> : null}
					{action ? <div className="mt-5 flex flex-wrap items-center gap-3">{action}</div> : null}
				</div>
				{equipment ? (
					<div aria-hidden="true" className="flex shrink-0 justify-end max-sm:pointer-events-none max-sm:absolute max-sm:right-0 max-sm:top-0 max-sm:origin-top-right max-sm:scale-[0.6] sm:-mb-2">
						{equipment}
					</div>
				) : null}
			</div>
		</section>
	);
}
