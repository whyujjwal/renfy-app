import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Svg from "react-native-svg";
import type { ProfileBackdrop, PublicNow, PublicProfile } from "@renfy/core/profile";
import { linkLabel } from "@renfy/core/profile";
import { Button, Text, TrackCover } from "@/components/ui";
import { COLUMN } from "@/components/common/layout";
import { useTheme } from "@/lib/theme";
import { GlassField } from "./Glass";
import { heroIsDark, nowWhen, PROFILE_INK, safeHref, scaledTicks, SKY_FILL, sinceWords } from "./model";
import { Avatar, GUTTER, HAIR, openUrl, Ticks } from "./parts";

const WHITE = "#ffffff";
const SOFT_WHITE = "rgba(255,255,255,0.9)";
const FROST = "rgba(3,46,77,0.5)";
const FROST_LINE = "rgba(255,255,255,0.3)";

/** The one card of the hero: what they are on now, and the other track they have been in lately. */
function NowCard({ now, today, dark }: { now: PublicNow; today: string; dark: boolean }) {
	const { colors } = useTheme();
	const when = nowWhen(now, today);
	const bar = scaledTicks(now.done, now.total, 14);
	const soft = dark ? SOFT_WHITE : colors.mutedForeground;
	const strong = dark ? WHITE : colors.foreground;
	return (
		<View style={{ borderRadius: 22, padding: 16, backgroundColor: dark ? FROST : colors.card, borderWidth: 1, borderColor: dark ? FROST_LINE : colors.border }}>
			<View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, paddingHorizontal: 6, paddingTop: 2, paddingBottom: 12 }}>
				<View style={{ flexDirection: "row", alignItems: "center", gap: 9 }}>
					<View style={{ width: 14, height: 14, borderRadius: 7, alignItems: "center", justifyContent: "center", backgroundColor: dark ? "rgba(255,255,255,0.35)" : colors.nowSoft }}>
						<View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.now }} />
					</View>
					<Text style={{ fontSize: 15, fontWeight: "500", color: strong }}>Learning now</Text>
				</View>
				{when ? <Text variant="mono" style={{ fontSize: 14, color: soft }}>{when}</Text> : null}
			</View>
			<View style={{ flexDirection: "row", alignItems: "center", gap: 14, borderRadius: 13, padding: 14, backgroundColor: dark ? "rgba(255,255,255,0.14)" : colors.secondary }}>
				<View style={{ width: 62, height: 82, overflow: "hidden", borderTopLeftRadius: 3, borderBottomLeftRadius: 3, borderTopRightRadius: 6, borderBottomRightRadius: 6 }}>
					<TrackCover id={now.cover} variant="shelf" />
					<View pointerEvents="none" style={{ position: "absolute", top: 0, bottom: 0, left: 0, width: 4, backgroundColor: "rgba(6,44,64,0.14)" }} />
				</View>
				<View style={{ flex: 1, minWidth: 0 }}>
					<Text style={{ fontSize: 15.5, lineHeight: 19, fontWeight: "600", letterSpacing: -0.2, color: strong }}>{now.title}</Text>
					{now.at ? <Text style={{ marginTop: 3, fontSize: 13.5, lineHeight: 18, color: soft }}>{now.at}</Text> : null}
					<View style={{ marginTop: 9, flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 10, rowGap: 4 }}>
						<Ticks tone={dark ? "glass" : "page"} total={bar.total} done={bar.done} />
						<Text variant="mono" style={{ fontSize: 14, color: soft }}>{`${now.done} of ${now.total}`}</Text>
					</View>
				</View>
			</View>
			{now.also ? (
				<View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 12, paddingHorizontal: 6, paddingTop: 12 }}>
					<Text style={{ flex: 1, fontSize: 13.5, lineHeight: 18, color: soft }}>{`Also on: ${now.also.title}`}</Text>
					<Text variant="mono" style={{ fontSize: 14, color: dark ? WHITE : colors.mutedForeground }}>{`${now.also.done} of ${now.also.total}`}</Text>
				</View>
			) : null}
		</View>
	);
}

/**
 * Who this is: the picture, name, handle, bio and links, and, when they are learning something, the card
 * for it, on the background the learner chose. The field runs edge to edge; the words sit in the column.
 */
export function Hero({ data, handle, today, backdrop, onChangePicture }: { data: PublicProfile; handle: string | null; today: string; backdrop: ProfileBackdrop; onChangePicture: () => void }) {
	const { colors, scheme } = useTheme();
	const [box, setBox] = useState({ w: 0, h: 0 });
	const dark = heroIsDark(backdrop);
	const soft = dark ? SOFT_WHITE : colors.mutedForeground;
	const ink = dark ? WHITE : colors.foreground;
	const fill = backdrop === "paper" ? PROFILE_INK[scheme].graph : backdrop === "sky" ? SKY_FILL[scheme] : backdrop === "glass" ? colors.brand : colors.background;
	const meta = [handle ? `@${handle}` : "", sinceWords(data.since)].filter(Boolean).join(" · ");
	const links = data.links.flatMap((url) => {
		const href = safeHref(url);
		return href ? [{ href, label: linkLabel(url) }] : [];
	});
	return (
		<View
			onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
			style={{ backgroundColor: fill, overflow: "hidden", borderBottomWidth: dark ? 0 : HAIR, borderBottomColor: colors.border, marginTop: 6 }}
		>
			{backdrop === "glass" && box.w > 0 ? (
				<View pointerEvents="none" style={StyleSheet.absoluteFill}>
					<Svg width={box.w} height={box.h}>
						<GlassField w={box.w} h={box.h} dark={scheme === "dark"} />
					</Svg>
				</View>
			) : null}
			<View style={[COLUMN, { paddingHorizontal: GUTTER, paddingTop: 24, paddingBottom: dark ? 24 : 32, gap: 20 }]}>
				<View style={{ gap: 12 }}>
					<View style={{ alignSelf: "flex-start" }}>
						<View style={{ width: 56, height: 56 }}>
							<Avatar avatar={data.avatar} size={56} />
							<View pointerEvents="none" style={{ position: "absolute", top: dark ? -4 : 0, left: dark ? -4 : 0, right: dark ? -4 : 0, bottom: dark ? -4 : 0, borderRadius: 32, borderWidth: dark ? 4 : 1, borderColor: dark ? "rgba(255,255,255,0.28)" : colors.border }} />
						</View>
						<View style={{ marginTop: 12 }}>
							{dark ? (
								<Pressable accessibilityRole="button" accessibilityLabel="Change picture" onPress={onChangePicture} hitSlop={4} style={{ minHeight: 36, paddingHorizontal: 14, borderRadius: 999, alignItems: "center", justifyContent: "center", backgroundColor: FROST, borderWidth: 1, borderColor: FROST_LINE }}>
									<Text style={{ fontSize: 13.5, fontWeight: "600", color: WHITE }}>Change picture</Text>
								</Pressable>
							) : (
								<Button title="Change picture" variant="secondary" size="sm" onPress={onChangePicture} />
							)}
						</View>
					</View>
					<View>
						<Text
							accessibilityRole="header"
							style={{ fontSize: 38, lineHeight: 39, fontWeight: "500", letterSpacing: -1.7, color: ink, ...(dark ? { textShadowColor: "rgba(3,70,120,0.35)", textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 30 } : null) }}
						>
							{data.name || handle || "Learner"}
						</Text>
						{meta ? <Text style={{ marginTop: 8, fontSize: 14.5, lineHeight: 20, color: soft }}>{meta}</Text> : null}
						{data.bio ? <Text style={{ marginTop: 12, fontSize: 15.5, lineHeight: 22.5, color: ink }}>{data.bio}</Text> : null}
						{links.length > 0 ? (
							<View style={{ marginTop: 16, flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
								{links.map((l) => (
									<Pressable
										key={l.href}
										accessibilityRole="link"
										accessibilityLabel={l.label}
										onPress={() => openUrl(l.href)}
										hitSlop={6}
										style={{ height: 30, paddingHorizontal: 13, borderRadius: 999, justifyContent: "center", backgroundColor: dark ? FROST : colors.card, borderWidth: 1, borderColor: dark ? FROST_LINE : colors.border }}
									>
										<Text style={{ fontSize: 13, color: ink }}>{l.label}</Text>
									</Pressable>
								))}
							</View>
						) : null}
					</View>
				</View>
				{data.now ? <NowCard now={data.now} today={today} dark={dark} /> : null}
			</View>
		</View>
	);
}
