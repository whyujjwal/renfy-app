import { useState } from "react";
import { TextInput, View, type TextInputProps } from "react-native";
import { useTheme } from "@/lib/theme";
import { Text } from "./Text";

export interface InputProps extends TextInputProps {
	label?: string;
	error?: string;
}

export function Input({ label, error, style, multiline, onFocus, onBlur, ...rest }: InputProps) {
	const { colors, fonts, radii } = useTheme();
	const [focused, setFocused] = useState(false);
	return (
		<View style={{ gap: 6 }}>
			{label ? (
				<Text variant="small" style={{ fontWeight: "600" }}>
					{label}
				</Text>
			) : null}
			<TextInput
				accessibilityLabel={label}
				placeholderTextColor={colors.mutedForeground}
				multiline={multiline}
				{...rest}
				onFocus={(e) => {
					setFocused(true);
					onFocus?.(e);
				}}
				onBlur={(e) => {
					setFocused(false);
					onBlur?.(e);
				}}
				style={[
					{
						minHeight: multiline ? 96 : 48,
						borderRadius: radii[2],
						borderWidth: 1,
						borderColor: error ? colors.destructive : focused ? colors.primary : colors.input,
						backgroundColor: colors.card,
						color: colors.foreground,
						fontFamily: fonts.ui,
						fontSize: 16,
						paddingHorizontal: 14,
						paddingVertical: multiline ? 12 : 0,
						textAlignVertical: multiline ? "top" : "center",
					},
					style,
				]}
			/>
			{error ? (
				<Text variant="small" tone="destructive" accessibilityRole="alert">
					{error}
				</Text>
			) : null}
		</View>
	);
}
