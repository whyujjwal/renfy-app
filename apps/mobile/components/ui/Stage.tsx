import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Defs, RadialGradient, Rect, Stop } from "react-native-svg";
import { useTheme } from "@/lib/theme";
import { Text } from "./Text";

/** The hero: a soft gradient panel with a title, one sentence, an action and (optionally) a picture. */
export function Stage({ title, body, eyebrow, action, equipment }: { title: string; body?: string; eyebrow?: string; action?: ReactNode; equipment?: ReactNode }) {
	const { colors, radii } = useTheme();
	const s = colors.stage;
	return (
		<View style={{ borderRadius: radii[5], overflow: "hidden", borderWidth: 1, borderColor: colors.stageLine, backgroundColor: s.to }}>
			<Svg style={StyleSheet.absoluteFill} width="100%" height="100%" preserveAspectRatio="none">
				<Defs>
					<RadialGradient id="stage" cx="0.88" cy="0" rx="1.2" ry="1.5" fx="0.88" fy="0" gradientUnits="objectBoundingBox">
						<Stop offset="0" stopColor={s.from} />
						<Stop offset="0.36" stopColor={s.mid} />
						<Stop offset="0.72" stopColor={s.to} />
					</RadialGradient>
				</Defs>
				<Rect x="0" y="0" width="100%" height="100%" fill="url(#stage)" />
			</Svg>
			<View style={{ padding: 22, gap: 8, flexDirection: "row", alignItems: "center" }}>
				<View style={{ flex: 1, gap: 8 }}>
					{eyebrow ? <Text variant="mono">{eyebrow}</Text> : null}
					<Text variant="title" accessibilityRole="header">
						{title}
					</Text>
					{body ? <Text variant="muted">{body}</Text> : null}
					{action ? <View style={{ marginTop: 6 }}>{action}</View> : null}
				</View>
				{equipment ? <View>{equipment}</View> : null}
			</View>
		</View>
	);
}
