import { ActivityIndicator, Pressable, View, type PressableProps, type StyleProp, type ViewStyle } from "react-native";
import { useTheme } from "@/lib/theme";
import { Text } from "./Text";

export type ButtonVariant = "default" | "secondary" | "ghost" | "destructive" | "link";
export type ButtonSize = "sm" | "md" | "lg";

export interface ButtonProps extends Omit<PressableProps, "style" | "children"> {
	title: string;
	variant?: ButtonVariant;
	size?: ButtonSize;
	loading?: boolean;
	full?: boolean;
	style?: StyleProp<ViewStyle>;
}

const heights: Record<ButtonSize, number> = { sm: 40, md: 46, lg: 54 };
const LIP = 2;

/** The main action has a 2px darker lip underneath that flattens when pressed. */
export function Button({ title, variant = "default", size = "md", loading, full, disabled, style, ...rest }: ButtonProps) {
	const { colors, fonts, radii } = useTheme();
	const off = disabled || loading;
	const solid = variant === "default" || variant === "destructive";
	const fill = variant === "default" ? colors.primary : variant === "destructive" ? colors.destructive : variant === "secondary" ? colors.secondary : "transparent";
	const edge = variant === "default" ? colors.primaryEdge : variant === "destructive" ? colors.destructive : "transparent";
	const label = variant === "default" ? colors.primaryForeground : solid ? "#ffffff" : variant === "link" ? colors.primary : colors.foreground;
	return (
		<Pressable
			accessibilityRole="button"
			accessibilityState={{ disabled: !!off, busy: !!loading }}
			disabled={off}
			hitSlop={size === "sm" ? 4 : 0}
			{...rest}
			style={({ pressed }) => [
				{
					minHeight: heights[size],
					alignSelf: full ? "stretch" : "flex-start",
					borderRadius: radii[2],
					backgroundColor: fill,
					borderBottomWidth: solid ? (pressed ? 0 : LIP) : 0,
					borderBottomColor: edge,
					marginTop: solid && pressed ? LIP : 0,
					borderWidth: variant === "secondary" ? 1 : 0,
					borderColor: colors.border,
					paddingHorizontal: variant === "link" ? 4 : size === "sm" ? 14 : 20,
					alignItems: "center",
					justifyContent: "center",
					opacity: off ? 0.55 : 1,
				},
				style,
			]}
		>
			<View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
				{loading ? <ActivityIndicator size="small" color={label} /> : null}
				<Text
					style={{ color: label, fontFamily: fonts.ui, fontWeight: "600", fontSize: size === "sm" ? 13.5 : 15, textDecorationLine: variant === "link" ? "underline" : "none" }}
				>
					{title}
				</Text>
			</View>
		</Pressable>
	);
}
