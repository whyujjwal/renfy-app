import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { GUTTER } from "./hero";

/** One open section of the page: a large title, a short line beside it, and the content. No box round it. */
export function Section({ title, note, children, className }: { title: string; note?: string; children: ReactNode; className?: string }) {
	return (
		<section className={cn("pt-[30px] @min-[640px]:pt-[60px]", GUTTER, className)}>
			<div className="mb-3.5 @min-[640px]:mb-6 @min-[900px]:flex @min-[900px]:items-end @min-[900px]:justify-between @min-[900px]:gap-10">
				<h2 className="text-[23px] font-medium leading-[1.1] tracking-[-0.035em] @min-[640px]:text-[30px]">{title}</h2>
				{note ? <p className="mt-1 max-w-[460px] text-[13.5px] text-muted-foreground @min-[640px]:text-[15px] @min-[900px]:mt-0 @min-[900px]:text-right">{note}</p> : null}
			</div>
			{children}
		</section>
	);
}

/** The small label above a part of a section ("On the desk", "Papers read"). */
export function Sub({ children, className }: { children: ReactNode; className?: string }) {
	return <h3 className={cn("mb-3.5 font-ui text-[13px] font-semibold tracking-[-0.005em] text-muted-foreground", className)}>{children}</h3>;
}
