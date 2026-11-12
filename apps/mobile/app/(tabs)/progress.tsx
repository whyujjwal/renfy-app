import { useState } from "react";
import { View } from "react-native";
import { useRouter } from "expo-router";
import { useMutation } from "@tanstack/react-query";
import { useEndpoint, useMutate } from "@renfy/client/react";
import { Button, Card, EmptyState, Equipment, Input, ProgressBar, Row, Screen, Stage, Text } from "@/components/ui";
import { Chip, ChipRow, ConfirmSheet, SectionTitle, SwitchRow } from "@/components/settings/parts";
import { QueryGate } from "@/components/tracks/QueryGate";
import { mobileRoute, trackLook } from "@/components/tracks/logic";
import { Calendar } from "@/components/progress/Calendar";
import { LOG_KINDS, gridColumns, logBody, sentences, streakLine, visibleTimeline, weekLine } from "@/components/progress/logic";
import { useTheme } from "@/lib/theme";

const REFRESH: ("progress" | "week" | "notebook" | "today" | "recall" | "profile")[] = ["progress", "week", "notebook", "today", "recall", "profile"];

function LogSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
	const [kind, setKind] = useState("read");
	const [what, setWhat] = useState("");
	const [minutes, setMinutes] = useState("");
	const [takeaway, setTakeaway] = useState("");
	const [error, setError] = useState<string | null>(null);
	const add = useMutation(useMutate("addLog", { invalidates: REFRESH }));

	async function save() {
		const r = logBody({ kind, what, minutes, takeaway });
		if (!r.ok) {
			setError(r.error);
			return;
		}
		setError(null);
		try {
			await add.mutateAsync({ body: r.body });
			setWhat("");
			setMinutes("");
			setTakeaway("");
			onClose();
		} catch {
			setError("That did not save. Try again.");
		}
	}
	return (
		<ConfirmSheet visible={visible} title="Log learning" body="Something you did away from Renfy: a chapter, a video, a project." confirmLabel="Save" busy={add.isPending} error={error} onClose={onClose} onConfirm={save}>
			<ChipRow>
				{LOG_KINDS.map((k) => (
					<Chip key={k.value} label={k.label} selected={kind === k.value} onPress={() => setKind(k.value)} />
				))}
			</ChipRow>
			<Input label="What did you do?" value={what} onChangeText={setWhat} maxLength={200} />
			<Input label="Minutes (optional)" value={minutes} onChangeText={setMinutes} keyboardType="number-pad" maxLength={3} />
			<Input label="Takeaway (optional)" value={takeaway} onChangeText={setTakeaway} maxLength={500} />
		</ConfirmSheet>
	);
}

export default function ProgressScreen() {
	const router = useRouter();
	const { scheme } = useTheme();
	const query = useEndpoint("progress");
	const [logOpen, setLogOpen] = useState(false);
	const [onlyTakeaways, setOnlyTakeaways] = useState(false);
	const [deleting, setDeleting] = useState<string | null>(null);
	const del = useMutation(useMutate("deleteLog", { invalidates: REFRESH }));

	return (
		<Screen tabs>
			<QueryGate query={query}>
				{(p) => (
					<>
						<Stage
							eyebrow="Progress"
							title="Showing up"
							body={streakLine(p.streak)}
							equipment={<Equipment kind="stopwatch" size={72} />}
							action={<Button title="Log learning" size="sm" variant="secondary" onPress={() => setLogOpen(true)} />}
						/>
						{p.empty ? (
							<EmptyState
								picture="stopwatch"
								title="Nothing here yet"
								body="Finish a lesson, or log something you did elsewhere, and your days will start to fill in."
								action="Go to today"
								onAction={() => router.push("/")}
							/>
						) : (
							<>
								<Card style={{ gap: 8 }}>
									<Text variant="heading">This week</Text>
									<ProgressBar value={p.week.goalMinutes ? p.week.minutes / p.week.goalMinutes : 0} />
									<Text variant="muted">{weekLine(p.week)}</Text>
									<Button title="This week in review" variant="secondary" size="sm" onPress={() => router.push("/week")} />
								</Card>

								{p.tracks.length > 0 ? (
									<Card style={{ gap: 4 }}>
										<Text variant="heading">Tracks</Text>
										{p.tracks.map((t, i) => (
											<Row
												key={t.summary.id}
												title={t.summary.title}
												detail={sentences([t.paceLine, t.estimateLine, t.nudge]) || `${t.summary.done} of ${t.summary.total} done`}
												left={<View style={{ width: 6, alignSelf: "stretch", borderRadius: 3, backgroundColor: trackLook(t.summary.id, scheme).fill }} />}
												last={i === p.tracks.length - 1}
												onPress={() => router.push(`/track/${t.summary.id}`)}
											/>
										))}
									</Card>
								) : null}

								<Card style={{ gap: 10 }}>
									<Text variant="heading">The last 26 weeks</Text>
									<Calendar weeks={gridColumns(p.calendar.weeks)} months={p.calendar.months} label="Calendar of days you studied over the last 26 weeks" />
								</Card>

								<SectionTitle>The last 30 days</SectionTitle>
								<SwitchRow label="Takeaways only" value={onlyTakeaways} onValueChange={setOnlyTakeaways} />
								{visibleTimeline(p.timeline, onlyTakeaways).length === 0 ? (
									<Text variant="muted">{onlyTakeaways ? "No takeaways in the last 30 days." : "Nothing in the last 30 days."}</Text>
								) : (
									visibleTimeline(p.timeline, onlyTakeaways).map((d) => (
										<Card key={d.day} style={{ gap: 6 }}>
											<Text variant="mono">{d.label}</Text>
											{d.items.map((it, i) => (
												<Row
													key={it.id}
													title={it.title}
													detail={[it.label, it.trackTitle, it.minutes ? `${it.minutes} min` : "", it.takeaway].filter(Boolean).join(", ")}
													last={i === d.items.length - 1}
													onPress={it.href ? () => router.push(mobileRoute(it.href!) as never) : undefined}
													right={it.logId ? <Button title="Delete" size="sm" variant="ghost" onPress={() => setDeleting(it.logId!)} /> : undefined}
												/>
											))}
										</Card>
									))
								)}
							</>
						)}
					</>
				)}
			</QueryGate>
			<LogSheet visible={logOpen} onClose={() => setLogOpen(false)} />
			<ConfirmSheet
				visible={deleting !== null}
				title="Delete this entry?"
				body="It will be removed from your progress. This cannot be undone."
				confirmLabel="Delete"
				destructive
				busy={del.isPending}
				onClose={() => setDeleting(null)}
				onConfirm={async () => {
					if (!deleting) return;
					try {
						await del.mutateAsync({ params: { id: deleting } });
					} finally {
						setDeleting(null);
					}
				}}
			/>
		</Screen>
	);
}
