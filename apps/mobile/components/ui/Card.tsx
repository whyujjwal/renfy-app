import { View, type ViewProps } from "react-native";
import { useTheme } from "@/lib/theme";

export function Card({ style, ...rest }: ViewProps) {
	const { colors, radii } = useTheme();
	return <View {...rest} style={[{ backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1, borderRadius: radii[3], padding: 16 }, style]} />;
}
