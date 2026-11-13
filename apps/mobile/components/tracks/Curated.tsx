import { useState } from "react";
import { ActivityIndicator, Linking, Pressable, View } from "react-native";
import { ChevronDown, ChevronRight, ExternalLink } from "lucide-react-native";
import { useEndpoint } from "@renfy/client/react";
import type { LibraryChapterView, LibraryEntry, LibraryTrackView } from "@renfy/core/course-library";
import { Button, Card, Text } from "@/components/ui";
import { useTheme } from "@/lib/theme";
import { chapterHeading, curatedHeader, materialRow, sectionRow } from "./curated-logic";

/** Level and shelf, size, and what to know first. */
export function CuratedFacts({ entry }: { entry: LibraryEntry }) {
	const h = curatedHeader(entry);
	return (
		<View style={{ gap: 4 }}>
			{h.shelf ? (
				<Text variant="small" tone="primary" style={{ fontWeight: "600" }}>
					{h.shelf}
				</Text>
			) : null}
			<Text variant="small" tone="muted">
				{h.scale}
			</Text>
			{h.knowFirst ? <Text variant="small">{h.knowFirst}</Text> : null}
		</View>
	);
}

function Materials({ view }: { view: LibraryTrackView }) {
	const { colors } = useTheme();
	return (
		<View style={{ gap: 8 }}>
			<Text variant="heading" accessibilityRole="header">
				Built on
			</Text>
			<Card style={{ padding: 0 }}>
				{view.materials.map((m, i) => {
					const row = materialRow(m);
					const body = (
						<>
							<View style={{ flex: 1, gap: 2 }}>
								<Text variant="body" style={{ fontWeight: "600" }}>
									{row.title}
								</Text>
								<Text variant="small" tone="muted">
									{row.line}
								</Text>
								{row.why ? <Text variant="muted">{row.why}</Text> : null}
							</View>
							{row.link ? <ExternalLink size={16} color={colors.mutedForeground} /> : null}
						</>
					);
					const style = { flexDirection: "row" as const, alignItems: "flex-start" as const, gap: 12, minHeight: 56, paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: colors.border };
					return row.link ? (
						<Pressable key={m.id} accessibilityRole="link" accessibilityLabel={`${row.title}, opens in your browser`} onPress={() => void Linking.openURL(row.link!)} style={style}>
							{body}
						</Pressable>
					) : (
						<View key={m.id} style={style}>
							{body}
						</View>
					);
				})}
			</Card>
		</View>
	);
}

function Chapter({ chapter, unit, startOpen }: { chapter: LibraryChapterView; unit: "section" | "problem"; startOpen: boolean }) {
	const { colors } = useTheme();
	const [open, setOpen] = useState(startOpen);
	const head = chapterHeading(chapter, unit);
	return (
		<Card style={{ padding: 0 }}>
			<Pressable
				accessibilityRole="button"
				accessibilityState={{ expanded: open }}
				accessibilityLabel={`${head.number === "-" ? "" : `Chapter ${head.number}, `}${head.title}, ${head.count}`}
				onPress={() => setOpen((o) => !o)}
				style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 56, paddingHorizontal: 16 }}
			>
				{open ? <ChevronDown size={18} color={colors.mutedForeground} /> : <ChevronRight size={18} color={colors.mutedForeground} />}
				<Text variant="small" tone="muted" style={{ minWidth: 18, fontWeight: "700" }}>
					{head.number}
				</Text>
				<Text variant="body" style={{ flex: 1, fontWeight: "600" }} numberOfLines={2}>
					{head.title}
				</Text>
				<Text variant="small" tone="muted">
					{head.count}
				</Text>
			</Pressable>
			{open ? (
				<View style={{ paddingHorizontal: 16, paddingBottom: 4 }}>
					{chapter.sections.map((s) => {
						const row = sectionRow(s, chapter.chapter);
						return (
							<View key={s.id} style={{ borderTopWidth: 1, borderTopColor: colors.border, flexDirection: "row", alignItems: "center", gap: 8, minHeight: 56, paddingVertical: 8 }}>
								<View style={{ flex: 1, gap: 2 }}>
									<Text variant="body" numberOfLines={3}>
										{row.number ? <Text variant="body" tone="muted">{row.number} </Text> : null}
										{row.title}
									</Text>
									<Text variant="small" tone="muted">
										{[row.time, row.where, row.difficulty].filter(Boolean).join(", ")}
									</Text>
								</View>
								{row.link ? <Button title="Open" size="sm" variant="ghost" accessibilityLabel={row.openLabel} accessibilityRole="link" onPress={() => void Linking.openURL(row.link!)} /> : null}
							</View>
						);
					})}
				</View>
			) : null}
		</Card>
	);
}

/** "Built on" and "What you will study": the chapters open and close, the first open. */
export function CuratedContents({ view }: { view: LibraryTrackView }) {
	return (
		<View style={{ gap: 24 }}>
			{view.materials.length > 0 ? <Materials view={view} /> : null}
			<View style={{ gap: 8 }}>
				<Text variant="heading" accessibilityRole="header">
					What you will study
				</Text>
				{view.chapters.map((c, i) => (
					<Chapter key={c.chapter} chapter={c} unit={view.entry.unit} startOpen={i === 0} />
				))}
			</View>
		</View>
	);
}

/** The contents of one curated track, fetched, for the first-track picker's sheet. */
export function CuratedPreview({ id }: { id: string }) {
	const { colors } = useTheme();
	const track = useEndpoint("libraryTrack", { params: { id } });
	if (track.data) {
		return (
			<View style={{ gap: 16 }}>
				<CuratedFacts entry={track.data.entry} />
				<CuratedContents view={track.data} />
			</View>
		);
	}
	if (track.isError) {
		const gone = (track.error as { status?: number } | null)?.status === 404;
		return (
			<View style={{ gap: 8 }}>
				<Text variant="muted">{gone ? "That track was not found." : "The contents did not load. Check your connection and try again."}</Text>
				{gone ? null : <Button title="Try again" variant="secondary" onPress={() => void track.refetch()} />}
			</View>
		);
	}
	return (
		<View style={{ paddingVertical: 24, alignItems: "center" }} accessibilityLabel="Loading what is in it">
			<ActivityIndicator color={colors.primary} />
		</View>
	);
}
