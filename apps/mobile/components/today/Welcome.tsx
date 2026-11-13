import { useRef, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, View } from "react-native";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react-native";
import { useApi, useEndpoint } from "@renfy/client/react";
import { WorkoutMinutes } from "@renfy/core/contract";
import { BudgetNotice, Button, Card, Equipment, Input, Screen, Sheet, Text } from "@/components/ui";
import { timeZone } from "@/lib/session";
import { useTheme } from "@/lib/theme";
import { COLUMN } from "./layout";
import { Chips } from "./Sheets";
import { Shelf } from "@/components/tracks/Shelf";
import { CuratedPreview } from "@/components/tracks/Curated";
import { libraryCard } from "@/components/tracks/logic";
import { holdChatForToday, problemFrom, type StartProblem } from "./start";
import { LENGTH_LINE, shelfSize, trackPicture, welcomeTitle } from "./words";

type Step = 1 | 2 | 3;

function StepMarks({ step }: { step: Step }) {
	const { colors } = useTheme();
	return (
		<View accessibilityRole="progressbar" accessibilityLabel={`Step ${step} of 3`} accessibilityValue={{ min: 1, max: 3, now: step }} style={{ flexDirection: "row", gap: 6 }}>
			{([1, 2, 3] as const).map((n) => (
				<View key={n} style={{ width: 32, height: 6, borderRadius: 3, backgroundColor: n <= step ? colors.primary : colors.border }} />
			))}
		</View>
	);
}

export function Welcome() {
	const api = useApi();
	const qc = useQueryClient();
	const { colors, radii } = useTheme();
	const library = useEndpoint("library");
	const [step, setStep] = useState<Step>(1);
	const [name, setName] = useState("");
	const [pickedId, setPickedId] = useState<string | null>(null);
	const [minutes, setMinutes] = useState<(typeof WorkoutMinutes)[number]>(30);
	const [busy, setBusy] = useState(false);
	const [problem, setProblem] = useState<StartProblem | null>(null);
	const [added, setAdded] = useState(false);
	const [seeingId, setSeeingId] = useState<string | null>(null);
	// A failed try may already have added the track; a retry carries on from it.
	const trackId = useRef<{ libraryId: string; trackId: string } | null>(null);

	const shelf = library.data ?? [];
	const picked = shelf.find((e) => e.id === pickedId) ?? null;
	const seeing = shelf.find((e) => e.id === seeingId) ?? null;

	const goToday = async () => {
		await qc.refetchQueries({ queryKey: ["me"] });
	};

	const finish = async () => {
		if (!picked) return;
		setBusy(true);
		setProblem(null);
		try {
			let id = trackId.current?.libraryId === picked.id ? trackId.current.trackId : null;
			if (!id) {
				const res = await api.call("onboard", { body: { ...(name.trim() ? { name: name.trim() } : {}), libraryId: picked.id, workoutMinutes: minutes, timeZone: timeZone() } });
				id = res.trackId;
				trackId.current = { libraryId: picked.id, trackId: id };
			}
			setAdded(true);
			try {
				const track = await api.call("track", { params: { id } });
				if (track.next) {
					const { chatId } = await api.call("startChat", { body: { purpose: "lesson", trackId: id, sectionKey: track.next.id } });
					holdChatForToday(chatId);
				}
			} catch (err) {
				// The track is added; only the first lesson did not start. Show why, and let the learner go on to Today.
				setProblem(problemFrom(err));
				setBusy(false);
				return;
			}
			await goToday();
		} catch (err) {
			setProblem(problemFrom(err));
			setBusy(false);
		}
	};

	const title = step === 1 ? welcomeTitle(name) : step === 2 ? "Pick your first track" : "How long is a good workout?";
	const lead =
		step === 1
			? "A gym for your mind. A short workout every day: warm up what you know, learn one new thing, then practise it."
			: step === 2
				? "Start with one. You can add more later."
				: "Renfy fits each day to this. You can change it later in Settings, under Study.";

	return (
		<Screen>
			<View style={[COLUMN, { gap: 16 }]}>
			<StepMarks step={step} />
			{step === 1 ? (
				<View style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "center", gap: 6 }}>
					<Equipment kind="cards" size={80} />
					<Equipment kind="book" size={112} />
					<Equipment kind="dumbbell" size={80} />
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
										<Equipment kind={trackPicture(e)} size={56} />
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
					<Text variant="muted">Want something else? You can plan a track for your goal on renfy.app once you are in.</Text>
					<View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
						<Button title="Continue" size="lg" disabled={!picked} onPress={() => setStep(3)} />
						<Button title="Back" variant="ghost" size="lg" onPress={() => setStep(1)} />
					</View>
				</View>
			) : null}

			{step === 3 ? (
				<View style={{ gap: 14 }}>
					<Chips label="Workout length" options={WorkoutMinutes.map((m) => ({ value: m, label: `${m} minutes` }))} value={minutes} onChange={setMinutes} />
					<Text variant="body">{LENGTH_LINE[minutes]}</Text>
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
									{added ? "Your track is added, but the first lesson did not start. You can start it from Today." : problem.message}
								</Text>
							</Card>
						)
					) : null}
					{added && problem ? (
						<Button title="Go to Today" size="lg" full onPress={() => void goToday()} />
					) : (
						<View style={{ flexDirection: "row", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
							<Button title={busy ? "Setting up" : "Start my first lesson"} size="lg" loading={busy} disabled={!picked} onPress={() => void finish()} />
							<Pressable accessibilityRole="button" disabled={busy} onPress={() => setStep(2)} style={{ minHeight: 48, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 8 }}>
								<ArrowLeft size={16} color={colors.foreground} />
								<Text variant="body" style={{ fontWeight: "600" }}>
									Back
								</Text>
							</Pressable>
						</View>
					)}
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
