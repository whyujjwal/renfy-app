import type { ReactNode } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Rect } from "react-native-svg";
import { Text } from "@/components/ui";
import { useTheme } from "@/lib/theme";

/** The post-and-ball "r": a blue post with a ball beside its top. */
export function Logo({ size = 40 }: { size?: number }) {
	const { colors } = useTheme();
	return (
		<Svg width={size} height={size} viewBox="0 0 64 64" accessibilityLabel="Renfy">
			<Rect x="12" y="8" width="19" height="52" rx="4" fill={colors.primary} />
			<Circle cx="44" cy="23" r="15" fill={colors.primary} />
		</Svg>
	);
}

/** Shared frame for sign-in and sign-up: logo, title, sentence, then the form. */
export function AuthFrame({ title, body, children }: { title: string; body: string; children: ReactNode }) {
	const { colors } = useTheme();
	const insets = useSafeAreaInsets();
	return (
		<KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.background }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
			<ScrollView
				contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top + 32, paddingBottom: insets.bottom + 32, paddingHorizontal: 16 }}
				keyboardShouldPersistTaps="handled"
			>
				<View style={{ width: "100%", maxWidth: 440, alignSelf: "center", gap: 20 }}>
					<Logo />
					<View style={{ gap: 6 }}>
						<Text variant="display" accessibilityRole="header">
							{title}
						</Text>
						<Text variant="muted">{body}</Text>
					</View>
					{children}
				</View>
			</ScrollView>
		</KeyboardAvoidingView>
	);
}
