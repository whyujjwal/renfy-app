import { View } from "react-native";
import type { PublicBudget } from "@renfy/core/budget";
import { ProgressBar } from "./ProgressBar";
import { Text } from "./Text";

/** "Tutoring this month": a bar and a sentence. Percent and dates only, never dollars. */
export function TutoringMeter({ budget }: { budget: PublicBudget }) {
	if (budget.percentUsed === null) return null;
	const trial = budget.plan === "trial";
	const sentence = budget.comesBack
		? `${budget.percentUsed}% used. Comes back ${budget.comesBack}.`
		: trial && budget.trialEnds
			? `${budget.percentUsed}% used. Your trial ends ${budget.trialEnds}.`
			: `${budget.percentUsed}% used.`;
	return (
		<View style={{ gap: 6 }}>
			<Text variant="small" style={{ fontWeight: "600" }}>
				{trial ? "Tutoring in your trial" : "Tutoring this month"}
			</Text>
			<ProgressBar value={budget.percentUsed / 100} />
			<Text variant="muted">{sentence}</Text>
		</View>
	);
}
