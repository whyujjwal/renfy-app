import { cn } from "@/lib/cn";
import { Glass } from "./glass";
import { Stage } from "./stage";

const bar = "rounded-full bg-secondary";

/**
 * What a page shows while its data loads: its own header at once, and quiet blocks where the
 * content will be. The header is the same one the loaded page has, so nothing jumps when the data
 * arrives. A page whose title depends on its data (a track, a profile) leaves `title` out and gets
 * a bar in its place.
 */
export function PageLoading({ title, label, blocks = 3, className }: { title?: string; label: string; blocks?: number; className?: string }) {
	return (
		<div role="status" aria-label={label} className={cn("space-y-8", className)}>
			{title ? (
				<Stage title={title}>
					<span aria-hidden="true" className="mt-1 block h-4 w-72 max-w-full rounded-full bg-[color-mix(in_srgb,var(--rf-on-glass)_30%,transparent)] motion-safe:animate-pulse" />
				</Stage>
			) : (
				<Glass field="band" className="rounded-[18px] px-5 py-6 sm:min-h-[148px] sm:px-9 sm:py-7">
					<div aria-hidden="true" className="space-y-4 sm:min-h-[92px]">
						<span className="block h-9 w-3/5 max-w-96 rounded-full bg-[color-mix(in_srgb,var(--rf-on-glass)_30%,transparent)] motion-safe:animate-pulse sm:h-11" />
						<span className="block h-4 w-2/5 max-w-64 rounded-full bg-[color-mix(in_srgb,var(--rf-on-glass)_30%,transparent)] motion-safe:animate-pulse" />
					</div>
				</Glass>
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
