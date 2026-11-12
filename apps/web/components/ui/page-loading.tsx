import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Stage } from "./stage";

const bar = "rounded-full bg-secondary";

/**
 * What a page shows while its data loads: its own header at once, and quiet blocks where the
 * content will be. The header is the same one the loaded page has, so nothing jumps when the data
 * arrives. A page whose title depends on its data (a track, a profile) leaves `title` out and gets
 * a bar in its place.
 */
export function PageLoading({ title, label, equipment, blocks = 3, className }: { title?: string; label: string; equipment?: ReactNode; blocks?: number; className?: string }) {
	return (
		<div role="status" aria-label={label} className={cn("space-y-8", className)}>
			{title ? (
				<Stage title={title} equipment={equipment}>
					<span aria-hidden="true" className={cn(bar, "mt-1 block h-4 w-2/3 max-w-72 motion-safe:animate-pulse")} />
				</Stage>
			) : (
				<section aria-hidden="true" className="rf-stage px-5 py-6 sm:px-9 sm:py-10">
					<div className="relative z-10 space-y-4 sm:min-h-40">
						<span className={cn(bar, "block h-9 w-3/5 max-w-96 motion-safe:animate-pulse sm:h-11")} />
						<span className={cn(bar, "block h-4 w-2/5 max-w-64 motion-safe:animate-pulse")} />
					</div>
				</section>
			)}
			<div aria-hidden="true" className="space-y-3">
				{Array.from({ length: blocks }, (_, i) => (
					<div key={i} data-placeholder className="rounded-2xl border border-border bg-card p-5 motion-safe:animate-pulse">
						<span className={cn(bar, "block h-4", i % 2 === 0 ? "w-1/3" : "w-1/2")} />
						<span className={cn(bar, "mt-3 block h-3 w-4/5 opacity-70")} />
					</div>
				))}
			</div>
		</div>
	);
}
