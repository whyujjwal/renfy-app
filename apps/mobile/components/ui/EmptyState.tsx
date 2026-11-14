import { View } from "react-native";
import type { EquipmentName } from "@renfy/tokens";
import { Button } from "./Button";
import { Equipment } from "./Equipment";
import { Text } from "./Text";

/** What to show instead of blank space: a picture, one sentence of what is missing, and the next step. */
export function EmptyState({ title, body, action, onAction, picture = "book" }: { title: string; body?: string; action?: string; onAction?: () => void; picture?: EquipmentName }) {
	return (
		<View style={{ alignItems: "center", gap: 8, paddingVertical: 32, paddingHorizontal: 16 }}>
			<Equipment kind={picture} size={96} />
			<Text variant="heading" style={{ textAlign: "center" }}>
				{title}
			</Text>
			{body ? (
				<Text variant="muted" style={{ textAlign: "center" }}>
					{body}
				</Text>
			) : null}
			{action && onAction ? <Button title={action} onPress={onAction} style={{ marginTop: 8, alignSelf: "center" }} /> : null}
		</View>
	);
}
