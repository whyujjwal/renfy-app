import { useEffect, useState } from "react";
import { ActivityIndicator, Platform, ScrollView, View } from "react-native";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { Check } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useEndpoint } from "@renfy/client/react";
import { sectionLabel } from "@renfy/core/course";
import { streakSentence } from "@renfy/core/progress";
import { BudgetNotice, Button, Equipment, Text } from "@/components/ui";
import { checkTally } from "@/components/chat/transcript";
import { problemFrom, useStartChat, type StartProblem } from "@/components/today/start";
import { StageFrame } from "@/components/today/StageFrame";
import { light } from "@/components/today/haptics";
import { useTheme } from "@/lib/theme";
import { pieceFor, setCompleteButtons, setCompleteWords, type NextSetKind, type SetRole } from "./words";

/** The panel after a set: what happened, what comes next, and where to go. Opens over the lesson as a modal. */
export function SetCompleteScreen() {
	const { chatId } = useLocalSearchParams<{ chatId: string }>();
	const id = String(chatId);
	const router = useRouter();
	const { colors, radii } = useTheme();
	const insets = useSafeAreaInsets();
	const chat = useEndpoint("chat", { params: { id } });
	const today = useEndpoint("today");
	const track = useEndpoint("track", { params: { id: chat.data?.section?.trackId ?? "" } }, { enabled: !!chat.data?.section?.trackId });
	const { start, busy, problem } = useStartChat();
	const [localProblem, setLocalProblem] = useState<StartProblem | null>(null);

	useEffect(() => {
		light();
	}, []);

	const view = chat.data;
	const todayData = today.data;
	const ready = !!view && !!todayData && !today.isFetching;

	const goToday = () => router.dismissTo("/");

	if (!ready) {
		return (
			<View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.background }}>
				<Stack.Screen options={{ presentation: "modal", headerShown: false }} />
				{chat.isError || today.isError ? (
					<View style={{ gap: 12, alignItems: "center", padding: 24 }}>
						<Text variant="heading">Set complete</Text>
						<Button title="Back to today" onPress={goToday} />
					</View>
				) : (
					<ActivityIndicator color={colors.primary} />
				)}
			</View>
		);
	}

	const role: SetRole = view.purpose === "review" ? "review" : view.purpose === "workout" ? "practice" : "lesson";
	const sec = view.section;
	const secView = track.data?.chapters.flatMap((c) => c.sections).find((s) => s.id === sec?.key);
	const label = secView ? sectionLabel(secView) : (sec?.title ?? view.title);
	const tally = checkTally(view.items);
	const sets = todayData.sets;
	const nextKey = sets.current === "main" ? "learn" : sets.current === "cooldown" ? "practise" : null;
	const next: NextSetKind | null = nextKey;
	const workoutDone = sets.current === null && sets.sets.length > 0;
	const words = setCompleteWords({
		role,
		problem: sec?.kind === "problem",
		label,
		today: todayData.today,
		nextReviewOn: secView?.review?.dueOn ?? null,
		checks: tally.checks,
		rightFirst: tally.rightFirst,
		firstEver: role === "lesson" && todayData.courses.reduce((n, c) => n + c.done, 0) <= 1,
		workoutDone,
	});
	const buttons = setCompleteButtons({ next, workoutDone });
	const [lead, ...rest] = words.sentences;
	const takeaway = secView?.takeaway;
	const shown = problem ?? localProblem;

	const onMain = async () => {
		setLocalProblem(null);
		if (buttons.mainGoes === "today" || !todayData.workout) return goToday();
		const w = todayData.workout;
		try {
			if (nextKey === "learn" && w.main) await start("next", { purpose: "lesson", trackId: w.main.courseId, sectionKey: w.main.section.id }, 2);
			else if (nextKey === "practise" && w.cooldown) await start("next", { purpose: "workout", trackId: w.cooldown.courseId, sectionKey: w.cooldown.section.id }, 3);
			else goToday();
		} catch (err) {
			setLocalProblem(problemFrom(err));
		}
	};

	return (
		<View style={{ flex: 1, backgroundColor: colors.background }}>
			<Stack.Screen options={{ presentation: "modal", headerShown: false, gestureEnabled: true }} />
			<ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: "center", padding: 16, paddingTop: Platform.OS === "ios" ? 24 : insets.top + 16, paddingBottom: insets.bottom + 16 }}>
				<View style={{ width: "100%", maxWidth: 480, alignSelf: "center" }}>
				<StageFrame padding={20}>
					<View style={{ alignItems: "center", paddingTop: 8 }}>
						<View>
							<Equipment kind={pieceFor(role, sec?.kind === "problem")} size={120} />
							<View style={{ position: "absolute", right: -10, top: 4, width: 32, height: 32, borderRadius: 16, backgroundColor: colors.success, alignItems: "center", justifyContent: "center" }}>
								<Check size={20} color="#ffffff" strokeWidth={3} />
							</View>
						</View>
					</View>
					<View style={{ gap: 8, alignItems: "center" }}>
						<Text variant="display" accessibilityRole="header" style={{ textAlign: "center" }}>
							{words.title}
						</Text>
						<Text variant="body" style={{ textAlign: "center" }}>
							{lead}
						</Text>
						{rest.map((s) => (
							<Text key={s} variant="muted" style={{ textAlign: "center" }}>
								{s}
							</Text>
						))}
					</View>
					{takeaway ? (
						<View style={{ backgroundColor: colors.secondary, borderRadius: radii[3], padding: 14, gap: 4 }}>
							<Text variant="small" tone="muted">
								Your takeaway
							</Text>
							<Text variant="prose">{takeaway}</Text>
						</View>
					) : null}
					<View style={{ flexDirection: "row", justifyContent: "space-between" }}>
						{todayData.week.map((d) => (
							<View key={d.day} style={{ alignItems: "center", flex: 1 }}>
								<Equipment kind={d.studied || d.isToday ? "kettlebell-cobalt" : "kettlebell-ghost"} size={36} />
								<Text variant="small" style={{ fontWeight: d.isToday ? "700" : "400", color: d.isToday ? colors.foreground : colors.mutedForeground }}>
									{d.letter}
								</Text>
							</View>
						))}
					</View>
					<Text variant="muted" style={{ textAlign: "center" }}>
						{streakSentence(todayData.streak)}
					</Text>
					{shown ? shown.notice ? <BudgetNotice notice={shown.notice} /> : (
						<Text variant="body" tone="destructive" style={{ textAlign: "center" }} accessibilityRole="alert">
							{shown.message}
						</Text>
					) : null}
					<View style={{ gap: 8 }}>
						<Button title={buttons.main} size="lg" full loading={busy === "next"} onPress={() => void onMain()} />
						<Button title={buttons.stay} variant="ghost" size="lg" full onPress={() => router.back()} />
					</View>
				</StageFrame>
				</View>
			</ScrollView>
		</View>
	);
}
