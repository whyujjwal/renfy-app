import { useState } from "react";
import { Pressable, View } from "react-native";
import { Check, ChevronDown, ChevronUp, X } from "lucide-react-native";
import type { TranscriptItem } from "@renfy/core/contract";
import { Card, Markdown, Text } from "@/components/ui";
import { useTheme } from "@/lib/theme";
import { OUTCOME_LABEL, answerText, isCheckStage, labelsFor, prepareMarkdown } from "./words";

type Question = Extract<TranscriptItem, { type: "question" }>;

export function LearnerBubble({ text, label }: { text: string; label?: string }) {
	const { colors, radii } = useTheme();
	return (
		<View style={{ alignSelf: "flex-end", maxWidth: "88%", backgroundColor: colors.brandSoft, borderRadius: radii[3], padding: 12, gap: 4 }}>
			{label ? (
				<Text variant="mono" style={{ color: colors.mutedForeground }}>
					{label}
				</Text>
			) : null}
			<Text variant="body" selectable>
				{text}
			</Text>
		</View>
	);
}

export function TutorText({ markdown }: { markdown: string }) {
	if (!markdown.trim()) return null;
	return <Markdown>{prepareMarkdown(markdown)}</Markdown>;
}

export function NoticeLine({ text }: { text: string }) {
	return (
		<Text variant="muted" style={{ textAlign: "center" }}>
			{text}
		</Text>
	);
}

/** The plan as a vertical list, the step being taught highlighted. */
export function PlanCard({ item }: { item: Extract<TranscriptItem, { type: "plan" }> }) {
	const { colors, radii } = useTheme();
	return (
		<Card style={{ gap: 8 }}>
			<Text variant="small" style={{ fontWeight: "700" }}>
				The plan
			</Text>
			{item.nodes.length === 0 ? <Text variant="muted">The tutor is still planning.</Text> : null}
			{item.nodes.map((n, i) => {
				const current = n.id === item.current;
				return (
					<View
						key={n.id}
						accessibilityState={{ selected: current }}
						style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 44, paddingHorizontal: 10, paddingVertical: 6, borderRadius: radii[1], backgroundColor: current ? colors.brandSoft : "transparent" }}
					>
						<View style={{ width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center", backgroundColor: current ? colors.primary : colors.secondary }}>
							<Text variant="small" style={{ fontWeight: "700", color: current ? colors.primaryForeground : colors.mutedForeground }}>
								{i + 1}
							</Text>
						</View>
						<Text variant="body" style={{ flex: 1, fontWeight: current ? "700" : "400" }}>
							{n.title}
						</Text>
						{current ? (
							<Text variant="small" tone="primary" style={{ fontWeight: "600" }}>
								Now
							</Text>
						) : null}
					</View>
				);
			})}
		</Card>
	);
}

export function ProblemCard({ item }: { item: Extract<TranscriptItem, { type: "problem" }> }) {
	return (
		<Card style={{ gap: 6 }}>
			<Text variant="small" style={{ fontWeight: "700" }}>
				{item.open ? "Problem" : "Problem, closed"}
			</Text>
			<Markdown>{prepareMarkdown(item.statement)}</Markdown>
		</Card>
	);
}

export function ConclusionCard({ item }: { item: Extract<TranscriptItem, { type: "conclusion" }> }) {
	const [show, setShow] = useState(false);
	return (
		<Card style={{ gap: 8 }}>
			<Text variant="heading">{OUTCOME_LABEL[item.outcome]}</Text>
			<Markdown>{prepareMarkdown(item.verdict)}</Markdown>
			{item.modelSolution ? (
				<>
					<Pressable accessibilityRole="button" onPress={() => setShow((v) => !v)} style={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 6 }}>
						<Text variant="body" tone="primary" style={{ fontWeight: "600" }}>
							{show ? "Hide a model solution" : "See a model solution"}
						</Text>
						{show ? <ChevronUp size={16} color="#2f5bff" /> : <ChevronDown size={16} color="#2f5bff" />}
					</Pressable>
					{show ? <Markdown>{prepareMarkdown(item.modelSolution)}</Markdown> : null}
				</>
			) : null}
		</Card>
	);
}

/** A question the learner has answered: what they said, whether it was right, and why. */
export function AnsweredQuestion({ item }: { item: Question }) {
	const { colors, radii } = useTheme();
	const a = item.answered;
	const [open, setOpen] = useState(!isCheckStage(item));
	if (!a) return null;
	const header = isCheckStage(item) ? "Check your understanding" : item.tool === "probe" ? "Quick question" : "Question";
	const graded = a.correct !== undefined;
	const tone = graded ? (a.correct ? colors.success : colors.warning) : colors.mutedForeground;
	return (
		<Card style={{ gap: 8 }}>
			<Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen((v) => !v)} style={{ minHeight: 28, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
				<Text variant="small" style={{ fontWeight: "700" }}>
					{header}
				</Text>
				{open ? <ChevronUp size={16} color={colors.mutedForeground} /> : <ChevronDown size={16} color={colors.mutedForeground} />}
			</Pressable>
			{open ? (
				<View style={{ gap: 8 }}>
					<Text variant="body" style={{ fontWeight: "600" }}>
						{item.question}
					</Text>
					{item.details ? <Text variant="muted">{item.details}</Text> : null}
					<View style={{ backgroundColor: colors.secondary, borderRadius: radii[1], padding: 10 }}>
						<Text variant="small" tone="muted">
							Your answer
						</Text>
						<Text variant="body">{a.dontKnow ? "I don't know yet" : labelsFor(item, a.answer) || answerText(a.answer)}</Text>
					</View>
					{graded ? (
						<View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
							{a.correct ? <Check size={16} color={tone} strokeWidth={3} /> : <X size={16} color={tone} strokeWidth={3} />}
							<Text variant="body" style={{ color: tone, fontWeight: "700", flex: 1 }}>
								{a.correct ? "Correct." : a.correctAnswer ? `Not quite. The answer is ${labelsFor(item, a.correctAnswer)}.` : "Not quite."}
							</Text>
						</View>
					) : null}
					{a.explanation ? <Markdown>{prepareMarkdown(a.explanation)}</Markdown> : null}
				</View>
			) : null}
		</Card>
	);
}

export function renderItem(item: TranscriptItem) {
	switch (item.type) {
		case "learner":
			return <LearnerBubble text={item.text} />;
		case "thinking":
			return <LearnerBubble text={item.text} label="Your thinking" />;
		case "tutor":
			return <TutorText markdown={item.markdown} />;
		case "question":
			return <AnsweredQuestion item={item} />;
		case "plan":
			return <PlanCard item={item} />;
		case "problem":
			return <ProblemCard item={item} />;
		case "conclusion":
			return <ConclusionCard item={item} />;
		case "notice":
			return <NoticeLine text={item.text} />;
	}
}
