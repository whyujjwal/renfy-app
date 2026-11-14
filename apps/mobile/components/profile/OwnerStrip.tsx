import { View } from "react-native";
import { Button, Text } from "@/components/ui";
import { useTheme } from "@/lib/theme";
import { GUTTER } from "./parts";

/** The address as people read it: no scheme. */
const bare = (url: string): string => url.replace(/^https?:\/\//, "");

/**
 * The learner's strip above their page: it says the page is shown as others see it, whether it is public,
 * where it lives, and has the buttons to edit it, share it and open Settings.
 */
export function OwnerStrip({
	live,
	url,
	saveFailed,
	onEdit,
	onSettings,
	onShare,
}: {
	live: boolean;
	url: string | null;
	saveFailed: boolean;
	onEdit: () => void;
	onSettings: () => void;
	onShare: () => void;
}) {
	const { colors } = useTheme();
	return (
		<View style={{ paddingHorizontal: GUTTER, gap: 12 }}>
			<View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 12, rowGap: 8 }}>
				<Text style={{ fontSize: 15, fontWeight: "600" }}>Your page, as others see it</Text>
				<View style={{ height: 24, paddingHorizontal: 10, borderRadius: 12, justifyContent: "center", backgroundColor: live ? colors.brandSoft : colors.secondary, borderWidth: live ? 0 : 1, borderColor: colors.border }}>
					<Text style={{ fontSize: 12.5, fontWeight: "600", color: live ? colors.primary : colors.mutedForeground }}>{live ? "Public" : "Private"}</Text>
				</View>
			</View>
			{live && url ? (
				<Text variant="mono" selectable style={{ fontSize: 12.5, color: colors.foreground }}>
					{bare(url)}
				</Text>
			) : (
				<Text variant="muted" style={{ fontSize: 13.5, lineHeight: 19 }}>
					Nobody else can see this. Turn on Public page in Edit profile to share it.
				</Text>
			)}
			<View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
				<Button title="Edit profile" size="sm" onPress={onEdit} />
				{live && url ? <Button title="Share link" size="sm" variant="secondary" onPress={onShare} /> : null}
				<Button title="Settings" size="sm" variant="secondary" onPress={onSettings} accessibilityLabel="Open settings" />
			</View>
			{saveFailed ? (
				<Text variant="small" tone="destructive" accessibilityRole="alert">
					That did not save. Please try again.
				</Text>
			) : null}
		</View>
	);
}
