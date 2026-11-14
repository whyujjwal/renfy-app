import { Pressable, View } from "react-native";
import { useTheme } from "@/lib/theme";
import { Text } from "./Text";

/** A row of choices that wrap, each at least 44 points tall. */
export function Chips<T extends string | number>({ options, value, onChange, label }: { options: ReadonlyArray<{ value: T; label: string }>; value: T | null; onChange: (v: T) => void; label: string }) {
	const { colors } = useTheme();
	return (
		<View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
			{options.map((o) => {
				const on = o.value === value;
				return (
					<Pressable
						key={String(o.value)}
						accessibilityRole="radio"
						accessibilityState={{ selected: on }}
						onPress={() => onChange(o.value)}
						style={{
							minHeight: 44,
							paddingHorizontal: 16,
							borderRadius: 999,
							borderWidth: 1,
							borderColor: on ? colors.primary : colors.border,
							backgroundColor: on ? colors.primary : colors.card,
							alignItems: "center",
							justifyContent: "center",
						}}
					>
						<Text variant="body" style={{ fontWeight: "600", color: on ? colors.primaryForeground : colors.foreground }}>
							{o.label}
						</Text>
					</Pressable>
				);
			})}
		</View>
	);
}
