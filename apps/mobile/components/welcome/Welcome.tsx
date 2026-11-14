import { useRef, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, View } from "react-native";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react-native";
import { useApi, useEndpoint } from "@renfy/client/react";
import { BudgetNotice, Button, Card, Equipment, Input, Screen, Sheet, Text, TrackCover } from "@/components/ui";
import { timeZone } from "@/lib/session";
import { useTheme } from "@/lib/theme";
import { COLUMN } from "@/components/common/layout";
import { Shelf } from "@/components/tracks/Shelf";
import { CuratedPreview } from "@/components/tracks/Curated";
import { libraryCard } from "@/components/tracks/logic";
import { problemFrom, type StartProblem } from "@/components/sessions/start";
import { shelfSize, welcomeTitle } from "./words";

/** What the onboarding call has always defaulted to; the welcome no longer asks. */
const DEFAULT_WORKOUT_MINUTES = 30 as const;

type Step = 1 | 2;

function StepMarks({ step }: { step: Step }) {
	const { colors } = useTheme();
	return (
		<View accessibilityRole="progressbar" accessibilityLabel={`Step ${step} of 2`} accessibilityValue={{ min: 1, max: 2, now: step }} style={{ flexDirection: "row", gap: 6 }}>
			{([1, 2] as const).map((n) => (
				<View key={n} style={{ width: 32, height: 6, borderRadius: 3, backgroundColor: n <= step ? colors.primary : colors.border }} />
			))}
		</View>
	);
}

/** The welcome: a name, then a first track off the shelf. Finishing adds the track and lands on Tracks, where the learner starts it. */
export function Welcome() {
	const api = useApi();
	const qc = useQueryClient();
	const { colors, radii } = useTheme();
	const library = useEndpoint("library");
	const [step, setStep] = useState<Step>(1);
	const [name, setName] = useState("");
	const [pickedId, setPickedId] = useState<string | null>(null);
	const [busy, setBusy] = useState(false);
	const [problem, setProblem] = useState<StartProblem | null>(null);
	const [seeingId, setSeeingId] = useState<string | null>(null);
	// Set once the onboarding call has added the first track: a retry after that only moves on, and never adds a second track.
	const added = useRef(false);

	const shelf = library.data ?? [];
	const picked = shelf.find((e) => e.id === pickedId) ?? null;
	const seeing = shelf.find((e) => e.id === seeingId) ?? null;

	const finish = async () => {
		if (!picked || busy) return;
		setBusy(true);
		setProblem(null);
		try {
			if (!added.current) {
				await api.call("onboard", { body: { ...(name.trim() ? { name: name.trim() } : {}), libraryId: picked.id, workoutMinutes: DEFAULT_WORKOUT_MINUTES, timeZone: timeZone() } });
				added.current = true;
			}
			// Reading the learner again moves the app on to Tracks.
			await qc.refetchQueries({ queryKey: ["me"] });
		} catch (err) {
			setProblem(problemFrom(err));
			setBusy(false);
		}
	};

	const title = step === 1 ? welcomeTitle(name) : "Pick your first track";
	const lead =
		step === 1
			? "Pick something to learn. A patient tutor teaches it section by section, and you practise it until it is yours."
			: "Start with one. You can add more from Tracks, or plan your own on the web.";

	return (
		<Screen>
			<View style={[COLUMN, { gap: 16 }]}>
			<StepMarks step={step} />
			{step === 1 ? (
				<View style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "center", gap: 6 }}>
					<Equipment kind="book-closed-cobalt" size={80} />
					<Equipment kind="book" size={112} />
					<Equipment kind="book-closed-coral" size={80} />
				</View>
			) : null}
			<View style={{ gap: 8 }}>
				<Text variant="display" accessibilityRole="header">
					{title}
				</Text>
				<Text variant="muted">{lead}</Text>
			</View>

			{step === 1 ? (
				<View style={{ gap: 16 }}>
					<Input label="What should I call you? (optional)" value={name} onChangeText={setName} maxLength={60} autoComplete="given-name" textContentType="givenName" placeholder="Your first name" returnKeyType="next" onSubmitEditing={() => setStep(2)} />
					<Button title="Continue" size="lg" full onPress={() => setStep(2)} />
				</View>
			) : null}

			{step === 2 ? (
				<View style={{ gap: 12 }}>
					{library.isLoading ? <ActivityIndicator color={colors.primary} /> : null}
					{library.isError ? (
						<View style={{ gap: 8 }}>
							<Text variant="muted">The curated tracks did not load.</Text>
							<Button title="Try again" variant="secondary" onPress={() => void library.refetch()} />
						</View>
					) : null}
					{shelf.length > 0 ? (
						<Shelf
							entries={shelf}
							by="level"
							card={(e) => {
								const on = e.id === pickedId;
								const line = libraryCard(e);
								return (
									<View key={e.id} style={{ borderRadius: radii[3], borderWidth: on ? 2 : 1, borderColor: on ? colors.primary : colors.border, backgroundColor: colors.card }}>
									<Pressable
										accessibilityRole="radio"
										accessibilityState={{ selected: on }}
										onPress={() => setPickedId(e.id)}
										style={{ flexDirection: "row", gap: 12, alignItems: "center", minHeight: 80, padding: 12 }}
									>
										<TrackCover id={e.id} variant="thumb" width={48} height={62} />
										<View style={{ flex: 1, gap: 2 }}>
											<Text variant="body" style={{ fontWeight: "700" }}>
												{e.title}
											</Text>
											{line.shelf ? (
												<Text variant="small" tone="primary">
													{line.shelf}
												</Text>
											) : null}
											{e.summary ? (
												<Text variant="muted" numberOfLines={2}>
													{e.summary}
												</Text>
											) : null}
											{line.knowFirst ? (
												<Text variant="small" tone="muted" numberOfLines={2}>
													Know first: {line.knowFirst}
												</Text>
											) : null}
											<Text variant="small" tone="muted">
												{shelfSize(e)}
											</Text>
										</View>
									</Pressable>
										<Button title="See what is in it" size="sm" variant="ghost" accessibilityLabel={`See what is in ${e.title}`} onPress={() => setSeeingId(e.id)} style={{ marginLeft: 8, marginBottom: 6 }} />
									</View>
								);
							}}
						/>
					) : null}
					{library.data && shelf.length === 0 ? <Text variant="muted">There are no curated tracks right now. Try again in a little while.</Text> : null}
					{picked ? (
						<Text variant="muted">
							Your first track: <Text variant="muted" style={{ fontWeight: "700", color: colors.foreground }}>{picked.title}</Text>.
						</Text>
					) : null}
					{problem ? (
						problem.notice ? (
							<BudgetNotice notice={problem.notice} />
						) : (
							<Card>
								<Text variant="body" tone="destructive" accessibilityRole="alert">
									{problem.message}
								</Text>
							</Card>
						)
					) : null}
					<View style={{ flexDirection: "row", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
						<Button title={busy ? "Setting up" : "Add it to my tracks"} size="lg" loading={busy} disabled={!picked} onPress={() => void finish()} />
						<Pressable accessibilityRole="button" disabled={busy} onPress={() => setStep(1)} style={{ minHeight: 48, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 8 }}>
							<ArrowLeft size={16} color={colors.foreground} />
							<Text variant="body" style={{ fontWeight: "600" }}>
								Back
							</Text>
						</Pressable>
					</View>
				</View>
			) : null}
			</View>
			<Sheet visible={seeing !== null} onClose={() => setSeeingId(null)} title={seeing?.title}>
				<ScrollView style={{ maxHeight: 480 }} contentContainerStyle={{ gap: 16, paddingBottom: 8 }}>
					{seeing ? <CuratedPreview id={seeing.id} /> : null}
				</ScrollView>
				<Button title="Close" variant="secondary" full onPress={() => setSeeingId(null)} />
			</Sheet>
		</Screen>
	);
}
