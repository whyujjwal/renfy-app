"use client";

import { PROFILE_BACKDROPS, type ProfileBackdrop } from "@renfy/core/profile";
import { cn } from "@/lib/cn";

/** What each header background is called, and a line on what it is. */
export const BACKDROP_LABELS: Record<ProfileBackdrop, string> = { plain: "Nothing", paper: "Sky paper", sky: "Blue", glass: "Glass" };
const BACKDROP_HINTS: Record<ProfileBackdrop, string> = {
	plain: "Just the page.",
	paper: "A pale sky tint.",
	sky: "Flat blue, white type.",
	glass: "Ribbed glass with a pink glow.",
};

/**
 * "Header background": the learner picks what their name sits on at the top of their page. Four
 * choices, each shown as a small picture of the header. Choosing one saves it at once.
 */
export function BackdropPicker({ current, disabled = false, onPick }: { current: ProfileBackdrop; disabled?: boolean; onPick: (backdrop: ProfileBackdrop) => void }) {
	return (
		<div role="radiogroup" aria-label="Header background" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
			{PROFILE_BACKDROPS.map((id) => {
				const chosen = id === current;
				return (
					<button
						key={id}
						type="button"
						role="radio"
						aria-checked={chosen}
						aria-label={BACKDROP_LABELS[id]}
						disabled={disabled}
						onClick={() => {
							if (!chosen) onPick(id);
						}}
						className={cn(
							"group rounded-[14px] border p-2 text-left transition-colors disabled:opacity-60",
							chosen ? "border-primary bg-brand-soft" : "border-border hover:border-input hover:bg-secondary",
						)}
					>
						{/* The header in small: a picture, a name and a line of text on the background. */}
						<span aria-hidden="true" className={cn("pf-swatch flex h-[58px] items-center gap-2 rounded-[9px] px-3", `pf-swatch-${id}`)}>
							<i className="pf-swatch-dot block size-5 shrink-0 rounded-full" />
							<span className="grid min-w-0 flex-1 gap-[5px]">
								<i className="pf-swatch-ink block h-[7px] w-[62%] rounded-full" />
								<i className="pf-swatch-ink block h-[4px] w-[86%] rounded-full opacity-60" />
							</span>
						</span>
						<span className="mt-2 flex items-baseline justify-between gap-2 px-1">
							<span className="text-base font-medium">{BACKDROP_LABELS[id]}</span>
							{chosen ? <span className="text-sm font-medium text-primary">Chosen</span> : null}
						</span>
						<span className="block px-1 text-sm text-muted-foreground">{BACKDROP_HINTS[id]}</span>
					</button>
				);
			})}
		</div>
	);
}
