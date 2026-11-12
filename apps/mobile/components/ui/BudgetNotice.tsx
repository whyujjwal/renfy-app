import { View } from "react-native";
import { useRouter } from "expo-router";
import type { BudgetNotice as Notice } from "@renfy/core/budget";
import { Button } from "./Button";
import { Card } from "./Card";
import { Text } from "./Text";

/** The calm "tutoring is paused" card. Never mentions money. */
export function BudgetNotice({ notice }: { notice: Notice }) {
	const router = useRouter();
	return (
		<Card style={{ gap: 10 }} accessibilityRole="alert">
			<Text variant="heading">{notice.title}</Text>
			<Text variant="muted">{notice.body}</Text>
			<Text variant="body">A good use of today: go back over your takeaways. Recalling them is practice too, and needs no tutor.</Text>
			<View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
				<Button title="Recall" size="sm" variant="secondary" onPress={() => router.push("/recall")} />
				<Button title="Notebook" size="sm" variant="secondary" onPress={() => router.push("/notebook")} />
				<Button title="Progress" size="sm" variant="secondary" onPress={() => router.push("/progress")} />
				<Button title="Tracks" size="sm" variant="secondary" onPress={() => router.push("/tracks")} />
			</View>
			{notice.ask ? <Text variant="small">{notice.ask}</Text> : null}
		</Card>
	);
}
