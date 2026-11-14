import { useState } from "react";
import { View } from "react-native";
import type { ProfileBody, ProfilePage } from "@renfy/core/contract";
import { Button, Input, KSheet, Text } from "@/components/ui";
import { SwitchRow } from "@/components/settings/parts";
import { BackdropPicker } from "./BackdropPicker";
import { BLOCKS, formFrom, handleError, profilePatch, toggleBlock, toggleTrack, type ProfileForm } from "./logic";

/** What the sheet needs of the save: the real screen's mutation, or nothing at all in the preview. */
export interface Saver {
	mutateAsync: (vars: { body: ProfileBody }) => Promise<unknown>;
	isPending: boolean;
}

function Label({ children }: { children: string }) {
	return (
		<Text variant="small" style={{ fontWeight: "600", marginTop: 8 }}>
			{children}
		</Text>
	);
}

/** Edit profile: name, about, address, whether the page is public, the header, what the page shows, and which tracks. All saved together. */
export function EditSheet({ page, visible, onClose, save }: { page: Pick<ProfilePage, "settings"> & { view: Pick<ProfilePage["view"], "tracks"> }; visible: boolean; onClose: () => void; save: Saver }) {
	const original = formFrom(page.settings);
	const [form, setForm] = useState<ProfileForm>(original);
	const [error, setError] = useState<string | null>(null);
	const hErr = handleError(form.handle);
	const tracks = page.view.tracks;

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
		<KSheet visible={visible} onClose={onClose} title="Edit your profile">
			<Input label="Name" value={form.name} onChangeText={(name) => setForm({ ...form, name })} maxLength={60} />
			<Input label="About you" value={form.bio} onChangeText={(bio) => setForm({ ...form, bio })} maxLength={140} multiline />
			<Input label="Address" value={form.handle} onChangeText={(handle) => setForm({ ...form, handle })} autoCapitalize="none" autoCorrect={false} error={hErr ?? undefined} maxLength={30} />
			<SwitchRow label="Public page" hint="Anyone with the link can see it." value={form.isPublic} onValueChange={(isPublic) => setForm({ ...form, isPublic })} />
			<Label>Your header</Label>
			<BackdropPicker current={form.backdrop} onPick={(backdrop) => setForm({ ...form, backdrop })} />
			<Label>What the page shows</Label>
			{BLOCKS.map((b) => (
				<SwitchRow key={b.value} label={b.label} value={!form.hide.includes(b.value)} onValueChange={(shown) => setForm({ ...form, hide: toggleBlock(form.hide, b.value, shown) })} />
			))}
			{tracks.length > 0 ? (
				<>
					<Label>Tracks on the page</Label>
					{tracks.map((t) => (
						<SwitchRow key={t.id} label={t.title} hint={`${t.done} of ${t.total} done`} value={!form.hiddenTracks.includes(t.id)} onValueChange={(shown) => setForm({ ...form, hiddenTracks: toggleTrack(form.hiddenTracks, t.id, shown) })} />
					))}
				</>
			) : null}
			{error ? (
				<Text variant="small" tone="destructive" accessibilityRole="alert">
					{error}
				</Text>
			) : null}
			<View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
				<Button title="Save" loading={save.isPending} onPress={() => void submit()} />
				<Button title="Cancel" variant="secondary" onPress={onClose} />
			</View>
		</KSheet>
	);
}
