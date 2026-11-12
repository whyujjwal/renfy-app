import { useEffect, useState } from "react";
import { Share, View } from "react-native";
import { useRouter } from "expo-router";
import { useMutation } from "@tanstack/react-query";
import { useEndpoint, useMutate } from "@renfy/client/react";
import type { WeekReview } from "@renfy/core/week-review";
import { Button, Card, EmptyState, Input, ProgressBar, Row, Screen, Stage, Text } from "@/components/ui";
import { SectionTitle } from "@/components/settings/parts";
import { QueryGate } from "@/components/tracks/QueryGate";
import { mobileRoute } from "@/components/tracks/logic";
import { goalLine, reflectionChanged, weekAsText, weekOf } from "@/components/week/logic";
import { useTheme } from "@/lib/theme";

function WeekBody({ w, go }: { w: WeekReview; go: (of: string | undefined) => void }) {
	const router = useRouter();
	const { colors } = useTheme();
	const [text, setText] = useState(w.reflection);
	const [error, setError] = useState<string | null>(null);
	const [savedNote, setSavedNote] = useState(false);
	const save = useMutation(useMutate("saveReflection", { invalidates: ["week"] }));
	useEffect(() => {
		setText(w.reflection);
		setSavedNote(false);
	}, [w.weekStart, w.reflection]);

	async function saveIt() {
		setError(null);
		try {
			await save.mutateAsync({ body: { week: w.weekStart, text: text.trim() } });
			setSavedNote(true);
		} catch {
			setError("That did not save. Try again.");
		}
	}

	return (
		<>
			<View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
				<Button title="Earlier" size="sm" variant="secondary" onPress={() => go(weekOf(w.prevHref))} />
				<Text variant="small" style={{ fontWeight: "600", textAlign: "center", flex: 1 }}>
					{w.isCurrent ? "This week" : w.range}
				</Text>
				<Button title="Later" size="sm" variant="secondary" disabled={!w.nextHref} onPress={() => go(weekOf(w.nextHref))} />
			</View>
			<Stage eyebrow={w.range} title="This week in review" body={w.summary} />

			<Card style={{ gap: 10 }}>
				<Text variant="heading">The seven days</Text>
				<View style={{ flexDirection: "row", justifyContent: "space-between" }}>
					{w.days.map((d) => (
						<View key={d.day} style={{ alignItems: "center", gap: 6, flex: 1 }} accessible accessibilityLabel={`${d.label}${d.studied ? ", studied" : ""}`}>
							<View
								style={{
									width: 32,
									height: 32,
									borderRadius: 16,
									backgroundColor: d.studied ? colors.primary : colors.secondary,
									borderWidth: d.isToday ? 2 : 0,
									borderColor: colors.primary,
									opacity: d.future ? 0.4 : 1,
								}}
							/>
							<Text variant="mono">{d.letter}</Text>
						</View>
					))}
				</View>
				<ProgressBar value={w.goalPct / 100} />
				<Text variant="muted">{goalLine(w)}</Text>
			</Card>

			{w.empty ? (
				<EmptyState picture="book" title="Nothing this week" body="No study yet in this week. Finish a section or log something you did, and it will show here." action="Go to today" onAction={() => router.push("/")} />
			) : (
				<>
					{w.groups.length > 0 ? (
						<>
							<SectionTitle>What you finished</SectionTitle>
							{w.groups.map((g, gi) => (
								<Card key={`${g.trackTitle}-${gi}`} style={{ gap: 4 }}>
									<Text variant="body" style={{ fontWeight: "600" }}>
										{g.trackTitle ?? "Other study"}
									</Text>
									{g.items.map((it, i) => (
										<Row key={i} title={it.title} detail={[it.label, it.minutes ? `${it.minutes} min` : ""].filter(Boolean).join(", ")} last={i === g.items.length - 1} onPress={g.href ? () => router.push(mobileRoute(g.href!) as never) : undefined} />
									))}
								</Card>
							))}
						</>
					) : null}
					{w.takeaways.length > 0 ? (
						<>
							<SectionTitle>What you wrote down</SectionTitle>
							<Card style={{ gap: 10 }}>
								{w.takeaways.map((t) => (
									<Text key={t.id} variant="body">
										{t.text}
									</Text>
								))}
							</Card>
						</>
					) : null}
					{w.showSlipping && w.slipping.length > 0 ? (
						<>
							<SectionTitle>What is slipping</SectionTitle>
							{w.slipping.map((s, i) => (
								<Card key={i} style={{ gap: 8 }}>
									<Text variant="body">{s.text}</Text>
									<Button title={s.action} size="sm" variant="secondary" onPress={() => router.push(mobileRoute(s.href) as never)} />
								</Card>
							))}
						</>
					) : null}
				</>
			)}

			<SectionTitle>Reflection</SectionTitle>
			<Input label="What worked, and what will you change next week?" value={text} onChangeText={(t) => { setText(t); setSavedNote(false); }} multiline maxLength={2000} />
			<View style={{ flexDirection: "row", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
				<Button title="Save" loading={save.isPending} disabled={!reflectionChanged(w.reflection, text)} onPress={saveIt} />
				<Button title="Share as text" variant="secondary" onPress={() => void Share.share({ message: weekAsText({ ...w, reflection: text }) }).catch(() => undefined)} />
				{savedNote ? <Text variant="small" tone="success">Saved</Text> : null}
			</View>
			{error ? (
				<Text variant="small" tone="destructive" accessibilityRole="alert">
					{error}
				</Text>
			) : null}
		</>
	);
}

export default function WeekScreen() {
	const [of, setOf] = useState<string | undefined>(undefined);
	const query = useEndpoint("week", { query: of ? { of } : {} });
	return (
		<Screen back title="This week">
			<QueryGate query={query}>{(w) => <WeekBody w={w} go={setOf} />}</QueryGate>
		</Screen>
	);
}
