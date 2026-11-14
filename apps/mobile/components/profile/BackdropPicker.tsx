import { Pressable, View } from "react-native";
import Svg from "react-native-svg";
import type { ProfileBackdrop } from "@renfy/core/profile";
import { Text } from "@/components/ui";
import { useTheme } from "@/lib/theme";
import { GlassField } from "./Glass";
import { BACKDROPS } from "./logic";
import { PROFILE_INK, SKY_FILL } from "./model";

/** A header in small: a picture, a name and a line of text on the background, drawn like the web's pf-swatch. */
function Swatch({ id }: { id: ProfileBackdrop }) {
	const { colors, scheme } = useTheme();
	const dark = id === "sky" || id === "glass";
	const ink = dark ? "#ffffff" : colors.foreground;
	const fill = id === "paper" ? PROFILE_INK[scheme].graph : id === "sky" ? SKY_FILL[scheme] : id === "glass" ? colors.brand : colors.background;
	return (
		<View style={{ height: 58, borderRadius: 9, overflow: "hidden", flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, backgroundColor: fill, borderWidth: dark ? 0 : 1, borderColor: colors.border }}>
			{id === "glass" ? (
				<View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}>
					<Svg width="100%" height="100%" viewBox="0 0 160 58" preserveAspectRatio="none">
						<GlassField w={160} h={58} dark={scheme === "dark"} ribs={26} id="pfsw" />
					</Svg>
				</View>
			) : null}
			<View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: ink, opacity: 0.9 }} />
			<View style={{ flex: 1, gap: 5 }}>
				<View style={{ width: "62%", height: 7, borderRadius: 4, backgroundColor: ink }} />
				<View style={{ width: "86%", height: 4, borderRadius: 2, backgroundColor: ink, opacity: 0.6 }} />
			</View>
		</View>
	);
}

/** "Your header": the four backgrounds as small pictures, two across. The choice is saved with the rest of the form. */
export function BackdropPicker({ current, onPick }: { current: ProfileBackdrop; onPick: (b: ProfileBackdrop) => void }) {
	const { colors } = useTheme();
	return (
		<View accessibilityRole="radiogroup" accessibilityLabel="Your header" style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
			{BACKDROPS.map((b) => {
				const chosen = b.value === current;
				return (
					<Pressable
						key={b.value}
						accessibilityRole="radio"
						accessibilityState={{ selected: chosen }}
						accessibilityLabel={`${b.label}. ${b.hint}`}
						onPress={() => onPick(b.value)}
						style={{ width: "47.5%", flexGrow: 1, borderRadius: 14, borderWidth: 1, padding: 8, borderColor: chosen ? colors.primary : colors.border, backgroundColor: chosen ? colors.brandSoft : "transparent" }}
					>
						<Swatch id={b.value} />
						<View style={{ marginTop: 8, paddingHorizontal: 4, flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 8 }}>
							<Text style={{ fontSize: 15, fontWeight: "500" }}>{b.label}</Text>
							{chosen ? <Text style={{ fontSize: 13, fontWeight: "500", color: colors.primary }}>Chosen</Text> : null}
						</View>
						<Text variant="muted" style={{ paddingHorizontal: 4, fontSize: 13, lineHeight: 17 }}>
							{b.hint}
						</Text>
					</Pressable>
				);
			})}
		</View>
	);
}
