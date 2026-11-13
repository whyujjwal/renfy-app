"use client";

/**
 * Narrow the curated tracks by shelf and by level. Offers only what the library has, so a shelf with no track
 * is never a button. Shows nothing while there is nothing to choose between.
 */
import { TRACK_AREA_LABEL, TRACK_LEVEL_LABEL, type TrackArea, type TrackLevel } from "@renfy/core/course";
import type { LibraryEntry } from "@renfy/core/course-library";
import { shelfAreas, shelfLevels, type ShelfFilter } from "@renfy/core/track-shelf";
import { ChipButton } from "@/components/ui";

export function ShelfFilters({ entries, value, onChange }: { entries: readonly LibraryEntry[]; value: ShelfFilter; onChange: (next: ShelfFilter) => void }) {
	const areas = shelfAreas(entries);
	const levels = shelfLevels(entries);
	if (areas.length < 2 && levels.length < 2) return null;
	const area = value.area ?? "all";
	const level = value.level ?? "all";
	return (
		<div className="space-y-2" data-testid="shelf-filters">
			{areas.length > 1 ? (
				<div role="group" aria-label="Narrow by subject" className="flex flex-wrap gap-2">
					<ChipButton selected={area === "all"} onClick={() => onChange({ area: "all", level })}>
						All subjects
					</ChipButton>
					{areas.map((a: TrackArea) => (
						<ChipButton key={a} selected={area === a} onClick={() => onChange({ area: a, level })}>
							{TRACK_AREA_LABEL[a]}
						</ChipButton>
					))}
				</div>
			) : null}
			{levels.length > 1 ? (
				<div role="group" aria-label="Narrow by level" className="flex flex-wrap gap-2">
					<ChipButton selected={level === "all"} onClick={() => onChange({ area, level: "all" })}>
						All levels
					</ChipButton>
					{levels.map((l: TrackLevel) => (
						<ChipButton key={l} selected={level === l} onClick={() => onChange({ area, level: l })}>
							{TRACK_LEVEL_LABEL[l]}
						</ChipButton>
					))}
				</div>
			) : null}
		</div>
	);
}
