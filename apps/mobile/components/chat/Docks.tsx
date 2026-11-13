import { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, TextInput, View, useWindowDimensions } from "react-native";
import { ArrowUp, Check } from "lucide-react-native";
import type { TranscriptItem } from "@renfy/core/contract";
import { Button, Card, Input, Text } from "@/components/ui";
import { useTheme } from "@/lib/theme";
import { CONFIDENCE, isCheckStage, isGraded, statusLine } from "./words";
import type { TutorStatus } from "./transcript";

type Question = Extract<TranscriptItem, { type: "question" }>;

/** The tutor is working: a calm line, and nothing to tap. */
export function WorkingDock({ status, stillAnswering }: { status: TutorStatus | null; stillAnswering: boolean }) {
	const { colors } = useTheme();
	return (
		<View accessibilityLiveRegion="polite" style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 48 }}>
			<ActivityIndicator size="small" color={colors.primary} />
			<Text variant="muted">{stillAnswering ? "The tutor is still answering" : statusLine(status)}</Text>
		</View>
	);
}

/** A multi-line text box with a round send button. */
export function Composer({ placeholder, onSend, disabled }: { placeholder: string; onSend: (text: string) => void; disabled?: boolean }) {
	const { colors, fonts } = useTheme();
	const [text, setText] = useState("");
	const can = text.trim().length > 0 && !disabled;
	const send = () => {
		if (!can) return;
		const t = text.trim();
		setText("");
		onSend(t);
	};
	return (
		<View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8 }}>
			<TextInput
				accessibilityLabel={placeholder}
				value={text}
				onChangeText={setText}
				placeholder={placeholder}
				placeholderTextColor={colors.mutedForeground}
				multiline
				maxLength={8000}
				style={{
					flex: 1,
					minHeight: 48,
					maxHeight: 132,
					borderRadius: 24,
					borderWidth: 1,
					borderColor: colors.input,
					backgroundColor: colors.card,
					color: colors.foreground,
					fontFamily: fonts.ui,
					fontSize: 16,
					paddingHorizontal: 16,
					paddingTop: 13,
					paddingBottom: 13,
				}}
			/>
			<Pressable
				accessibilityRole="button"
				accessibilityLabel="Send"
				accessibilityState={{ disabled: !can }}
				disabled={!can}
				onPress={send}
				style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center", opacity: can ? 1 : 0.4 }}
			>
				<ArrowUp size={22} color={colors.primaryForeground} />
			</Pressable>
		</View>
	);
}

/** Practice: "Your thinking" and a send button. */
export function ProblemDock({ onSend, disabled }: { onSend: (text: string) => void; disabled?: boolean }) {
	return (
		<View style={{ gap: 6 }}>
			<Text variant="small" style={{ fontWeight: "600" }}>
				Your thinking
			</Text>
			<Composer placeholder="Say how you would start" onSend={onSend} disabled={disabled} />
		</View>
	);
}

function OptionRow({ label, description, on, multi, onPress }: { label: string; description?: string; on: boolean; multi: boolean; onPress: () => void }) {
	const { colors, radii } = useTheme();
	return (
		<Pressable
			accessibilityRole={multi ? "checkbox" : "radio"}
			accessibilityState={{ checked: on, selected: on }}
			onPress={onPress}
			style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56, paddingHorizontal: 14, paddingVertical: 10, borderRadius: radii[2], borderWidth: on ? 2 : 1, borderColor: on ? colors.primary : colors.border, backgroundColor: on ? colors.brandSoft : colors.card }}
		>
			<View style={{ width: 24, height: 24, borderRadius: multi ? 6 : 12, borderWidth: 2, borderColor: on ? colors.primary : colors.input, backgroundColor: on ? colors.primary : "transparent", alignItems: "center", justifyContent: "center" }}>
				{on ? <Check size={14} color={colors.primaryForeground} strokeWidth={3} /> : null}
			</View>
			<View style={{ flex: 1 }}>
				<Text variant="body" style={{ fontWeight: "600" }}>
					{label}
				</Text>
				{description ? (
					<Text variant="small" tone="muted">
						{description}
					</Text>
				) : null}
			</View>
		</Pressable>
	);
}

/**
 * The open question, above the keyboard. Multiple choice (one or several), or free text.
 * Graded questions also ask how sure the learner is, and allow "I don't know".
 */
export function QuestionDock({ item, onAnswer, disabled }: { item: Question; onAnswer: (answer: string | string[], extra: { confidence?: 1 | 2 | 3; dontKnow?: boolean }) => void; disabled?: boolean }) {
	const { colors, radii } = useTheme();
	const { height } = useWindowDimensions();
	const [revealed, setRevealed] = useState(!isCheckStage(item));
	const [picked, setPicked] = useState<string[]>([]);
	const [text, setText] = useState("");
	const [sure, setSure] = useState<1 | 2 | 3 | undefined>(undefined);
	const choices = item.options && item.options.length > 0 ? item.options : null;
	const graded = isGraded(item.tool);
	const ready = choices ? picked.length > 0 : text.trim().length > 0;

	if (!revealed) {
		return (
			<Card style={{ gap: 10 }}>
				<Text variant="heading">Check your understanding</Text>
				<Text variant="muted">One question on what you just read.</Text>
				<Button title="Show the question" onPress={() => setRevealed(true)} />
			</Card>
		);
	}

	const toggle = (value: string) => {
		if (item.multiSelect) setPicked((p) => (p.includes(value) ? p.filter((v) => v !== value) : [...p, value]));
		else setPicked([value]);
	};
	const submit = () => {
		if (!ready || disabled) return;
		const answer = choices ? (item.multiSelect ? picked : picked[0]!) : text.trim();
		onAnswer(answer, sure ? { confidence: sure } : {});
	};

	return (
		<ScrollView style={{ maxHeight: height * 0.6 }} contentContainerStyle={{ gap: 12 }} keyboardShouldPersistTaps="handled">
			<View style={{ gap: 4 }}>
				{item.stage === "predict" ? (
					<Text variant="small" tone="muted">
						Take a guess first. It is fine to be wrong.
					</Text>
				) : null}
				<Text variant="heading" accessibilityRole="header">
					{item.question}
				</Text>
				{item.details ? <Text variant="muted">{item.details}</Text> : null}
				{item.multiSelect ? (
					<Text variant="small" tone="muted">
						Choose all that apply.
					</Text>
				) : null}
			</View>
			{choices ? (
				<View style={{ gap: 8 }}>
					{choices.map((o) => (
						<OptionRow key={o.value} label={o.label} description={o.description} on={picked.includes(o.value)} multi={!!item.multiSelect} onPress={() => toggle(o.value)} />
					))}
				</View>
			) : (
				<Input value={text} onChangeText={setText} multiline placeholder="Write your answer" accessibilityLabel="Your answer" maxLength={8000} />
			)}
			{graded ? (
				<View style={{ gap: 6 }}>
					<Text variant="small" style={{ fontWeight: "600" }}>
						How sure are you?
					</Text>
					<View style={{ flexDirection: "row", gap: 8 }}>
						{CONFIDENCE.map((c) => {
							const on = sure === c.value;
							return (
								<Pressable
									key={c.value}
									accessibilityRole="radio"
									accessibilityState={{ selected: on }}
									onPress={() => setSure(on ? undefined : c.value)}
									style={{ flex: 1, minHeight: 44, borderRadius: radii[2], borderWidth: 1, borderColor: on ? colors.primary : colors.border, backgroundColor: on ? colors.primary : colors.card, alignItems: "center", justifyContent: "center", paddingHorizontal: 4 }}
								>
									<Text variant="small" style={{ fontWeight: "600", color: on ? colors.primaryForeground : colors.foreground, textAlign: "center" }}>
										{c.label}
									</Text>
								</Pressable>
							);
						})}
					</View>
				</View>
			) : null}
			<View style={{ flexDirection: "row", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
				<Button title="Answer" size="lg" disabled={!ready || disabled} onPress={submit} />
				{graded ? <Button title="I don't know" variant="ghost" size="lg" disabled={disabled} onPress={() => onAnswer("", { dontKnow: true })} /> : null}
			</View>
		</ScrollView>
	);
}
