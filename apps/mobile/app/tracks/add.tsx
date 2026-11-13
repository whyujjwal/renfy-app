import { useState } from "react";
import { Linking, Pressable, View } from "react-native";
import { useRouter } from "expo-router";
import { useMutation } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react-native";
import { useEndpoint, useMutate } from "@renfy/client/react";
import { Button, Card, Screen, Text } from "@/components/ui";
import { QueryGate } from "@/components/tracks/QueryGate";
import { designUrl, libraryCard, trackLook } from "@/components/tracks/logic";
import { Shelf } from "@/components/tracks/Shelf";
import { CommunityBlock } from "@/components/tracks/Community";
import { Equipment } from "@/components/ui";
import { useTheme } from "@/lib/theme";

export default function AddTrack() {
	const router = useRouter();
	const { scheme, colors } = useTheme();
	const library = useEndpoint("library");
	const add = useMutation(useMutate("addTrack", { invalidates: ["tracks", "today", "progress"] }));
	const [busyId, setBusyId] = useState<string | null>(null);
	const [error, setError] = useState<string | null>(null);

	async function pick(id: string) {
		setBusyId(id);
		setError(null);
		try {
			const res = await add.mutateAsync({ body: { libraryId: id } });
			router.replace(`/track/${res.trackId}`);
		} catch {
			setError("That track could not be added. Try again.");
			setBusyId(null);
		}
	}

	return (
		<Screen back title="Add a track">
			<Text variant="title">Add a track</Text>
			<Text variant="muted">Pick a curated track. It starts at the beginning, and you can add more later.</Text>
			{error ? (
				<Text variant="small" tone="destructive" accessibilityRole="alert">
					{error}
				</Text>
			) : null}
			<QueryGate query={library}>
				{(entries) =>
					entries.length === 0 ? (
						<Text variant="muted">There are no curated tracks right now.</Text>
					) : (
						<Shelf
							entries={entries}
							by="area"
							card={(e) => {
								const line = libraryCard(e);
								return (
									<Card key={e.id} style={{ gap: 10 }}>
										{/* The top of the card opens the track; Add is its own button below, not inside the press. */}
										<Pressable
											accessibilityRole="link"
											accessibilityLabel={`${e.title}, see what is in it`}
											onPress={() => router.push(`/tracks/curated/${e.id}`)}
											style={{ gap: 10 }}
										>
											<View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
												<Equipment kind={e.unit === "problem" ? "cube" : trackLook(e.id, scheme).picture} size={48} />
												<View style={{ flex: 1 }}>
													<Text variant="body" style={{ fontWeight: "600" }}>
														{e.title}
													</Text>
													{line.shelf ? (
														<Text variant="small" tone="primary">
															{line.shelf}
														</Text>
													) : null}
													<Text variant="muted">{line.scale}</Text>
												</View>
												<ChevronRight size={18} color={colors.mutedForeground} />
											</View>
											<Text variant="muted">{e.summary}</Text>
											{line.knowFirst ? <Text variant="small" tone="muted">Know first: {line.knowFirst}</Text> : null}
										</Pressable>
										<Button title="Add this track" loading={busyId === e.id} disabled={busyId !== null} onPress={() => pick(e.id)} />
									</Card>
								);
							}}
						/>
					)
				}
			</QueryGate>
			<CommunityBlock onOpen={(trackId) => router.replace(`/track/${trackId}`)} />
			<Card style={{ gap: 8 }}>
				<Text variant="heading">Plan a track for your goal</Text>
				<Text variant="muted">Planning your own track, or importing a list, is done on the web.</Text>
				<Button title="Plan a track for your goal on renfy.app" variant="secondary" onPress={() => void Linking.openURL(designUrl())} />
			</Card>
		</Screen>
	);
}
