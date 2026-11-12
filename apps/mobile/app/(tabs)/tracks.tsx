import { Pressable, View } from "react-native";
import { useRouter } from "expo-router";
import { useState } from "react";
import { useEndpoint } from "@renfy/client/react";
import type { CourseSummary } from "@renfy/core/course";
import { Button, Card, EmptyState, ProgressBar, Row, Screen, Stage, Text } from "@/components/ui";
import { Equipment } from "@/components/ui";
import { QueryGate } from "@/components/tracks/QueryGate";
import { dueLine, nextLine, progressLine, trackLook } from "@/components/tracks/logic";
import { useTheme } from "@/lib/theme";

function TrackCard({ t, onPress }: { t: CourseSummary; onPress: () => void }) {
	const { scheme, colors } = useTheme();
	const look = trackLook(t.id, scheme);
	const due = dueLine(t.dueReviews);
	return (
		<Pressable accessibilityRole="button" accessibilityLabel={`${t.title}. ${progressLine(t)}. ${nextLine(t)}`} onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? 0.75 : 1 })}>
			<Card style={{ gap: 12 }}>
				<View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
					<Equipment kind={t.unit === "problem" ? "cube" : look.picture} size={48} />
					<View style={{ flex: 1 }}>
						<Text variant="body" style={{ fontWeight: "600" }} numberOfLines={2}>
							{t.title}
						</Text>
						<Text variant="muted" numberOfLines={2}>
							{nextLine(t)}
						</Text>
					</View>
				</View>
				<View style={{ gap: 6 }}>
					<ProgressBar value={t.total ? t.done / t.total : 0} color={look.fill} />
					<View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
						<Text variant="small" tone="muted">
							{progressLine(t)}
						</Text>
						{due ? (
							<Text variant="small" style={{ color: colors.warning, fontWeight: "600" }}>
								{due}
							</Text>
						) : null}
					</View>
				</View>
			</Card>
		</Pressable>
	);
}

export default function TracksScreen() {
	const router = useRouter();
	const query = useEndpoint("tracks");
	const [showArchived, setShowArchived] = useState(false);
	return (
		<Screen tabs>
			<QueryGate query={query}>
				{({ active, archived }) => (
					<>
						<Stage
							eyebrow="Tracks"
							title="Your tracks"
							body={active.length ? "Pick one up where you left off." : "A track is a path through something you want to learn."}
							action={<Button title="Add a track" size="sm" onPress={() => router.push("/tracks/add")} />}
						/>
						{active.length === 0 ? (
							<EmptyState
								picture="book"
								title="No tracks yet"
								body="Add a ready-made track to start. You can plan one for your own goal on the web."
								action="Add a track"
								onAction={() => router.push("/tracks/add")}
							/>
						) : (
							<View style={{ gap: 12 }}>
								{active.map((t) => (
									<TrackCard key={t.id} t={t} onPress={() => router.push(`/track/${t.id}`)} />
								))}
							</View>
						)}
						{archived.length > 0 ? (
							<View style={{ gap: 8 }}>
								<Button title={showArchived ? `Hide archived (${archived.length})` : `Archived (${archived.length})`} variant="link" onPress={() => setShowArchived((v) => !v)} />
								{showArchived ? (
									<Card>
										{archived.map((t, i) => (
											<Row key={t.id} title={t.title} detail={progressLine(t)} last={i === archived.length - 1} onPress={() => router.push(`/track/${t.id}`)} />
										))}
									</Card>
								) : null}
							</View>
						) : null}
					</>
				)}
			</QueryGate>
		</Screen>
	);
}
