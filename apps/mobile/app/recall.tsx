import { useState } from "react";
import { View } from "react-native";
import { useRouter } from "expo-router";
import { useMutation } from "@tanstack/react-query";
import { useEndpoint, useMutate } from "@renfy/client/react";
import type { Drill } from "@renfy/core/recall";
import { drillCurrent } from "@renfy/core/recall";
import { Button, Card, EmptyState, ProgressBar, Screen, Stage, Text } from "@/components/ui";
import { Equipment } from "@/components/ui";
import { QueryGate } from "@/components/tracks/QueryGate";
import { answer, begin, comesBackLine, finished, fraction, positionLine, summaryLine } from "@/components/recall/logic";

const REFRESH: ("recall" | "today" | "progress" | "week")[] = ["recall", "today", "progress", "week"];

function DrillView({ cards, onLeave }: { cards: Parameters<typeof begin>[0]; onLeave: () => void }) {
	const [drill, setDrill] = useState<Drill>(() => begin(cards));
	const [shown, setShown] = useState(false);
	const [saved, setSaved] = useState(0);
	const [error, setError] = useState<string | null>(null);
	const [closing, setClosing] = useState(false);
	const post = useMutation(useMutate("recallAnswer"));
	const finish = useMutation(useMutate("recallFinish", { invalidates: REFRESH }));
	const card = drillCurrent(drill);
	const done = finished(drill);

	async function respond(a: "had" | "not-yet") {
		const step = answer(drill, a);
		setError(null);
		setShown(false);
		setDrill(step.drill);
		if (step.save) {
			setSaved((n) => n + 1);
			try {
				await post.mutateAsync({ body: step.save });
			} catch {
				setError("One answer did not save. You can carry on.");
			}
		}
	}

	async function close() {
		setClosing(true);
		try {
			if (saved > 0) await finish.mutateAsync({ body: { answered: Math.min(50, saved) } });
		} catch {
			// The answers are already saved one by one; counting the time is best effort.
		}
		onLeave();
	}

	if (done) {
		const line = summaryLine(drill);
		return (
			<>
				<Stage title="That is the set" body={line} equipment={<Equipment kind="cards" size={72} />} />
				<Text variant="muted">This counted as two minutes of study today.</Text>
				<Button title="Done" size="lg" full loading={closing} onPress={close} />
			</>
		);
	}
	if (!card) return null;
	return (
		<>
			<View style={{ gap: 6 }}>
				<ProgressBar value={fraction(drill)} />
				<Text variant="mono">{positionLine(drill)}</Text>
			</View>
			<Card style={{ gap: 12, minHeight: 200, justifyContent: "center" }}>
				<Text variant="mono">{card.trackTitle}</Text>
				<Text variant="heading">{card.source}</Text>
				{shown ? (
					<Text variant="prose">{card.text}</Text>
				) : (
					<Text variant="muted">Try to say your takeaway from memory. Then check.</Text>
				)}
			</Card>
			{error ? (
				<Text variant="small" tone="destructive" accessibilityRole="alert">
					{error}
				</Text>
			) : null}
			{shown ? (
				<View style={{ gap: 10 }}>
					<Button title="I had it" size="lg" full onPress={() => respond("had")} />
					<Button title="Not yet" size="lg" full variant="secondary" onPress={() => respond("not-yet")} />
				</View>
			) : (
				<Button title="Show my takeaway" size="lg" full onPress={() => setShown(true)} />
			)}
		</>
	);
}

function Loaded({ r, leave }: { r: { cards: Parameters<typeof begin>[0]; nextDue: string | null }; leave: () => void }) {
	// Keep the first set: answering refreshes the server data, and the drill must not restart under the learner.
	const [cards] = useState(r.cards);
	return cards.length === 0 ? (
		<EmptyState picture="cards" title={r.nextDue ? "Nothing to recall right now" : "No takeaways yet"} body={comesBackLine(r.nextDue)} action="Back to today" onAction={leave} />
	) : (
		<DrillView cards={cards} onLeave={leave} />
	);
}

export default function RecallScreen() {
	const router = useRouter();
	const query = useEndpoint("recall");
	const leave = () => (router.canGoBack() ? router.back() : router.replace("/"));
	return (
		<Screen back title="Recall">
			<QueryGate query={query}>{(r) => <Loaded r={r} leave={leave} />}</QueryGate>
		</Screen>
	);
}
