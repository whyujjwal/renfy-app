import { Text as RNText, type TextProps as RNTextProps, type TextStyle } from "react-native";
import { useTheme } from "@/lib/theme";

export type TextVariant = "display" | "title" | "heading" | "body" | "small" | "muted" | "mono" | "prose";

export interface TextProps extends RNTextProps {
	variant?: TextVariant;
	tone?: "default" | "muted" | "primary" | "destructive" | "success";
}

export function Text({ variant = "body", tone, style, ...rest }: TextProps) {
	const { colors, fonts, typeScale } = useTheme();
	const base: Record<TextVariant, TextStyle> = {
		display: { fontFamily: fonts.display, fontSize: typeScale["3xl"], lineHeight: 38, fontWeight: "700", letterSpacing: -0.5 },
		title: { fontFamily: fonts.display, fontSize: typeScale["2xl"], lineHeight: 31, fontWeight: "700", letterSpacing: -0.3 },
		heading: { fontFamily: fonts.display, fontSize: typeScale.xl, lineHeight: 26, fontWeight: "600" },
		body: { fontFamily: fonts.ui, fontSize: 15, lineHeight: 22 },
		small: { fontFamily: fonts.ui, fontSize: typeScale.sm, lineHeight: 18 },
		muted: { fontFamily: fonts.ui, fontSize: typeScale.base, lineHeight: 20, color: colors.mutedForeground },
		mono: { fontFamily: fonts.mono, fontSize: typeScale.xs, lineHeight: 16, color: colors.mutedForeground },
		prose: { fontFamily: fonts.prose, fontSize: 17, lineHeight: 26 },
	};
	const toneColor =
		tone === "muted"
			? colors.mutedForeground
			: tone === "primary"
				? colors.primary
				: tone === "destructive"
					? colors.destructive
					: tone === "success"
						? colors.success
						: undefined;
	return <RNText {...rest} style={[{ color: colors.foreground }, base[variant], toneColor ? { color: toneColor } : null, style]} />;
}
