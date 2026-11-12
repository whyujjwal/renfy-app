import type { ReactNode } from "react";
import { Pressable, Switch, View } from "react-native";
import { Button, Input, Sheet, Text } from "@/components/ui";
import { useTheme } from "@/lib/theme";

/** react-native-web paints the "on" thumb from this prop; native ignores it. */
const WEB_THUMB = { activeThumbColor: "#ffffff" } as object;

/** A small round choice (workout length, theme, filters). 40px tall for thumbs. */
/** `selected` is a choice that is on. `emphasis` only colours the chip (an argument's conclusion), with nothing selected. */
export function Chip({ label, selected, emphasis, onPress }: { label: string; selected?: boolean; emphasis?: boolean; onPress: () => void }) {
	const { colors } = useTheme();
	const strong = selected || emphasis;
	return (
		<Pressable
			accessibilityRole="button"
			accessibilityState={emphasis ? undefined : { selected: !!selected }}
			hitSlop={2}
			onPress={onPress}
			style={{
				minHeight: 40,
				paddingHorizontal: 14,
				justifyContent: "center",
				borderRadius: 20,
				borderWidth: 1,
				borderColor: strong ? colors.primary : colors.border,
				backgroundColor: strong ? colors.brandSoft : colors.card,
			}}
		>
			<Text variant="small" style={{ fontWeight: "600", color: strong ? colors.primary : colors.foreground }}>
				{label}
			</Text>
		</Pressable>
	);
}

export function ChipRow({ children }: { children: ReactNode }) {
	return <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{children}</View>;
}

export function SwitchRow({ label, hint, value, onValueChange, disabled }: { label: string; hint?: string; value: boolean; onValueChange: (v: boolean) => void; disabled?: boolean }) {
	const { colors } = useTheme();
	return (
		<View style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 52 }}>
			<View style={{ flex: 1 }}>
				<Text variant="body" style={{ fontWeight: "600" }}>
					{label}
				</Text>
				{hint ? <Text variant="muted">{hint}</Text> : null}
			</View>
			<Switch
				accessibilityLabel={label}
				value={value}
				disabled={disabled}
				onValueChange={onValueChange}
				trackColor={{ false: colors.input, true: colors.primary }}
				thumbColor="#ffffff"
				{...WEB_THUMB}
			/>
		</View>
	);
}

export function SectionTitle({ children }: { children: string }) {
	return (
		<Text variant="heading" accessibilityRole="header" style={{ marginTop: 8 }}>
			{children}
		</Text>
	);
}

/** A confirmation in a sheet (Alert does not work in Expo web). */
export function ConfirmSheet({
	visible,
	title,
	body,
	confirmLabel,
	destructive,
	busy,
	error,
	onConfirm,
	onClose,
	disabled,
	children,
}: {
	visible: boolean;
	title: string;
	body?: string;
	confirmLabel: string;
	destructive?: boolean;
	busy?: boolean;
	error?: string | null;
	onConfirm: () => void;
	onClose: () => void;
	disabled?: boolean;
	children?: ReactNode;
}) {
	return (
		<Sheet visible={visible} onClose={onClose} title={title}>
			{body ? <Text variant="muted">{body}</Text> : null}
			{children}
			{error ? (
				<Text variant="small" tone="destructive" accessibilityRole="alert">
					{error}
				</Text>
			) : null}
			<View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
				<Button title={confirmLabel} variant={destructive ? "destructive" : "default"} loading={busy} disabled={disabled} onPress={onConfirm} />
				<Button title="Cancel" variant="secondary" onPress={onClose} />
			</View>
		</Sheet>
	);
}

export { Input };
