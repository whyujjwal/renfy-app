"use client";

/**
 * The curated library's one row of controls: a tab per shelf (a segmented control of pills, as on the
 * landing page's shelf) and, at the right of the same row, one select for the level. Offers only what
 * the library has, and shows nothing while there is nothing to choose between. On a phone the tabs
 * scroll sideways in their row and the select sits under them.
 */
import { ChevronDown } from "lucide-react";
import { TRACK_AREA_LABEL, TRACK_LEVEL_LABEL, type TrackLevel } from "@renfy/core/course";
import type { LibraryEntry } from "@renfy/core/course-library";
import { shelfAreas, shelfLevels, type ShelfFilter } from "@renfy/core/track-shelf";
import { cn } from "@/lib/cn";

const tab = "inline-flex h-8 shrink-0 items-center whitespace-nowrap rounded-full px-3 text-[13px] transition-colors max-md:h-10 max-md:px-3.5";

export function LibraryFilter({ entries, value, onChange }: { entries: readonly LibraryEntry[]; value: ShelfFilter; onChange: (next: ShelfFilter) => void }) {
	const areas = shelfAreas(entries);
	const levels = shelfLevels(entries);
	if (areas.length < 2 && levels.length < 2) return null;
	const area = value.area ?? "all";
	const level = value.level ?? "all";
	const tabs = [{ key: "all" as const, label: "All", name: "All subjects" }, ...areas.map((a) => ({ key: a, label: TRACK_AREA_LABEL[a], name: undefined }))];
	return (
		<div data-testid="shelf-filters" className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between md:gap-4">
			{areas.length > 1 ? (
				<div role="group" aria-label="Narrow by subject" className="-mx-4 flex min-w-0 gap-1 overflow-x-auto px-4 py-1 [scrollbar-width:none] sm:-mx-6 sm:px-6 md:mx-0 md:flex-wrap md:overflow-visible md:px-0 md:py-0 [&::-webkit-scrollbar]:hidden">
					{tabs.map((t) => {
						const on = area === t.key;
						return (
							<button
								key={t.key}
								type="button"
								aria-pressed={on}
								aria-label={t.name}
								onClick={() => onChange({ area: t.key, level })}
								className={cn(tab, on ? "bg-foreground font-medium text-background" : "text-muted-foreground hover:bg-accent hover:text-foreground")}
							>
								{t.label}
							</button>
						);
					})}
				</div>
			) : (
				<span />
			)}
			{levels.length > 1 ? (
				<label className="relative inline-flex shrink-0 items-center self-start md:self-auto">
					<span className="sr-only">Narrow by level</span>
					<select
						value={level}
						onChange={(e) => onChange({ area, level: e.target.value as TrackLevel | "all" })}
						className="h-8 appearance-none rounded-[9px] border border-input bg-card py-0 pl-3 pr-8 text-[13px] text-foreground transition-colors hover:bg-accent max-md:h-10 max-md:text-[16px]"
					>
						<option value="all">All levels</option>
						{levels.map((l) => (
							<option key={l} value={l}>
								{TRACK_LEVEL_LABEL[l]}
							</option>
						))}
					</select>
					<ChevronDown className="pointer-events-none absolute right-2.5 size-4 text-muted-foreground" aria-hidden="true" />
				</label>
			) : null}
		</div>
	);
}
