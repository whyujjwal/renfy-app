import { Pressable, View } from "react-native";
import { useRouter } from "expo-router";
import { ChevronRight } from "lucide-react-native";
import { sectionLabel } from "@renfy/core/course";
import { sessionNeeds, type TodayItem } from "@renfy/core/today";
import { streakSentence, weekSentence } from "@renfy/core/progress";
import type { PublicBudget } from "@renfy/core/budget";
import { trackColors, trackColor } from "@renfy/tokens";
import { Card, Equipment, ProgressBar, Text, TutoringMeter } from "@/components/ui";
import { useTheme } from "@/lib/theme";
import type { TodayData } from "./SetPanels";
import { timeAgo, trackPicture, weekLine } from "./words";

export function Heading({ children, action }: { children: string; action?: { label: string; onPress: () => void } }) {
	return (
		<View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 40 }}>
			<Text variant="heading" accessibilityRole="header">
				{children}
			</Text>
			{action ? (
				<Pressable accessibilityRole="link" onPress={action.onPress} style={{ minHeight: 44, justifyContent: "center", paddingLeft: 12 }}>
					<Text variant="small" tone="primary" style={{ fontWeight: "600" }}>
						{action.label}
					</Text>
				</Pressable>
			) : null}
		</View>
	);
}

/** The last seven days: a kettlebell for each day studied, a ghost for the rest. */
export function WeekSection({ today, budget }: { today: TodayData; budget: PublicBudget | undefined }) {
	const { colors } = useTheme();
	const goalPct = today.goalMinutes === 0 ? 0 : Math.min(1, today.weekMinutes / today.goalMinutes);
	return (
		<View style={{ gap: 10 }}>
			<Heading>This week</Heading>
			<View style={{ flexDirection: "row", justifyContent: "space-between" }} accessibilityLabel="The last seven days">
				{today.week.map((d) => (
					<View key={d.day} style={{ alignItems: "center", flex: 1 }} accessibilityLabel={`${d.day}, ${d.studied ? "studied" : "no study"}`}>
						<Equipment kind={d.studied ? "kettlebell-cobalt" : "kettlebell-ghost"} size={42} />
						<Text variant="small" style={{ fontWeight: d.isToday ? "700" : "400", color: d.isToday ? colors.foreground : colors.mutedForeground }}>
							{d.letter}
						</Text>
					</View>
				))}
			</View>
			<Text variant="body" style={{ fontWeight: "600" }}>
				{weekSentence({ days: today.streak.lastSevenDays, minutes: today.weekMinutes, goalHours: today.goalMinutes / 60 })}
			</Text>
			<ProgressBar value={goalPct} height={8} />
			<Text variant="muted">{weekLine(today.streak)}</Text>
			{budget ? <TutoringMeter budget={budget} /> : null}
		</View>
	);
}

export function TracksSection({ today }: { today: TodayData }) {
	const router = useRouter();
	const { scheme } = useTheme();
	return (
		<View style={{ gap: 4 }}>
			<Heading action={{ label: "All tracks", onPress: () => router.push("/tracks") }}>Your tracks</Heading>
			{today.courses.length === 0 ? (
				<Text variant="muted">None yet. Add one and it shows up here.</Text>
			) : (
				today.courses.map((c) => {
					const pct = c.total === 0 ? 0 : c.done / c.total;
					return (
						<Pressable
							key={c.id}
							accessibilityRole="button"
							onPress={() => router.push({ pathname: "/track/[id]", params: { id: c.id } })}
							style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 64, paddingVertical: 6, opacity: pressed ? 0.7 : 1 })}
						>
							<Equipment kind={trackPicture(c)} size={52} />
							<View style={{ flex: 1, gap: 4 }}>
								<View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}>
									<Text variant="body" style={{ fontWeight: "600", flex: 1 }} numberOfLines={2}>
										{c.title}
									</Text>
									<Text variant="small" tone="muted">
										{c.done} of {c.total}
									</Text>
								</View>
								<ProgressBar value={pct} color={trackColors[trackColor(c.id)].fill[scheme]} />
								<Text variant="small" tone="muted" numberOfLines={1}>
									{c.total > 0 && c.done >= c.total ? "Finished" : c.nextTitle ? `Next: ${c.nextTitle}` : "Nothing planned yet"}
								</Text>
							</View>
						</Pressable>
					);
				})
			)}
		</View>
	);
}

function SessionRow({ item, onPress, picture }: { item: TodayItem; onPress: () => void; picture: boolean }) {
	const needs = sessionNeeds(item);
	return (
		<Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56, paddingVertical: 6, opacity: pressed ? 0.7 : 1 })}>
			<Equipment kind={item.kind === "practice" ? "dumbbell" : "book"} size={picture ? 48 : 36} />
			<View style={{ flex: 1 }}>
				<Text variant="body" style={{ fontWeight: "600" }} numberOfLines={1}>
					{item.section ? sectionLabel(item.section) : item.title}
				</Text>
				<Text variant="small" tone="muted" numberOfLines={1}>
					{needs || `${item.kind === "practice" ? "Practice" : "Lesson"}, ${timeAgo(item.updatedAt)}${item.courseTitle ? `, ${item.courseTitle}` : ""}`}
				</Text>
			</View>
			<ChevronRight size={18} color="#8a8d99" />
		</Pressable>
	);
}

export function RecentSection({ today, skipId, onOpen }: { today: TodayData; skipId: string | undefined; onOpen: (id: string) => void }) {
	const pickUp = today.continueSession && today.continueSession.id !== skipId ? today.continueSession : null;
	return (
		<View style={{ gap: 4 }}>
			<Heading>{pickUp ? "Pick up where you left off" : "Recent"}</Heading>
			{pickUp ? (
				<Card style={{ paddingVertical: 6, paddingHorizontal: 12 }}>
					<SessionRow item={pickUp} picture onPress={() => onOpen(pickUp.id)} />
				</Card>
			) : null}
			{today.recent.length === 0 && !pickUp ? <Text variant="muted">Your earlier sessions will show up here.</Text> : null}
			{today.recent.map((s) => (
				<SessionRow key={s.id} item={s} picture={false} onPress={() => onOpen(s.id)} />
			))}
		</View>
	);
}

export { streakSentence };
