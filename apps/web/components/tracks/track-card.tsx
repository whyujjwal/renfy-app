import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { TrackCover } from "@/components/ui";

/**
 * The shelf card: the track's cover over a hairline body. Cards in a row stretch to one height.
 * The card is the positioned box, so a link or button in it can stretch over the whole card
 * (`stretched` below) and keep its focus ring outside the card's edge: only the cover clips.
 */
export function TrackCardShell({ id, children, className }: { id: string; children: ReactNode; className?: string }) {
	return (
		<div className={cn("relative flex h-full flex-col rounded-[14px] border border-border bg-card transition-colors hover:border-input", className)}>
			{/* About 150px tall; a card a whole phone wide grows a little, so its cover is not cut to a strip. */}
			<div className="aspect-[2/1] min-h-[150px] shrink-0 overflow-hidden rounded-t-[13px]">
				<TrackCover id={id} variant="shelf" />
			</div>
			<div className="flex flex-1 flex-col px-4 pb-4 pt-3.5">{children}</div>
		</div>
	);
}

/** A card's main link or button, made to cover the whole card; its focus ring is the card's outline. */
export const stretched =
	"after:absolute after:inset-0 after:rounded-[14px] after:content-[''] focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-primary";

/**
 * Controls that sit above a stretched link, so they stay their own targets. A disabled Button has
 * no pointer events, which would let a click fall through to the link under it (and open the track
 * while it is being added), so these keep them and show that they are off.
 */
export const aboveStretched = "relative z-10 disabled:pointer-events-auto disabled:cursor-not-allowed";

/** A stretched link's click while its card is busy: it goes nowhere. */
export function holdWhile(busy: boolean) {
	return (e: { preventDefault: () => void }) => {
		if (busy) e.preventDefault();
	};
}

/** Small data under a card: mono, 12px, hairline above. */
export const cardMeta = "mt-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-t border-border pt-2.5 font-mono text-xs tabular-nums text-muted-foreground";
export const cardTitle = "font-display line-clamp-2 break-words text-base font-medium leading-snug tracking-[-0.015em]";

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/**
 * "30 sections" and "about 28 h" at either end of the card's mono line. Screen readers hear the
 * whole sentence, "30 sections, about 28 hours", instead of the short h.
 */
export function CardSize({ count, unit, hours }: { count: number; unit: "section" | "problem"; hours: number }) {
	return (
		<p className={cardMeta}>
			<span aria-hidden="true">{plural(count, unit)}</span>
			<span aria-hidden="true">about {hours} h</span>
			<span className="sr-only">
				{plural(count, unit)}, about {plural(hours, "hour")}
			</span>
		</p>
	);
}
