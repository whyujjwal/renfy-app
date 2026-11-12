import { View } from "react-native";
import { useTheme } from "@/lib/theme";

/** value is 0 to 1. */
export function ProgressBar({ value, color, height = 6 }: { value: number; color?: string; height?: number }) {
	const { colors } = useTheme();
	const pct = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
	return (
		<View
			accessibilityRole="progressbar"
			accessibilityValue={{ min: 0, max: 100, now: Math.round(pct * 100) }}
			style={{ height, borderRadius: height, backgroundColor: colors.secondary, overflow: "hidden" }}
		>
			<View style={{ width: `${pct * 100}%`, height, borderRadius: height, backgroundColor: color ?? colors.primary }} />
		</View>
	);
}
