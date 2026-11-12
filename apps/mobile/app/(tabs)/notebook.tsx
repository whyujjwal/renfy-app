import { useMemo, useState } from "react";
import { FlatList, Pressable, ScrollView, View } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useEndpoint } from "@renfy/client/react";
import { Card, EmptyState, Equipment, Input, Stage, Text } from "@/components/ui";
import { Chip } from "@/components/settings/parts";
import { QueryGate } from "@/components/tracks/QueryGate";
import { countLine, notebookRows, type NotebookRow } from "@/components/notebook/logic";
import { useTheme } from "@/lib/theme";

export default function NotebookScreen() {
	const router = useRouter();
	const { colors } = useTheme();
	const insets = useSafeAreaInsets();
	const query = useEndpoint("notebook");
	const [q, setQ] = useState("");
	const [trackId, setTrackId] = useState<string | null>(null);
	const data = query.data;
	const rows = useMemo(() => (data ? notebookRows(data.items, { query: q, trackId }) : []), [data, q, trackId]);

	const header = data ? (
		<View style={{ gap: 14, paddingBottom: 8 }}>
			<Stage
				eyebrow="Notebook"
				title="Your takeaways"
				body={data.items.length ? `${countLine(data.items.length)}, in your own words.` : "One line you want to remember from each section."}
				equipment={<Equipment kind="notebook" size={72} />}
			/>
			{data.items.length > 0 ? (
				<>
					<Input value={q} onChangeText={setQ} placeholder="Search your takeaways" accessibilityLabel="Search your takeaways" returnKeyType="search" autoCorrect={false} />
					{data.tracks.length > 1 ? (
						<ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
							<Chip label="All tracks" selected={trackId === null} onPress={() => setTrackId(null)} />
							{data.tracks.map((t) => (
								<Chip key={t.id} label={`${t.title} (${t.count})`} selected={trackId === t.id} onPress={() => setTrackId(trackId === t.id ? null : t.id)} />
							))}
						</ScrollView>
					) : null}
				</>
			) : null}
		</View>
	) : null;

	function renderItem({ item: row }: { item: NotebookRow }) {
		if (row.type === "month") {
			return (
				<Text variant="mono" style={{ marginTop: 12, marginBottom: 6 }} accessibilityRole="header">
					{row.label}
				</Text>
			);
		}
		const it = row.item;
		const body = (
			<Card style={{ gap: 6, marginBottom: 10 }}>
				<Text variant="body">{it.text}</Text>
				<Text variant="small" tone="muted">
					{[it.source, it.trackTitle, row.day].filter(Boolean).join(", ")}
				</Text>
			</Card>
		);
		return it.trackId && it.kind === "section" ? (
			<Pressable accessibilityRole="button" onPress={() => router.push(`/track/${it.trackId}`)} style={({ pressed }) => ({ opacity: pressed ? 0.75 : 1 })}>
				{body}
			</Pressable>
		) : (
			body
		);
	}

	return (
		<View style={{ flex: 1, backgroundColor: colors.background }}>
			<QueryGate query={query}>
				{(d) => (
					<FlatList
						data={rows}
						keyExtractor={(r) => r.key}
						renderItem={renderItem}
						ListHeaderComponent={header ?? undefined}
						keyboardShouldPersistTaps="handled"
						contentContainerStyle={{ paddingTop: insets.top + 8, paddingHorizontal: 16, paddingBottom: 24 }}
						ListEmptyComponent={
							d.items.length === 0 ? (
								<EmptyState
									picture="notebook"
									title="No takeaways yet"
									body="When you finish a section, write one line about what you want to keep. It will show up here."
									action="Go to your tracks"
									onAction={() => router.push("/tracks")}
								/>
							) : (
								<EmptyState picture="notebook" title="Nothing matches" body="Try different words, or clear the track filter." />
							)
						}
					/>
				)}
			</QueryGate>
		</View>
	);
}
