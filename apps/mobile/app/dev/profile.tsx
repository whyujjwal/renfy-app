import { useState } from "react";
import { ScrollView, View } from "react-native";
import { Redirect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { ProfileBackdrop, PublicProfile } from "@renfy/core/profile";
import { Chips, Text } from "@/components/ui";
import { ThemeProvider, useTheme } from "@/lib/theme";
import { AvatarSheet } from "@/components/profile/AvatarSheet";
import { EditSheet } from "@/components/profile/EditSheet";
import { BACKDROPS } from "@/components/profile/logic";
import { webBase } from "@/components/profile/model";
import { ProfileBody } from "@/components/profile/ProfileBody";
import { EMPTY_SAMPLE, SAMPLE_PROFILE, SPARSE_SAMPLE } from "@/components/profile/sample";

const SAMPLES = { full: SAMPLE_PROFILE, sparse: SPARSE_SAMPLE, empty: EMPTY_SAMPLE } as const;
type Which = keyof typeof SAMPLES;

const FAKE_PAGE = {
	settings: { name: "", bio: "", public: true, hide: [], hiddenTracks: [], sharedTakeaways: [], avatar: "m4y4ok4f0r", links: [], argumentId: null, backdrop: "plain" as const, showNote: false, handle: "maya" },
	view: { tracks: [{ id: "t1", title: "Operating Systems: Three Easy Pieces", done: 31, total: 51, line: "", lastActiveOn: null }] },
};
const noSave = { isPending: false, mutateAsync: async () => undefined };

type Mode = "light" | "dark";

function Preview({ mode, setMode }: { mode: Mode; setMode: (m: Mode) => void }) {
	const { colors } = useTheme();
	const insets = useSafeAreaInsets();
	const [which, setWhich] = useState<Which>("full");
	const [backdrop, setBackdrop] = useState<ProfileBackdrop>("plain");
	const [editing, setEditing] = useState(false);
	const [picking, setPicking] = useState(false);
	const base = SAMPLES[which];
	const { backdrop: _drop, ...rest } = base;
	const show: PublicProfile = backdrop === "plain" ? rest : { ...rest, backdrop };
	return (
		<View style={{ flex: 1, backgroundColor: colors.background }}>
				<View style={{ paddingTop: insets.top + 8, paddingHorizontal: 12, gap: 8, backgroundColor: colors.card }}>
					<Text variant="small" style={{ fontWeight: "600" }}>
						Profile preview (development only, no network)
					</Text>
					<ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingBottom: 8 }}>
						<Chips label="Learner" value={which} onChange={setWhich} options={[{ value: "full", label: "Full" }, { value: "sparse", label: "A few days in" }, { value: "empty", label: "Empty" }]} />
						<Chips label="Header" value={backdrop} onChange={setBackdrop} options={BACKDROPS.map((b) => ({ value: b.value, label: b.label }))} />
						<Chips label="Theme" value={mode} onChange={setMode} options={[{ value: "light", label: "Light" }, { value: "dark", label: "Dark" }]} />
					</ScrollView>
				</View>
				<ProfileBody
					show={show}
					handle="maya"
					live
					url="https://renfy.org/u/maya"
					base={webBase("https://renfy.org/u/maya")}
					allOff={false}
					saveFailed={false}
					top={0}
					onEdit={() => setEditing(true)}
					onSettings={() => undefined}
					onShare={() => undefined}
					onChangePicture={() => setPicking(true)}
					onGoTracks={() => undefined}
				/>
				<EditSheet key={String(editing)} page={FAKE_PAGE} visible={editing} onClose={() => setEditing(false)} save={noSave} />
				<AvatarSheet visible={picking} current={show.avatar} onPick={async () => true} onClose={() => setPicking(false)} />
			</View>
	);
}

function Shell() {
	const [mode, setMode] = useState<Mode>("light");
	return (
		<ThemeProvider preference={mode}>
			<Preview mode={mode} setMode={setMode} />
		</ThemeProvider>
	);
}

/** Looks at the profile page on made-up learners, with no account and no network. Development builds only. */
export default function DevProfile() {
	if (!__DEV__) return <Redirect href="/" />;
	return <Shell />;
}
