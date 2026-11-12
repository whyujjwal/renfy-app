import { useState } from "react";
import { Share, View } from "react-native";
import { useRouter } from "expo-router";
import { useMutation } from "@tanstack/react-query";
import { useEndpoint, useMutate } from "@renfy/client/react";
import type { ProfilePage } from "@renfy/core/contract";
import { TOPIC_LABELS } from "@renfy/core/profile";
import { Button, Card, EmptyState, Input, ProgressBar, Row, Screen, Stage, Text } from "@/components/ui";
import { ConfirmSheet, SectionTitle, SwitchRow } from "@/components/settings/parts";
import { QueryGate } from "@/components/tracks/QueryGate";
import { Calendar } from "@/components/progress/Calendar";
import { gridFromDays } from "@/components/progress/logic";
import { BLOCKS, formFrom, handleError, profilePatch, sinceLine, toggleBlock, type ProfileForm } from "@/components/profile/logic";

function EditSheet({ page, visible, onClose }: { page: ProfilePage; visible: boolean; onClose: () => void }) {
	const original = formFrom(page.settings);
	const [form, setForm] = useState<ProfileForm>(original);
	const [error, setError] = useState<string | null>(null);
	const save = useMutation(useMutate("updateProfile", { invalidates: ["profile"] }));
	const hErr = handleError(form.handle);

	async function submit() {
		if (hErr) {
			setError(hErr);
			return;
		}
		const patch = profilePatch(original, form);
		if (Object.keys(patch).length === 0) {
			onClose();
			return;
		}
		setError(null);
		try {
			await save.mutateAsync({ body: patch });
			onClose();
		} catch (e) {
			const status = (e as { status?: number }).status;
			setError(status === 409 ? "That address is taken. Try another." : "That did not save. Try again.");
		}
	}

	return (
		<ConfirmSheet visible={visible} title="Edit your profile" confirmLabel="Save" busy={save.isPending} error={error} onClose={onClose} onConfirm={submit}>
			<Input label="Name" value={form.name} onChangeText={(name) => setForm({ ...form, name })} maxLength={60} />
			<Input label="About you" value={form.bio} onChangeText={(bio) => setForm({ ...form, bio })} maxLength={140} multiline />
			<Input label="Address" value={form.handle} onChangeText={(handle) => setForm({ ...form, handle })} autoCapitalize="none" autoCorrect={false} error={hErr ?? undefined} maxLength={30} />
			<SwitchRow label="Public page" hint="Anyone with the link can see it." value={form.isPublic} onValueChange={(isPublic) => setForm({ ...form, isPublic })} />
			<Text variant="small" style={{ fontWeight: "600" }}>
				Show on your public page
			</Text>
			{BLOCKS.map((b) => (
				<SwitchRow key={b.value} label={b.label} value={!form.hide.includes(b.value)} onValueChange={(shown) => setForm({ ...form, hide: toggleBlock(form.hide, b.value, shown) })} />
			))}
		</ConfirmSheet>
	);
}

function ProfileBody({ page }: { page: ProfilePage }) {
	const router = useRouter();
	const [editing, setEditing] = useState(false);
	const v = page.view;
	const name = page.settings.name.trim();
	const empty = v.topics.length === 0 && v.tracks.length === 0 && v.takeaways.length === 0;
	return (
		<>
			<Stage
				eyebrow="Profile"
				title={name || "Your profile"}
				body={[page.settings.bio, sinceLine(v.since)].filter(Boolean).join(" ") || "What you know, built from what you have done."}
				action={
					<View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
						<Button title="Edit profile" size="sm" onPress={() => setEditing(true)} />
						{page.url ? <Button title="Share link" size="sm" variant="secondary" onPress={() => void Share.share({ message: page.url! }).catch(() => undefined)} /> : null}
					</View>
				}
			/>
			<Text variant="muted">{page.settings.public && page.url ? `Your page is public at ${page.url}.` : "Only you can see this. Turn on the public page when you want to share it."}</Text>

			{empty ? (
				<EmptyState picture="book" title="Nothing to show yet" body="Your profile fills in as you finish sections and review them." action="Go to your tracks" onAction={() => router.push("/tracks")} />
			) : (
				<>
					{v.topics.length > 0 ? (
						<>
							<SectionTitle>Topics</SectionTitle>
							<Card style={{ gap: 14 }}>
								{v.topics.slice(0, 12).map((t) => (
									<View key={t.id} style={{ gap: 6 }}>
										<View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
											<Text variant="body" style={{ flex: 1 }} numberOfLines={2}>
												{t.name}
											</Text>
											<Text variant="small" tone="muted">
												{TOPIC_LABELS[t.label]}
											</Text>
										</View>
										<ProgressBar value={t.strength} />
									</View>
								))}
							</Card>
						</>
					) : null}
					{v.calibration ? (
						<Card style={{ gap: 4 }}>
							<Text variant="heading">How well you know what you know</Text>
							<Text variant="muted">{v.calibration.sentence}</Text>
						</Card>
					) : v.calibrationHint ? (
						<Text variant="muted">{v.calibrationHint}</Text>
					) : null}
					{v.tracks.length > 0 ? (
						<>
							<SectionTitle>Tracks</SectionTitle>
							<Card>
								{v.tracks.map((t, i) => (
									<Row key={t.id} title={t.title} detail={t.line} last={i === v.tracks.length - 1} onPress={() => router.push(`/track/${t.id}`)} />
								))}
							</Card>
						</>
					) : null}
					<SectionTitle>Showing up</SectionTitle>
					<Card>
						<Calendar weeks={gridFromDays(v.days, v.builtOn)} label="Days you studied over the last 26 weeks" />
					</Card>
					{v.takeaways.length > 0 ? (
						<Text variant="muted">{v.takeaways.length === 1 ? "1 takeaway is in your notebook." : `${v.takeaways.length} takeaways are in your notebook.`}</Text>
					) : null}
				</>
			)}
			<Button
				title="Settings"
				variant="secondary"
				onPress={() => router.push("/settings")}
				accessibilityLabel="Open settings"
			/>
			<EditSheet key={String(editing)} page={page} visible={editing} onClose={() => setEditing(false)} />
		</>
	);
}

export default function ProfileScreen() {
	const query = useEndpoint("profile");
	return (
		<Screen tabs>
			<QueryGate query={query}>{(page) => <ProfileBody page={page} />}</QueryGate>
		</Screen>
	);
}
