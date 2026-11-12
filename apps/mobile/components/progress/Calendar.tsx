import { View } from "react-native";
import { Text } from "@/components/ui";
import { useTheme } from "@/lib/theme";
import { levelColor, type Level } from "./logic";

/** A compact calendar: one column per week (Monday first), a square per day, four blues. */
export function Calendar({ weeks, months, label }: { weeks: ({ day: string; level: number } | null)[][]; months?: { week: number; label: string }[]; label: string }) {
	const { colors } = useTheme();
	const gap = 2;
	return (
		<View accessible accessibilityLabel={label} style={{ gap: 6 }}>
			{months ? (
				<View style={{ flexDirection: "row", gap }}>
					{weeks.map((_, w) => (
						<View key={w} style={{ flex: 1, height: 12 }}>
							<Text variant="mono" style={{ fontSize: 9, lineHeight: 12, position: "absolute", left: 0, width: 36 }}>
								{months.find((m) => m.week === w)?.label ?? ""}
							</Text>
						</View>
					))}
				</View>
			) : null}
			<View style={{ flexDirection: "row", gap }}>
				{weeks.map((col, w) => (
					<View key={w} style={{ flex: 1, gap }}>
						{col.map((c, i) => (
							<View
								key={i}
								style={{
									aspectRatio: 1,
									borderRadius: 2,
									backgroundColor: c ? levelColor(c.level as Level, colors.primary, colors.accent) : "transparent",
								}}
							/>
						))}
					</View>
				))}
			</View>
		</View>
	);
}
