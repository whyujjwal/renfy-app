import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, View } from "react-native";
import { useRouter } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Plus } from "lucide-react-native";
import { useApi, useEndpoint } from "@renfy/client/react";
import type { PublicBudget } from "@renfy/core/budget";
import type { CourseSectionView } from "@renfy/core/course";
import { sectionLabel } from "@renfy/core/course";
import { defaultSet, type SetKey } from "@renfy/core/today-sets";
import { streakSentence } from "@renfy/core/progress";
import { recallLine } from "@renfy/core/recall";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BudgetNotice, Button, Equipment, Text } from "@/components/ui";
import { useTheme } from "@/lib/theme";
import { tick } from "./haptics";
import { COLUMN } from "./layout";
import { LogSheet, SureSheet } from "./Sheets";
import { MainPanel, PractisePanel, Rack, WarmupPanel, type TodayData } from "./SetPanels";
import { RecentSection, TracksSection, WeekSection } from "./Sections";
import { StageFrame } from "./StageFrame";
import { problemFrom, takeChatForToday, useStartChat, type StartProblem } from "./start";
import { greetingLine, setNumber, workoutLine } from "./words";

export function TodayScreen() {
	const { colors } = useTheme();
	const insets = useSafeAreaInsets();
	const router = useRouter();
	const today = useEndpoint("today");
	const me = useEndpoint("me");
	const [refreshing, setRefreshing] = useState(false);

	// A learner who has just finished the welcome lands here, then goes straight into their first lesson.
	useEffect(() => {
		const chatId = takeChatForToday();
		if (chatId) router.push({ pathname: "/chat/[id]", params: { id: chatId, set: "2" } });
	}, [router]);

	const refresh = useCallback(async () => {
		setRefreshing(true);
		try {
			await Promise.all([today.refetch(), me.refetch()]);
		} finally {
			setRefreshing(false);
		}
	}, [today, me]);

	const frame = { flex: 1, backgroundColor: colors.background } as const;
	if (today.isLoading) {
		return (
			<View style={[frame, { alignItems: "center", justifyContent: "center" }]}>
				<ActivityIndicator color={colors.primary} />
			</View>
		);
	}
	if (today.isError || !today.data) {
		return (
			<View style={[frame, { alignItems: "center", justifyContent: "center", gap: 12, padding: 24 }]}>
				<Text variant="heading">Today did not load</Text>
				<Text variant="muted" style={{ textAlign: "center" }}>
					Check your connection and try again.
				</Text>
				<Button title="Try again" onPress={() => void today.refetch()} />
			</View>
		);
	}
	return (
		<ScrollView
			style={frame}
			contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: 32, paddingHorizontal: 16 }}
			refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={colors.primary} />}
			keyboardShouldPersistTaps="handled"
		>
			<View style={[COLUMN, { gap: 24 }]}>
				<TodayBody today={today.data} name={me.data?.user.name ?? ""} budget={me.data?.budget} />
			</View>
		</ScrollView>
	);
}

function TodayBody({ today, name, budget }: { today: TodayData; name: string; budget: PublicBudget | undefined }) {
	const router = useRouter();
	const api = useApi();
	const qc = useQueryClient();
	const { start, open, busy, problem } = useStartChat();
	const [picked, setPicked] = useState<SetKey | null>(null);
	const [takeawayFor, setTakeawayFor] = useState<string | null>(null);
	const [sureFor, setSureFor] = useState<{ courseId: string; section: CourseSectionView } | null>(null);
	const [logOpen, setLogOpen] = useState(false);
	const [saving, setSaving] = useState<string | null>(null);
	const [saveProblem, setSaveProblem] = useState<StartProblem | null>(null);

	const sets = today.sets;
	const selected: SetKey | null = takeawayFor !== null ? "main" : (picked ?? defaultSet(sets));
	const isBusy = (s: CourseSectionView) => busy === s.id || saving === s.id;
	const shown = problem ?? saveProblem;

	const saveDone = async (courseId: string, s: CourseSectionView, takeaway: string) => {
		setSaving(s.id);
		setSaveProblem(null);
		try {
			await api.call("updateSection", { params: { id: courseId, key: s.id }, body: { done: true, ...(takeaway ? { takeaway } : {}) } });
			tick();
			setTakeawayFor(null);
			await Promise.all(["today", "tracks", "track", "progress", "notebook", "recall", "week"].map((k) => qc.invalidateQueries({ queryKey: [k] })));
		} catch (err) {
			setSaveProblem(problemFrom(err));
		} finally {
			setSaving(null);
		}
	};

	const pieceLine = sets.allDone ? `Done for today. ${streakSentence(today.streak)}` : workoutLine(today.workout.minutes);
	const hour = new Date().getHours();
	const dateLine = greetingLine(name.split(" ")[0] ?? "", hour, today.dateLabel);

	return (
		<>
			{sets.sets.length === 0 ? (
				<StageFrame padding={20}>
					<Text variant="small" tone="muted">
						{dateLine}
					</Text>
					<Text variant="display" accessibilityRole="header">
						Your daily workout
					</Text>
					<Text variant="muted">Add a track to get your first workout. Renfy plans it and gives you a short session each day.</Text>
					<View style={{ flexDirection: "row", justifyContent: "center", alignItems: "flex-end", gap: 6 }}>
						<Equipment kind="cards" size={84} />
						<Equipment kind="book" size={116} />
						<Equipment kind="dumbbell" size={84} />
					</View>
					<Button title="Add a track" size="lg" full onPress={() => router.push("/tracks/add")} />
				</StageFrame>
			) : (
				<StageFrame>
					<View style={{ gap: 4 }}>
						<Text variant="small" tone="muted">
							{dateLine}
						</Text>
						<Text variant="display" accessibilityRole="header">
							Today's workout
						</Text>
						<Text variant="muted">{pieceLine}</Text>
					</View>
					<Rack sets={sets.sets} selected={selected} onSelect={setPicked} />
					<View style={{ marginTop: 4 }}>
						{selected === "warmup" ? (
							<WarmupPanel today={today} busy={isBusy} onReview={(courseId, section) => setSureFor({ courseId, section })} />
						) : selected === "cooldown" ? (
							<PractisePanel today={today} busy={isBusy} onPractice={(courseId, s) => void start(s.id, { purpose: "workout", trackId: courseId, sectionKey: s.id }, setNumber("cooldown"))} />
						) : (
							<MainPanel
								today={today}
								busy={isBusy}
								onStart={(courseId, s) => void start(s.id, { purpose: "lesson", trackId: courseId, sectionKey: s.id }, setNumber("main"))}
								onContinue={(id) => open(id, setNumber("main"))}
								onMarkDone={(_c, s) => setTakeawayFor(s.id)}
								takeawayFor={takeawayFor}
								onSaveDone={(c, s, t) => void saveDone(c, s, t)}
								onAddTrack={() => router.push("/tracks/add")}
							/>
						)}
					</View>
				</StageFrame>
			)}

			{shown ? (
				shown.notice ? (
					<BudgetNotice notice={shown.notice} />
				) : (
					<Text variant="body" tone="destructive" accessibilityRole="alert">
						{shown.message}
					</Text>
				)
			) : null}

			{today.recallDue ? <RecallEntry due={today.recallDue} /> : null}
			<SessionsEntry />

			<Pressable
				accessibilityRole="button"
				onPress={() => setLogOpen(true)}
				style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44, opacity: pressed ? 0.7 : 1 })}
			>
				<Plus size={18} color="#2f5bff" />
				<Text variant="body" tone="primary" style={{ fontWeight: "600" }}>
					Log learning
				</Text>
			</Pressable>

			<WeekSection today={today} budget={budget} />
			<TracksSection today={today} />
			<RecentSection today={today} skipId={today.workout.main?.section.sessions[0]?.id} onOpen={(id) => open(id)} />

			<SureSheet
				visible={sureFor !== null}
				title={sureFor ? sectionLabel(sureFor.section) : ""}
				onClose={() => setSureFor(null)}
				onPick={(sure) => {
					const ask = sureFor;
					setSureFor(null);
					if (ask) void start(ask.section.id, { purpose: "review", trackId: ask.courseId, sectionKey: ask.section.id, ...(sure ? { sure } : {}) }, setNumber("warmup"));
				}}
			/>
			<LogSheet visible={logOpen} onClose={() => setLogOpen(false)} />
		</>
	);
}

/** The way into free sessions and the list of every session, as the sidebar's Sessions block is on the web. */
function SessionsEntry() {
	const router = useRouter();
	const { colors, radii } = useTheme();
	return (
		<Pressable
			accessibilityRole="button"
			onPress={() => router.push("/sessions")}
			style={({ pressed }) => ({
				flexDirection: "row",
				alignItems: "center",
				justifyContent: "space-between",
				gap: 12,
				minHeight: 56,
				paddingHorizontal: 16,
				paddingVertical: 10,
				borderRadius: radii[2],
				borderWidth: 1,
				borderColor: colors.border,
				backgroundColor: colors.card,
				opacity: pressed ? 0.7 : 1,
			})}
		>
			<Text variant="body" style={{ flex: 1 }}>
				Sessions: start one on anything, or pick up an earlier one
			</Text>
			<ArrowRight size={20} color={colors.mutedForeground} />
		</Pressable>
	);
}

/** A quiet way into Recall when takeaways are due: no tutor, about two minutes. */
function RecallEntry({ due }: { due: number }) {
	const router = useRouter();
	const { colors, radii } = useTheme();
	return (
		<Pressable
			accessibilityRole="button"
			onPress={() => router.push("/recall")}
			style={({ pressed }) => ({
				flexDirection: "row",
				alignItems: "center",
				justifyContent: "space-between",
				gap: 12,
				minHeight: 56,
				paddingHorizontal: 16,
				paddingVertical: 10,
				borderRadius: radii[2],
				borderWidth: 1,
				borderColor: colors.border,
				backgroundColor: colors.card,
				opacity: pressed ? 0.7 : 1,
			})}
		>
			<Text variant="body" style={{ flex: 1 }}>
				{recallLine(due)}
			</Text>
			<View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
				<Text variant="small" tone="primary" style={{ fontWeight: "700" }}>
					Recall
				</Text>
				<ArrowRight size={16} color={colors.primary} />
			</View>
		</Pressable>
	);
}
