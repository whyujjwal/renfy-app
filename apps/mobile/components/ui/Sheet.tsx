import type { ReactNode } from "react";
import { Modal, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "@/lib/theme";
import { Text } from "./Text";

/** A bottom sheet. Tapping outside, or the hardware back button, closes it. */
export function Sheet({ visible, onClose, title, children }: { visible: boolean; onClose: () => void; title?: string; children: ReactNode }) {
	const { colors, radii } = useTheme();
	const insets = useSafeAreaInsets();
	return (
		<Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
			<Pressable accessibilityLabel="Close" onPress={onClose} style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.4)" }} />
			<View
				style={{
					backgroundColor: colors.card,
					borderTopLeftRadius: radii[4],
					borderTopRightRadius: radii[4],
					padding: 20,
					paddingBottom: 20 + insets.bottom,
					gap: 12,
				}}
			>
				{title ? <Text variant="heading">{title}</Text> : null}
				{children}
			</View>
		</Modal>
	);
}
