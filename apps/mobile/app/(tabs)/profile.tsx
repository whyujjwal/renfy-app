import { useMemo, useState } from "react";
import { Share, View } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useMutation } from "@tanstack/react-query";
import { useEndpoint, useMutate } from "@renfy/client/react";
import { PROFILE_BLOCKS } from "@renfy/core/profile";
import { Button, EmptyState, Text } from "@/components/ui";
import { COLUMN } from "@/components/common/layout";
import { useTheme } from "@/lib/theme";
import { AvatarSheet } from "@/components/profile/AvatarSheet";
import { EditSheet } from "@/components/profile/EditSheet";
import { webBase } from "@/components/profile/model";
import { ProfileBody, ProfileSkeleton } from "@/components/profile/ProfileBody";

/**
 * The learner's own page, drawn from `ProfilePage.show` (what visitors see) exactly as the web draws it.
 * The one thing read from `view` is the list of tracks in Edit profile, because `show` carries no track ids.
 */
export default function ProfileScreen() {
	const router = useRouter();
	const { colors } = useTheme();
	const insets = useSafeAreaInsets();
	const page = useEndpoint("profile");
	const me = useEndpoint("me");
	const update = useMutation(useMutate("updateProfile", { invalidates: ["profile"] }));
	const [editing, setEditing] = useState(false);
	const [picking, setPicking] = useState(false);
	const data = page.data;
	const handle = data?.settings.handle ?? null;
	const show = useMemo(() => {
		if (!data) return null;
		return { ...data.show, name: data.show.name || me.data?.user.name || handle || "Learner" };
	}, [data, me.data, handle]);

	if (!data || !show) {
		if (page.isError) {
			return (
				<View style={{ flex: 1, backgroundColor: colors.background, paddingTop: insets.top + 24 }}>
					<View style={[COLUMN, { paddingHorizontal: 18 }]}>
						<EmptyState title="Your profile could not load" body="Check your connection and try again. Nothing you have done is lost." action="Try again" onAction={() => void page.refetch()} />
					</View>
				</View>
			);
		}
		return <ProfileSkeleton />;
	}

	const { settings, url } = data;
	const live = settings.public && !!settings.handle && !!url;
	const allOff = PROFILE_BLOCKS.every((b) => settings.hide.includes(b));

	async function pick(avatar: string): Promise<boolean> {
		try {
			await update.mutateAsync({ body: { avatar } });
			return true;
		} catch {
			return false;
		}
	}

	return (
		<>
			<ProfileBody
				show={show}
				handle={handle}
				live={live}
				url={live ? url : null}
				base={webBase(url)}
				allOff={allOff}
				saveFailed={update.isError && !editing && !picking}
				onEdit={() => {
					update.reset();
					setEditing(true);
				}}
				onSettings={() => router.push("/settings")}
				onShare={() => void Share.share({ message: url ?? "" }).catch(() => undefined)}
				onChangePicture={() => {
					update.reset();
					setPicking(true);
				}}
				onGoTracks={() => router.navigate("/")}
			/>
			<EditSheet key={String(editing)} page={data} visible={editing} onClose={() => setEditing(false)} save={update} />
			<AvatarSheet visible={picking} current={settings.avatar} onPick={pick} onClose={() => setPicking(false)} />
		</>
	);
}
