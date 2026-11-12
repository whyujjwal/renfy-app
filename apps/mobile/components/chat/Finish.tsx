import { useState } from "react";
import { View } from "react-native";
import { ApiError } from "@renfy/client";
import { useApi } from "@renfy/client/react";
import type { ChatView, ReviewResultView } from "@renfy/core/contract";
import { Button, Input, Text } from "@/components/ui";
import { KSheet } from "@/components/today/KSheet";
import { whenPhrase } from "@/components/set-complete/words";
import { VERDICT_LABEL, VERDICT_LINE } from "./words";

/** "Finish section": an optional takeaway, then the section is ticked. */
export function FinishSectionSheet({ visible, title, problem, busy, error, onClose, onFinish }: { visible: boolean; title: string; problem: boolean; busy: boolean; error: string | null; onClose: () => void; onFinish: (takeaway: string) => void }) {
	const [text, setText] = useState("");
	return (
		<KSheet visible={visible} onClose={onClose} title={problem ? "Finish problem" : "Finish section"}>
			<Text variant="muted">{title}</Text>
			<Input label="Your takeaway (optional)" value={text} onChangeText={setText} maxLength={500} multiline placeholder="One line you want to remember" />
			{error ? (
				<Text variant="small" tone="destructive" accessibilityRole="alert">
					{error}
				</Text>
			) : null}
			<View style={{ flexDirection: "row", gap: 8 }}>
				<Button title={problem ? "Mark as solved" : "Finish"} loading={busy} onPress={() => onFinish(text.trim())} />
				<Button title="Keep going" variant="ghost" disabled={busy} onPress={onClose} />
			</View>
		</KSheet>
	);
}

/** "Finish review": the tutor judges how it went; shows Got it, Shaky or Lost, and why. */
export function FinishReviewSheet({ visible, chatId, saved, today, onClose, onDone }: { visible: boolean; chatId: string; saved: ChatView["review"]; today: string; onClose: () => void; onDone: () => void }) {
	const api = useApi();
	const [result, setResult] = useState<ReviewResultView | null>(null);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);

	const shown: { verdict: ReviewResultView["verdict"]; why: string | null; nextDue: string | null } | null = result ?? (saved?.verdict ? { verdict: saved.verdict, why: saved.why, nextDue: null } : null);

	const judge = async () => {
		setBusy(true);
		setError(null);
		try {
			setResult(await api.call("finishReview", { params: { id: chatId } }));
		} catch (err) {
			setError(err instanceof ApiError ? err.message : "That did not finish. Check your connection and try again.");
		} finally {
			setBusy(false);
		}
	};

	return (
		<KSheet visible={visible} onClose={onClose} title="Finish review">
			{shown?.verdict ? (
				<View style={{ gap: 8 }}>
					<Text variant="title">{VERDICT_LABEL[shown.verdict]}</Text>
					<Text variant="body">{shown.why ?? VERDICT_LINE[shown.verdict]}</Text>
					{shown.nextDue ? <Text variant="muted">It comes back {whenPhrase(shown.nextDue, today)}.</Text> : null}
					<Button title="Done" size="lg" onPress={onDone} style={{ marginTop: 6 }} />
				</View>
			) : (
				<View style={{ gap: 10 }}>
					<Text variant="muted">The tutor looks back over this review and tells you how it went. It takes a few seconds.</Text>
					{error ? (
						<Text variant="small" tone="destructive" accessibilityRole="alert">
							{error}
						</Text>
					) : null}
					<View style={{ flexDirection: "row", gap: 8 }}>
						<Button title={busy ? "Looking it over" : "Finish review"} loading={busy} onPress={() => void judge()} />
						<Button title="Keep going" variant="ghost" disabled={busy} onPress={onClose} />
					</View>
				</View>
			)}
		</KSheet>
	);
}
