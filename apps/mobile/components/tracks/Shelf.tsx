import { useState, type ReactNode } from "react";
import { View } from "react-native";
import type { LibraryEntry } from "@renfy/core/course-library";
import { Text } from "@/components/ui";
import { Chips } from "@/components/today/Sheets";
import { shelfFilterOptions, shelfSections, type ShelfFilter } from "./logic";

/**
 * The curated tracks in sections with two filters. Add screen: by subject. First-track picker: by level, so
 * foundations come before advanced. Each card is the caller's, so the picker and the Add screen look their own.
 */
export function Shelf({ entries, by, card }: { entries: readonly LibraryEntry[]; by: "area" | "level"; card: (e: LibraryEntry) => ReactNode }) {
	const [filter, setFilter] = useState<ShelfFilter>({});
	const options = shelfFilterOptions(entries);
	const sections = shelfSections(entries, filter, by);
	return (
		<View style={{ gap: 16 }}>
			{options.areas.length > 0 ? <Chips label="Narrow by subject" options={options.areas} value={filter.area ?? "all"} onChange={(area) => setFilter({ ...filter, area })} /> : null}
			{options.levels.length > 0 ? <Chips label="Narrow by level" options={options.levels} value={filter.level ?? "all"} onChange={(level) => setFilter({ ...filter, level })} /> : null}
			{sections.length === 0 ? <Text variant="muted">No tracks match. Choose All subjects or All levels to see more.</Text> : null}
			{sections.map((s) => (
				<View key={s.key} style={{ gap: 12 }}>
					{sections.length > 1 || s.key !== "more" ? (
						<Text variant="heading" accessibilityRole="header">
							{s.label}
						</Text>
					) : null}
					{s.entries.map((e) => card(e))}
				</View>
			))}
		</View>
	);
}
