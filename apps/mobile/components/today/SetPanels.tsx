import type { ReactNode } from "react";
import { Linking, Pressable, View } from "react-native";
import { Check } from "lucide-react-native";
import { sectionLabel, type CourseSectionView } from "@renfy/core/course";
import type { SetKey, TodaySet } from "@renfy/core/today-sets";
import type { ResOf } from "@renfy/core/contract";
import { Button, Equipment, Text } from "@/components/ui";
import { useTheme } from "@/lib/theme";
import { setNumber, setStateLabel } from "./words";
import { TakeawayField } from "./Sheets";

export type TodayData = ResOf<"today">;
type SectionAction = (courseId: string, s: CourseSectionView) => void;

/** The three pieces of equipment, each a large tap target. */
export function Rack({ sets, selected, onSelect }: { sets: TodaySet[]; selected: SetKey | null; onSelect: (k: SetKey) => void }) {
	const { colors, radii } = useTheme();
	return (
		<View style={{ flexDirection: "row", gap: 8 }}>
			{sets.map((s) => {
				const on = s.key === selected;
				return (
					<Pressable
						key={s.key}
						accessibilityRole="button"
						accessibilityState={{ selected: on }}
						accessibilityLabel={`${s.title}. ${s.line}`}
						onPress={() => onSelect(s.key)}
						style={{
							flex: 1,
							minHeight: 132,
							borderRadius: radii[3],
							backgroundColor: colors.card,
							borderWidth: on ? 2 : 1,
							borderColor: on ? colors.primary : colors.border,
							paddingVertical: 10,
							paddingHorizontal: 6,
							alignItems: "center",
							justifyContent: "space-between",
							opacity: s.state === "rest" && !on ? 0.7 : 1,
						}}
					>
						<Equipment kind={s.equipment} size={64} />
						<View style={{ alignItems: "center", gap: 2 }}>
							<Text variant="small" style={{ fontWeight: "700" }}>
								{s.title}
							</Text>
							<View style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
								{s.state === "done" ? <Check size={12} color={colors.success} strokeWidth={3} /> : null}
								<Text variant="small" tone={s.state === "done" ? "success" : s.state === "now" ? "primary" : "muted"} style={{ fontWeight: s.state === "now" ? "700" : "400" }}>
									{setStateLabel(s.state)}
								</Text>
							</View>
						</View>
					</Pressable>
				);
			})}
		</View>
	);
}

function SetChip({ n, label }: { n: number; label: string }) {
	const { colors } = useTheme();
	return (
		<View style={{ alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 999, borderWidth: 1, borderColor: colors.stageLine, backgroundColor: colors.card, paddingHorizontal: 12, paddingVertical: 6 }}>
			<View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.primary }} />
			<Text variant="small" style={{ fontWeight: "600" }}>
				Set {n} of 3, {label}
			</Text>
		</View>
	);
}

function Panel({ n, label, title, children }: { n: number; label: string; title: string; children?: ReactNode }) {
	return (
		<View style={{ gap: 8 }}>
			<SetChip n={n} label={label} />
			<Text variant="title" accessibilityRole="header">
				{title}
			</Text>
			{children}
		</View>
	);
}

function minutesText(m: number): string {
	return `${m} ${m === 1 ? "minute" : "minutes"}`;
}

export function WarmupPanel({ today, busy, onReview }: { today: TodayData; busy: (s: CourseSectionView) => boolean; onReview: SectionAction }) {
	const { warmup, courses } = today.workout;
	if (warmup.items.length === 0) {
		return (
			<Panel n={1} label="Warm up" title={warmup.done ? "Warm up done" : today.study.reviews ? "Nothing to review today" : "Reviews are off"}>
				<Text variant="muted">
					{!today.study.reviews ? "You can turn them on in Settings, under Study." : warmup.done ? "Done for today." : "Finished sections come back after a day, three days, a week and later."}
				</Text>
			</Panel>
		);
	}
	return (
		<Panel n={1} label="Warm up" title="Bring back what you finished">
			<Text variant="muted">
				A few minutes on each, before it fades.
				{warmup.more > 0 ? ` ${warmup.more} more can wait for another day.` : ""}
			</Text>
			<View style={{ gap: 8, marginTop: 4 }}>
				{warmup.items.map(({ courseId, section }, i) => (
					<ReviewRow key={`${courseId}:${section.id}`} title={`Review ${sectionLabel(section)}`} detail={courses[courseId]?.title ?? ""} primary={i === 0} busy={busy(section)} onPress={() => onReview(courseId, section)} />
				))}
			</View>
		</Panel>
	);
}

function ReviewRow({ title, detail, primary, busy, onPress }: { title: string; detail: string; primary: boolean; busy: boolean; onPress: () => void }) {
	const { colors, radii } = useTheme();
	return (
		<View style={{ borderRadius: radii[3], borderWidth: 1, borderColor: colors.stageLine, backgroundColor: colors.card, padding: 12, gap: 10 }}>
			<View style={{ gap: 2 }}>
				<Text variant="body" style={{ fontWeight: "600" }} numberOfLines={2}>
					{title}
				</Text>
				{detail ? (
					<Text variant="muted" numberOfLines={1}>
						{detail}
					</Text>
				) : null}
			</View>
			<Button title={busy ? "Starting" : "Start review"} size="sm" variant={primary ? "default" : "secondary"} loading={busy} onPress={onPress} />
		</View>
	);
}

export function MainPanel({
	today,
	busy,
	onStart,
	onContinue,
	onMarkDone,
	takeawayFor,
	onSaveDone,
	onAddTrack,
}: {
	today: TodayData;
	busy: (s: CourseSectionView) => boolean;
	onStart: SectionAction;
	onContinue: (chatId: string) => void;
	onMarkDone: SectionAction;
	takeawayFor: string | null;
	onSaveDone: (courseId: string, s: CourseSectionView, takeaway: string) => void;
	onAddTrack: () => void;
}) {
	const main = today.workout.main;
	if (!main) {
		return (
			<Panel n={2} label="Learn" title="Learn something new">
				<Text variant="muted">You have finished every track you are on. Add another when you are ready.</Text>
				<Button title="Add a track" size="lg" onPress={onAddTrack} style={{ marginTop: 6 }} />
			</Panel>
		);
	}
	const problem = main.kind === "problem";
	const origin = today.workout.courses[main.courseId]?.origin;
	const open = main.section.sessions[0];
	const isBusy = busy(main.section);
	const details = [
		main.courseTitle + ".",
		`About ${minutesText(main.minutes)}.`,
		main.finishedToday ? `You finished "${main.finishedToday}" today, so this one is a bonus.` : open ? (problem ? "You have a session open on it." : "You have a lesson open on it.") : "",
	]
		.filter(Boolean)
		.join(" ");
	return (
		<Panel n={2} label={problem ? "Solve" : "Learn"} title={problem ? main.section.title : sectionLabel(main.section)}>
			<Text variant="muted">{details}</Text>
			{problem && main.section.difficulty ? (
				<Text variant="small" style={{ fontWeight: "600" }}>
					{main.section.difficulty === "easy" ? "Easy" : main.section.difficulty === "medium" ? "Medium" : "Hard"}
				</Text>
			) : null}
			{takeawayFor === main.section.id ? (
				<TakeawayField busy={isBusy} onSave={(t) => onSaveDone(main.courseId, main.section, t)} onSkip={() => onSaveDone(main.courseId, main.section, "")} />
			) : (
				<View style={{ gap: 8, marginTop: 4 }}>
					{open ? (
						<Button title={problem ? "Continue" : "Continue lesson"} size="lg" full onPress={() => onContinue(open.id)} />
					) : (
						<Button title={problem ? "Solve with the tutor" : "Start lesson"} size="lg" full loading={isBusy} onPress={() => onStart(main.courseId, main.section)} />
					)}
					<View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
						{problem && main.section.url ? <Button title="Open problem" variant="secondary" onPress={() => void Linking.openURL(main.section.url!)} /> : null}
						<Button title={problem ? "Mark as solved" : origin === "designed" ? "Mark as done" : "Mark as read"} variant="secondary" disabled={isBusy} onPress={() => onMarkDone(main.courseId, main.section)} />
					</View>
				</View>
			)}
			{problem && main.more.length > 0 ? (
				<View style={{ gap: 4, marginTop: 6 }}>
					<Text variant="muted">Then, if you have time:</Text>
					{main.more.map((p) => (
						<Text key={p.id} variant="body" style={{ fontWeight: "600" }} numberOfLines={2}>
							{p.title}
						</Text>
					))}
				</View>
			) : null}
		</Panel>
	);
}

export function PractisePanel({ today, busy, onPractice }: { today: TodayData; busy: (s: CourseSectionView) => boolean; onPractice: SectionAction }) {
	const cool = today.workout.cooldown;
	if (!cool) {
		return (
			<Panel n={3} label="Practise" title="Practice comes after a lesson">
				<Text variant="muted">After your first lesson, Renfy gives you problems on it here.</Text>
			</Panel>
		);
	}
	const isBusy = busy(cool.section);
	return (
		<Panel n={3} label="Practise" title={`${cool.section.kind === "problem" ? "Two or three variations of" : "Three problems on"} ${sectionLabel(cool.section)}`}>
			<Text variant="muted">About {minutesText(cool.minutes)}. Thinking it through is what makes it stick.</Text>
			<Button title={cool.done ? "Practise again" : "Start practice"} size="lg" full loading={isBusy} onPress={() => onPractice(cool.courseId, cool.section)} style={{ marginTop: 6 }} />
		</Panel>
	);
}

export { setNumber };
