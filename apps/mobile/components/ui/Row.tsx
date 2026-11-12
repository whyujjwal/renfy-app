import type { ReactNode } from "react";
import { Pressable, View } from "react-native";
import { useTheme } from "@/lib/theme";
import { Text } from "./Text";

/** A list row: title, optional detail line, optional right-hand slot. Pressable when onPress is given. */
export function Row({ title, detail, left, right, onPress, last }: { title: string; detail?: string; left?: ReactNode; right?: ReactNode; onPress?: () => void; last?: boolean }) {
	const { colors } = useTheme();
	const content = (
		<View style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56, paddingVertical: 10, borderBottomWidth: last ? 0 : 1, borderBottomColor: colors.border }}>
			{left}
			<View style={{ flex: 1 }}>
				<Text variant="body" style={{ fontWeight: "600" }} numberOfLines={2}>
					{title}
				</Text>
				{detail ? (
					<Text variant="muted" numberOfLines={2}>
						{detail}
					</Text>
				) : null}
			</View>
			{right}
		</View>
	);
	if (!onPress) return content;
	return (
		<Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>
			{content}
		</Pressable>
	);
}
