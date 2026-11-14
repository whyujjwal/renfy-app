import type { ReactNode } from "react";
import { Linking, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { avatarScene } from "@renfy/art";
import { Art, Text } from "@/components/ui";
import { useTheme } from "@/lib/theme";

/** The page's side gutter. */
export const GUTTER = 18;
export const HAIR = StyleSheet.hairlineWidth;

/** Opens an address in the browser; a refusal is not worth a message. */
export function openUrl(url: string): void {
	void Linking.openURL(url).catch(() => undefined);
}

/** One open section: a large title, a short note under it, and the content. No box round it. */
export function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
	return (
		<View style={{ paddingTop: 30, paddingHorizontal: GUTTER }}>
			<View style={{ marginBottom: 14 }}>
				<Text accessibilityRole="header" style={{ fontSize: 23, lineHeight: 25, fontWeight: "500", letterSpacing: -0.8 }}>
					{title}
				</Text>
				{note ? (
					<Text variant="muted" style={{ marginTop: 4, fontSize: 13.5, lineHeight: 19 }}>
						{note}
					</Text>
				) : null}
			</View>
			{children}
		</View>
	);
}

/** The small label above a part of a section ("On the desk", "Papers read"). */
export function Sub({ children }: { children: string }) {
	return (
		<Text variant="muted" style={{ fontSize: 13, fontWeight: "600", marginBottom: 14 }}>
			{children}
		</Text>
	);
}

/** A small bordered label ("Operating Systems", a topic). `brand` is the soft blue one. */
export function Tag({ label, brand, maxWidth }: { label: string; brand?: boolean; maxWidth?: number }) {
	const { colors } = useTheme();
	return (
		<View style={{ height: 24, maxWidth, paddingHorizontal: 10, borderRadius: 12, justifyContent: "center", backgroundColor: brand ? colors.brandSoft : "transparent", borderWidth: brand ? 0 : 1, borderColor: colors.border }}>
			<Text numberOfLines={1} style={{ fontSize: 12.5, fontWeight: brand ? "600" : "400", color: brand ? colors.primary : colors.foreground }}>
				{label}
			</Text>
		</View>
	);
}

/** A row of thin upright bars, filled from the left. `total` and `done` come already scaled. */
export function Ticks({ total, done, tone = "page" }: { total: number; done: number; tone?: "page" | "glass" }) {
	const { colors } = useTheme();
	const on = tone === "glass" ? "#ffffff" : colors.brand;
	const off = tone === "glass" ? "rgba(255,255,255,0.3)" : colors.border;
	return (
		<View accessible={false} importantForAccessibility="no-hide-descendants" style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
			{Array.from({ length: total }, (_, i) => (
				<View key={i} style={{ width: 3, height: 14, borderRadius: 1, backgroundColor: i < done ? on : off }} />
			))}
		</View>
	);
}

/** The learner's picture: generated flat-print art in a circle, or a quiet circle before one is assigned. */
export function Avatar({ avatar, size, style }: { avatar: string; size: number; style?: StyleProp<ViewStyle> }) {
	const { colors } = useTheme();
	// 999, not size / 2: a caller may stretch the box (the picture sheet does), and it must stay a circle.
	const box = { width: size, height: size, borderRadius: 999, overflow: "hidden" } as const;
	if (avatar === "") return <View style={[box, { backgroundColor: colors.accent }, style]} />;
	return <Art scene={avatarScene(avatar)} crop style={[box, style]} />;
}
