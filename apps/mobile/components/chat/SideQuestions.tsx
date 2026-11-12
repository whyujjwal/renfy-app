import { useState } from "react";
import { ActivityIndicator, ScrollView, View } from "react-native";
import { useQueryClient } from "@tanstack/react-query";
import { useApi, useEndpoint } from "@renfy/client/react";
import { Button, Card, Input, Markdown, Sheet, Text } from "@/components/ui";
import type { Problem } from "@/components/common/problem";
import { useTheme } from "@/lib/theme";
import { SIDE_EMPTY, SIDE_INTRO, SIDE_PLACEHOLDER, SIDE_QUESTION_MAX, askLabel, canAsk, sideProblem } from "./side-question";

/**
 * A question on the side. The answer is kept apart from the lesson: the lesson, its plan and the question the
 * tutor is waiting on stay exactly as they were.
 */
export function SideQuestions({ chatId, visible, onClose }: { chatId: string; visible: boolean; onClose: () => void }) {
	const api = useApi();
	const qc = useQueryClient();
	const { colors } = useTheme();
	const list = useEndpoint("sideQuestions", { params: { id: chatId } }, { enabled: visible, staleTime: 0 });
	const [question, setQuestion] = useState("");
	const [busy, setBusy] = useState(false);
	const [problem, setProblem] = useState<Problem | null>(null);

	async function ask() {
		if (!canAsk(question, busy)) return;
		setBusy(true);
		setProblem(null);
		try {
			await api.call("askSideQuestion", { params: { id: chatId }, body: { question: question.trim() } });
			setQuestion("");
			await qc.invalidateQueries({ queryKey: ["sideQuestions"] });
		} catch (e) {
			setProblem(sideProblem(e));
		} finally {
			setBusy(false);
		}
	}

	const earlier = list.data ?? [];
	return (
		<Sheet visible={visible} onClose={onClose} title="Side question">
			<Text variant="muted">{SIDE_INTRO}</Text>
			{list.isPending ? (
				<View style={{ paddingVertical: 12, alignItems: "center" }} accessibilityLabel="Loading earlier side questions">
					<ActivityIndicator color={colors.primary} />
				</View>
			) : list.isError ? (
				<View style={{ gap: 8 }}>
					<Text variant="small" tone="destructive" accessibilityRole="alert">
						Earlier side questions did not load. Check your connection and try again.
					</Text>
					<Button title="Try again" size="sm" variant="secondary" onPress={() => void list.refetch()} />
				</View>
			) : earlier.length > 0 ? (
				<ScrollView style={{ maxHeight: 260 }} accessibilityLabel="Earlier side questions" keyboardShouldPersistTaps="handled">
					<View style={{ gap: 16 }}>
						{earlier.map((s) => (
							<View key={s.id} style={{ gap: 4 }}>
								<Text variant="body" style={{ fontWeight: "600" }}>
									{s.question}
								</Text>
								<Markdown>{s.answer}</Markdown>
							</View>
						))}
					</View>
				</ScrollView>
			) : (
				<Text variant="muted">{SIDE_EMPTY}</Text>
			)}
			<Input label="Your question" placeholder={SIDE_PLACEHOLDER} value={question} maxLength={SIDE_QUESTION_MAX} multiline style={{ minHeight: 72 }} onChangeText={setQuestion} />
			{problem?.notice ? (
				<Card style={{ gap: 4 }} accessibilityRole="alert">
					<Text variant="body" style={{ fontWeight: "600" }}>
						{problem.notice.title}
					</Text>
					<Text variant="muted">{problem.notice.body}</Text>
				</Card>
			) : problem ? (
				<Text variant="small" tone="destructive" accessibilityRole="alert">
					{problem.message}
				</Text>
			) : null}
			<View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
				<Button title={askLabel(busy)} loading={busy} disabled={!canAsk(question, busy)} onPress={() => void ask()} />
				<Button title="Close" variant="secondary" onPress={onClose} />
			</View>
		</Sheet>
	);
}
