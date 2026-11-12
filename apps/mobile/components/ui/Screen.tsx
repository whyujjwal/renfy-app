import type { ReactNode } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { useRouter } from "expo-router";
import { ChevronLeft } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "@/lib/theme";
import { Text } from "./Text";

/** The page frame: safe-area padding, an optional back button, and a scrolling body with a 16px gutter. */
export function Screen({ children, title, back, scroll = true, tabs }: { children: ReactNode; title?: string; back?: boolean; scroll?: boolean; tabs?: boolean }) {
	const { colors } = useTheme();
	const router = useRouter();
	const insets = useSafeAreaInsets();
	const header =
		back || title ? (
			<View style={{ flexDirection: "row", alignItems: "center", gap: 4, minHeight: 48 }}>
				{back ? (
					<Pressable accessibilityRole="button" accessibilityLabel="Go back" hitSlop={8} onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center", marginLeft: -10 }}>
						<ChevronLeft size={24} color={colors.foreground} />
					</Pressable>
				) : null}
				{title ? (
					<Text variant="small" style={{ fontWeight: "600" }} accessibilityRole="header">
						{title}
					</Text>
				) : null}
			</View>
		) : null;
	const pad = { paddingTop: insets.top + 8, paddingBottom: tabs ? 24 : insets.bottom + 24, paddingHorizontal: 16 };
	if (!scroll) {
		return (
			<View style={[{ flex: 1, backgroundColor: colors.background }, pad]}>
				{header}
				{children}
			</View>
		);
	}
	return (
		<ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={[{ gap: 16, flexGrow: 1 }, pad]} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
			{header}
			{children}
		</ScrollView>
	);
}
