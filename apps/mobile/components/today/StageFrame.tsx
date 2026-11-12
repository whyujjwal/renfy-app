import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Defs, RadialGradient, Rect, Stop } from "react-native-svg";
import { useTheme } from "@/lib/theme";

/** The hero panel: a soft gradient with room for anything inside. */
export function StageFrame({ children, padding = 18 }: { children: ReactNode; padding?: number }) {
	const { colors, radii } = useTheme();
	const s = colors.stage;
	return (
		<View style={{ borderRadius: radii[5], overflow: "hidden", borderWidth: 1, borderColor: colors.stageLine, backgroundColor: s.to }}>
			<Svg style={StyleSheet.absoluteFill} width="100%" height="100%" preserveAspectRatio="none">
				<Defs>
					<RadialGradient id="todayStage" cx="0.88" cy="0" rx="1.2" ry="1.5" fx="0.88" fy="0" gradientUnits="objectBoundingBox">
						<Stop offset="0" stopColor={s.from} />
						<Stop offset="0.36" stopColor={s.mid} />
						<Stop offset="0.72" stopColor={s.to} />
					</RadialGradient>
				</Defs>
				<Rect x="0" y="0" width="100%" height="100%" fill="url(#todayStage)" />
			</Svg>
			<View style={{ padding, gap: 14 }}>{children}</View>
		</View>
	);
}
