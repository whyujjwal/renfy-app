import { useEffect, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { Button, Sheet, Text } from "@/components/ui";
import { useTheme } from "@/lib/theme";
import { freshAvatars } from "./model";
import { Avatar } from "./parts";

/**
 * "Choose a picture": eight generated pictures four across. Tapping one saves it at once and closes the
 * sheet. `onPick` says whether it saved; if it did not, the sheet stays open and says so.
 */
export function AvatarSheet({ visible, current, onPick, onClose }: { visible: boolean; current: string; onPick: (key: string) => Promise<boolean>; onClose: () => void }) {
	const { colors } = useTheme();
	const [keys, setKeys] = useState<string[]>([]);
	const [busy, setBusy] = useState<string | null>(null);
	const [failed, setFailed] = useState(false);

	// Made when the sheet opens, so the picture keys are new every time.
	useEffect(() => {
		if (visible) {
			setKeys(freshAvatars([current]));
			setFailed(false);
			setBusy(null);
		}
	}, [visible, current]);

	async function pick(key: string) {
		setBusy(key);
		setFailed(false);
		const saved = await onPick(key);
		setBusy(null);
		if (saved) onClose();
		else setFailed(true);
	}

	return (
		<Sheet visible={visible} onClose={onClose} title="Choose a picture">
			<Text variant="muted">Pick the one you like, or show more.</Text>
			<ScrollView style={{ maxHeight: 320 }} contentContainerStyle={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 12 }}>
				{keys.map((key, i) => (
					<Pressable
						key={key}
						accessibilityRole="button"
						accessibilityLabel={`Use picture ${i + 1}`}
						disabled={busy !== null}
						onPress={() => void pick(key)}
						style={{ width: "22.5%", aspectRatio: 1, borderRadius: 999, padding: 2, opacity: busy !== null && busy !== key ? 0.5 : 1, borderWidth: 2, borderColor: busy === key ? colors.primary : "transparent" }}
					>
						<Avatar avatar={key} size={64} style={{ width: "100%", height: "100%" }} />
					</Pressable>
				))}
			</ScrollView>
			{failed ? (
				<Text variant="small" tone="destructive" accessibilityRole="alert">
					That did not save. Please try again.
				</Text>
			) : null}
			<View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
				<Button title="Show more" variant="secondary" disabled={busy !== null} onPress={() => setKeys((k) => [...k, ...freshAvatars([current, ...k])])} />
				<Button title="Cancel" variant="ghost" onPress={onClose} />
			</View>
		</Sheet>
	);
}
