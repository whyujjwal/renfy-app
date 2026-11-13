import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { TrackCover } from "@/components/ui";

/** The shelf card: the track's cover over a hairline body. Cards in a row stretch to one height. */
export function TrackCardShell({ id, children, className }: { id: string; children: ReactNode; className?: string }) {
	return (
		<div className={cn("flex h-full flex-col overflow-hidden rounded-[14px] border border-border bg-card", className)}>
			<div className="h-[150px] shrink-0 sm:h-[190px]">
				<TrackCover id={id} variant="shelf" />
			</div>
			<div className="flex flex-1 flex-col px-4 pb-4 pt-3.5">{children}</div>
		</div>
	);
}

/** Small data under a card: mono, 12px, hairline above. */
export const cardMeta = "mt-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-t border-border pt-2.5 font-mono text-xs tabular-nums text-muted-foreground";
export const cardTitle = "font-display line-clamp-2 break-words text-base font-medium leading-snug tracking-[-0.015em]";
