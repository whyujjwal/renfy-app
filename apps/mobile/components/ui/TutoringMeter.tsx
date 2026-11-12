import { View } from "react-native";
import type { PublicBudget } from "@renfy/core/budget";
import { meterWords } from "@/components/settings/logic";
import { ProgressBar } from "./ProgressBar";
import { Text } from "./Text";

/** "Tutoring this month": a bar and a sentence. Percent and dates only, never dollars. */
export function TutoringMeter({ budget }: { budget: PublicBudget }) {
	const words = meterWords(budget);
	if (!words || budget.percentUsed === null) return null;
	return (
		<View style={{ gap: 6 }}>
			<Text variant="small" style={{ fontWeight: "600" }}>
				{words.title}
			</Text>
			<ProgressBar value={budget.percentUsed / 100} />
			<Text variant="muted">{words.sentence}</Text>
		</View>
	);
}
