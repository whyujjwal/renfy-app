import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { PublicProfile } from "@renfy/core/profile";
import { Button, EmptyState } from "@/components/ui";
import { COLUMN } from "@/components/common/layout";
import { useTheme } from "@/lib/theme";
import { Hero } from "./Hero";
import { KnowSection } from "./Know";
import { isEmptyProfile } from "./model";
import { OwnerStrip } from "./OwnerStrip";
import { LatelySection, DaysSection, NoteSection, NumbersRow, ShelfSection, TakeawaysSection, WorkSection } from "./Sections";

export interface ProfileBodyProps {
	/** The page as visitors see it, with the learner's name already settled. */
	show: PublicProfile;
	handle: string | null;
	live: boolean;
	/** The public address while the page is live. */
	url: string | null;
	/** The web address links are built on. */
	base: string;
	/** Every block is switched off. */
	allOff: boolean;
	saveFailed: boolean;
	/** Space above the owner strip. The screen passes the safe-area top; the preview draws its own bar above. */
	top?: number;
	onEdit: () => void;
	onSettings: () => void;
	onShare: () => void;
	onChangePicture: () => void;
	onGoTracks: () => void;
}

/**
 * The learner's page, from the public file: the owner strip, the hero on the learner's header, then the
 * sections in the web's order. It takes everything as props, so the real screen and the dev preview draw it
 * the same. The hero field runs edge to edge; everything else sits in an 18 point gutter inside a column.
 */
export function ProfileBody(p: ProfileBodyProps) {
	const { colors } = useTheme();
	const insets = useSafeAreaInsets();
	const top = p.top ?? insets.top;
	const today = p.show.builtOn;
	const empty = isEmptyProfile(p.show);
	return (
		<ScrollView
			style={{ flex: 1, backgroundColor: colors.background }}
			contentContainerStyle={{ paddingTop: top + 8, paddingBottom: insets.bottom + 40 }}
		>
			<View style={COLUMN}>
				<OwnerStrip live={p.live} url={p.url} saveFailed={p.saveFailed} onEdit={p.onEdit} onSettings={p.onSettings} onShare={p.onShare} />
			</View>
			<Hero data={p.show} handle={p.handle} today={today} backdrop={p.show.backdrop ?? "plain"} onChangePicture={p.onChangePicture} />
			{empty ? (
				<View style={[COLUMN, { paddingHorizontal: 18 }]}>
					{p.allOff ? (
						<EmptyState title="Everything is switched off" body="Switch a block on in Edit profile to show it." />
					) : (
						<EmptyState title="Nothing to show yet" body="Finish a section or two and your page starts to fill in." action="Go to your tracks" onAction={p.onGoTracks} />
					)}
				</View>
			) : (
				<View style={COLUMN}>
					{p.show.numbers ? <NumbersRow numbers={p.show.numbers} /> : null}
					<DaysSection data={p.show} />
					<ShelfSection data={p.show} today={today} handle={p.handle} base={p.base} />
					<KnowSection data={p.show} />
					<TakeawaysSection data={p.show} today={today} />
					<WorkSection data={p.show} today={today} />
					<NoteSection data={p.show} />
					<LatelySection data={p.show} today={today} />
				</View>
			)}
			<View style={[COLUMN, { paddingHorizontal: 18, paddingTop: 36 }]}>
				<Button title="Settings" variant="secondary" onPress={p.onSettings} accessibilityLabel="Open settings" />
			</View>
		</ScrollView>
	);
}

/** A calm stand-in for the hero while the page loads: a muted circle and two muted bars. */
export function ProfileSkeleton({ top }: { top?: number }) {
	const { colors } = useTheme();
	const insets = useSafeAreaInsets();
	const bar = { backgroundColor: colors.accent, borderRadius: 6 } as const;
	return (
		<View accessible accessibilityLabel="Loading your profile" accessibilityRole="progressbar" style={{ flex: 1, backgroundColor: colors.background, paddingTop: (top ?? insets.top) + 8 }}>
			<View style={[COLUMN, { paddingHorizontal: 18, paddingTop: 30, gap: 14 }]}>
				<View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: colors.accent }} />
				<View style={[bar, { width: "62%", height: 34 }]} />
				<View style={[bar, { width: "38%", height: 14 }]} />
			</View>
		</View>
	);
}
