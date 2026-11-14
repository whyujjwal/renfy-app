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
			<Text variant="body">A good use of today: look back over your tracks and your knowledge graph. Going over what you learned needs no tutor.</Text>
			<View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
				<Button title="Tracks" size="sm" variant="secondary" onPress={() => router.navigate("/")} />
				<Button title="Knowledge graph" size="sm" variant="secondary" onPress={() => router.navigate("/graph")} />
			</View>
			{notice.ask ? <Text variant="small">{notice.ask}</Text> : null}
		</Card>
	);
}
