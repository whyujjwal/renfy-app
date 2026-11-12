"use client";

import Link from "next/link";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useEndpoint, useMutate } from "@renfy/client/react";
import type { ProfileBody, ProfilePage } from "@renfy/core/contract";
import type { ProfileBlock } from "@renfy/core/profile";
import { Button, Field, Input, Spinner, Textarea } from "@/components/ui";
import { cleanHandle, handleProblem } from "@/components/profile/model";
import { errorText, profileAddress } from "./helpers";
import { SwitchRow } from "./switch";
import { Panel, Status } from "./ui";

const BLOCKS: Array<{ id: ProfileBlock; label: string; hint: string }> = [
	{ id: "topics", label: "What I know", hint: "Topics and how well they have stuck." },
	{ id: "calibration", label: "How sure I am", hint: "One sentence on how your confidence matches your results." },
	{ id: "tracks", label: "In the gym right now", hint: "Tracks you worked on in the last 30 days." },
	{ id: "map", label: "My map", hint: "The dots, one per topic." },
	{ id: "takeaways", label: "In my own words", hint: "Only takeaways you share from the Notebook." },
	{ id: "calendar", label: "Showing up", hint: "The calendar of days you studied." },
];

export function ProfileSection() {
	const page = useEndpoint("profile");
	if (page.isPending) {
		return (
			<div className="flex justify-center py-16">
				<Spinner className="size-6" />
			</div>
		);
	}
	if (page.isError || !page.data) {
		return <p className="rounded-2xl border border-dashed border-input p-6 text-base text-muted-foreground">Your profile settings could not load. Check your connection and try again.</p>;
	}
	return <ProfileForm page={page.data} />;
}

function ProfileForm({ page }: { page: ProfilePage }) {
	const s = page.settings;
	const update = useMutation(useMutate("updateProfile", { invalidates: ["profile", "me"] }));
	const [name, setName] = useState(s.name);
	const [bio, setBio] = useState(s.bio);
	const [handle, setHandle] = useState(s.handle ?? "");
	const [saved, setSaved] = useState(false);
	const [error, setError] = useState<string | null>(null);

	async function patch(body: ProfileBody): Promise<boolean> {
		setError(null);
		setSaved(false);
		try {
			await update.mutateAsync({ body });
			setSaved(true);
			return true;
		} catch (e) {
			setError(errorText(e, "That did not save. Please try again."));
			return false;
		}
	}

	const problem = handleProblem(handle);
	const cleaned = cleanHandle(handle);
	const dirty = name.trim() !== s.name || bio.trim() !== s.bio || cleaned !== (s.handle ?? "");
	const canPublish = !!(s.handle ?? "") && !!s.name.trim();

	function toggleBlock(id: ProfileBlock, shown: boolean) {
		const hide = shown ? s.hide.filter((b) => b !== id) : [...s.hide, id];
		void patch({ hiddenBlocks: hide });
	}
	function toggleTrack(id: string, shown: boolean) {
		void patch({ hiddenTrackIds: shown ? s.hiddenTracks.filter((t) => t !== id) : [...s.hiddenTracks, id] });
	}

	return (
		<div className="space-y-4">
			<Panel title="Your public page" intro="A page you can send to anyone. It shows what you choose below and nothing else. It is never listed in search.">
				<form
					className="space-y-4"
					onSubmit={(e) => {
						e.preventDefault();
						if (problem) return;
						void patch({ displayName: name.trim(), bio: bio.trim(), handle: cleaned === "" ? null : cleaned });
					}}
				>
					<Field label="Display name" hint="Shown at the top of the page. This is not your sign-in name.">
						{(p) => <Input {...p} value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />}
					</Field>
					<Field label="Address" hint={problem ?? "Letters, numbers and dashes."} error={problem}>
						{(p) => (
							<div className="space-y-2">
								<Input {...p} value={handle} onChange={(e) => setHandle(e.target.value)} maxLength={31} autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="your-name" />
								<p className="break-all text-base">
									<span className="text-muted-foreground">Your page will be at </span>
									<span className="font-medium">{profileAddress(handle)}</span>
								</p>
							</div>
						)}
					</Field>
					<Field label="Bio" hint={`${140 - bio.length} characters left.`}>
						{(p) => <Textarea {...p} rows={3} value={bio} onChange={(e) => setBio(e.target.value)} maxLength={140} />}
					</Field>
					<div className="flex flex-wrap items-center gap-3">
						<Button type="submit" disabled={update.isPending || !dirty || !!problem}>
							{update.isPending ? "Saving" : "Save"}
						</Button>
						<Status saved={saved} error={error} />
					</div>
				</form>
				<div className="border-t border-border pt-2">
					<SwitchRow
						label="Make my page public"
						hint={canPublish ? "Anyone with the link can see it." : "Add a display name and an address, save them, then turn this on."}
						checked={s.public}
						disabled={update.isPending || (!s.public && !canPublish)}
						onChange={(next) => void patch({ isPublic: next })}
					/>
					{s.public && page.url ? (
						<p className="pb-1 text-base">
							<a href={page.url} target="_blank" rel="noreferrer" className="break-all font-medium text-primary underline-offset-4 hover:underline">
								{page.url.replace(/^https?:\/\//, "")}
							</a>
						</p>
					) : null}
				</div>
			</Panel>

			<Panel title="What the page shows" intro="Turn off anything you would rather keep to yourself.">
				<div className="divide-y divide-border">
					{BLOCKS.map((b) => (
						<SwitchRow key={b.id} label={b.label} hint={b.hint} checked={!s.hide.includes(b.id)} disabled={update.isPending} onChange={(next) => toggleBlock(b.id, next)} />
					))}
				</div>
				<p className="text-sm text-muted-foreground">
					Choose which takeaways to share in the{" "}
					<Link href="/notebook" className="font-medium text-primary underline-offset-4 hover:underline">
						Notebook
					</Link>
					.
				</p>
			</Panel>

			<Panel title="Tracks" intro="A hidden track keeps its topics, dots and progress off the page.">
				{page.view.tracks.length === 0 ? (
					<p className="text-base text-muted-foreground">You have no tracks yet. Add one and it shows up here.</p>
				) : (
					<div className="divide-y divide-border">
						{page.view.tracks.map((t) => (
							<SwitchRow key={t.id} label={t.title} hint={`${t.done} of ${t.total} done`} checked={!s.hiddenTracks.includes(t.id)} disabled={update.isPending} onChange={(next) => toggleTrack(t.id, next)} />
						))}
					</div>
				)}
			</Panel>
		</div>
	);
}
