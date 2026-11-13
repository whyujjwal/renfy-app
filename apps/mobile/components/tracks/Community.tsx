import { useState } from "react";
import { Linking, Pressable, ScrollView, View } from "react-native";
import { useMutation } from "@tanstack/react-query";
import { useEndpoint, useMutate } from "@renfy/client/react";
import { COMMUNITY_PAGE_SIZE } from "@renfy/core/community";
import { Button, Card, EmptyState, Equipment, Sheet, Text } from "@/components/ui";
import { useTheme } from "@/lib/theme";
import { QueryGate } from "./QueryGate";
import { SHARING_NOTE, communityCard, trackLook, webLink } from "./logic";

/** The preview of one community track: its sections with their links, then a way to add it. */
function Preview({ id, onClose, onOpen }: { id: string; onClose: () => void; onOpen: (trackId: string) => void }) {
	const detail = useEndpoint("communityTrack", { params: { id } });
	const add = useMutation(useMutate("addCommunityTrack", { invalidates: ["tracks", "today", "progress", "community"] }));
	const [error, setError] = useState<string | null>(null);
	const { colors } = useTheme();
	const d = detail.data;
	async function addIt() {
		setError(null);
		try {
			const r = await add.mutateAsync({ params: { id } });
			onOpen(r.trackId);
		} catch {
			setError("That track could not be added. Try again.");
		}
	}
	return (
		<Sheet visible onClose={onClose} title={d?.title ?? "Community track"}>
			<QueryGate query={detail}>
				{(t) => {
					const card = communityCard(t);
					return (
						<View style={{ gap: 12 }}>
							<Text variant="small" tone="muted">
								{card.by}, {card.learners.toLowerCase()}, {card.scale}
							</Text>
							<Text variant="body">{t.description}</Text>
							<ScrollView style={{ maxHeight: 280 }} contentContainerStyle={{ gap: 2 }}>
								{t.sectionList.map((s) => {
									const link = webLink(s.url);
									return (
										<View key={s.id} style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 44, borderBottomWidth: 1, borderBottomColor: colors.border }}>
											<Text variant="body" style={{ flex: 1 }}>
												{s.title}
											</Text>
											{link ? (
												<Pressable accessibilityRole="link" accessibilityLabel={`Open ${s.title}`} onPress={() => void Linking.openURL(link)} style={{ minHeight: 44, minWidth: 44, justifyContent: "center", alignItems: "flex-end" }}>
													<Text variant="small" tone="primary" style={{ fontWeight: "600" }}>
														Open
													</Text>
												</Pressable>
											) : null}
										</View>
									);
								})}
							</ScrollView>
							{error ? (
								<Text variant="small" tone="destructive" accessibilityRole="alert">
									{error}
								</Text>
							) : null}
							{t.added ? <Button title="Open your copy" onPress={() => onOpen(t.added!)} /> : <Button title="Add this track" loading={add.isPending} onPress={() => void addIt()} />}
						</View>
					);
				}}
			</QueryGate>
		</Sheet>
	);
}

/** "Community tracks" on the add-a-track screen: browse, preview, add. Sharing is on the web. */
export function CommunityBlock({ onOpen }: { onOpen: (trackId: string) => void }) {
	const { scheme } = useTheme();
	const [pages, setPages] = useState(1);
	const [previewId, setPreviewId] = useState<string | null>(null);
	const list = useEndpoint("community", { query: { limit: COMMUNITY_PAGE_SIZE * pages } });
	const add = useMutation(useMutate("addCommunityTrack", { invalidates: ["tracks", "today", "progress", "community"] }));
	const [busyId, setBusyId] = useState<string | null>(null);
	const [error, setError] = useState<string | null>(null);
	async function addIt(id: string) {
		setBusyId(id);
		setError(null);
		try {
			const r = await add.mutateAsync({ params: { id } });
			onOpen(r.trackId);
		} catch {
			setError("That track could not be added. Try again.");
			setBusyId(null);
		}
	}
	return (
		<View style={{ gap: 12 }}>
			<Text variant="heading" accessibilityRole="header">
				Community tracks
			</Text>
			<Text variant="muted">Planned and shared by other learners. Preview one, then add your own copy.</Text>
			<Text variant="small" tone="muted">
				{SHARING_NOTE}
			</Text>
			{error ? (
				<Text variant="small" tone="destructive" accessibilityRole="alert">
					{error}
				</Text>
			) : null}
			<QueryGate query={list}>
				{(page) =>
					page.items.length === 0 ? (
						<EmptyState title="No community tracks yet" body="Tracks other learners share show up here once they are approved. Plan one on the web, then share it from its page." />
					) : (
						<View style={{ gap: 12 }}>
							{page.items.map((t) => {
								const line = communityCard(t);
								return (
									<Card key={t.id} style={{ gap: 10 }}>
										<View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
											<Equipment kind={t.unit === "problem" ? "cube" : trackLook(t.id, scheme).picture} size={48} />
											<View style={{ flex: 1 }}>
												<Text variant="body" style={{ fontWeight: "600" }}>
													{t.title}
												</Text>
												<Text variant="small" tone="muted">
													{line.by}, {line.learners.toLowerCase()}
												</Text>
												<Text variant="muted">{line.scale}</Text>
											</View>
										</View>
										<Text variant="muted" numberOfLines={4}>
											{t.description}
										</Text>
										{line.materials ? (
											<Text variant="small" tone="muted" numberOfLines={2}>
												{line.materials}
											</Text>
										) : null}
										<View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
											<Button title="Preview" variant="secondary" onPress={() => setPreviewId(t.id)} />
											{t.added ? <Button title="Open your copy" variant="ghost" onPress={() => onOpen(t.added!)} /> : <Button title="Add this track" loading={busyId === t.id} disabled={busyId !== null} onPress={() => void addIt(t.id)} />}
										</View>
									</Card>
								);
							})}
							{page.items.length < page.total ? <Button title="Show more" variant="secondary" loading={list.isFetching} onPress={() => setPages((n) => n + 1)} /> : null}
						</View>
					)
				}
			</QueryGate>
			{previewId ? <Preview id={previewId} onClose={() => setPreviewId(null)} onOpen={onOpen} /> : null}
		</View>
	);
}
