"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useEndpoint, useMutate } from "@renfy/client/react";
import type { ProfileBody, ProfilePage } from "@renfy/core/contract";
import { cleanLink, LINKS_MAX, PROFILE_BLOCKS, type ProfileBlock } from "@renfy/core/profile";
import { Avatar, Button, Field, Input, Spinner, Textarea } from "@/components/ui";
import { AvatarPicker } from "@/components/profile/avatar-picker";
import { BackdropPicker } from "@/components/profile/backdrop-picker";
import { BLOCK_HINTS, BLOCK_LABELS } from "@/components/profile/blocks";
import { cleanHandle, clip, count, dayFull, handleProblem } from "@/components/profile/model";
import { errorText, profileAddress } from "./helpers";
import { SwitchRow } from "./switch";
import { Panel, Status } from "./ui";
import type { ReactNode } from "react";

/** One part of Profile settings: a small label over its panels. */
function Group({ label, children }: { label: string; children: ReactNode }) {
	return (
		<section aria-label={label} data-settings-group={label} className="space-y-3">
			<p className="px-1 text-sm font-medium text-muted-foreground">{label}</p>
			{children}
		</section>
	);
}

/** The learner's own day of a real moment, as "12 November 2026". */
function dayWords(iso: string | null): string {
	const d = iso ? new Date(iso) : null;
	if (!d || Number.isNaN(d.getTime())) return "";
	const pad = (n: number) => String(n).padStart(2, "0");
	return dayFull(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`);
}

const LINK_PROBLEM = "Use a full web address, like github.com/you";
/** Null when a link field can be saved: empty, or an address `cleanLink` accepts. */
const linkProblem = (raw: string): string | null => (raw.trim() === "" || cleanLink(raw) !== null ? null : LINK_PROBLEM);

export function ProfileSection({ site }: { site: string }) {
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
	return <ProfileForm page={page.data} site={site} />;
}

function ProfileForm({ page, site }: { page: ProfilePage; site: string }) {
	const s = page.settings;
	const update = useMutation(useMutate("updateProfile", { invalidates: ["profile", "me"] }));
	const [name, setName] = useState(s.name);
	const [bio, setBio] = useState(s.bio);
	const [handle, setHandle] = useState(s.handle ?? "");
	const [links, setLinks] = useState<string[]>(() => Array.from({ length: LINKS_MAX }, (_, i) => s.links[i] ?? ""));
	const [saved, setSaved] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const writeNote = useMutation(useMutate("writeProfileNote", { invalidates: ["profile", "me"] }));
	const removeNote = useMutation(useMutate("removeProfileNote", { invalidates: ["profile", "me"] }));
	const [noteError, setNoteError] = useState<string | null>(null);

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
	const linkProblems = links.map(linkProblem);
	const newLinks = links.map((l) => cleanLink(l)).filter((l): l is string => l !== null);
	const linksDirty = JSON.stringify([...new Set(newLinks)]) !== JSON.stringify(s.links);
	const dirty = name.trim() !== s.name || bio.trim() !== s.bio || cleaned !== (s.handle ?? "") || linksDirty;
	const canPublish = !!(s.handle ?? "") && !!s.name.trim();

	async function noteCall(run: () => Promise<unknown>, fallback: string) {
		setNoteError(null);
		try {
			await run();
		} catch (e) {
			setNoteError(errorText(e, fallback));
		}
	}
	const noteBusy = writeNote.isPending || removeNote.isPending;
	const note = page.note;

	function toggleBlock(id: ProfileBlock, shown: boolean) {
		const hide = shown ? s.hide.filter((b) => b !== id) : [...s.hide, id];
		void patch({ hiddenBlocks: hide });
	}
	function toggleTrack(id: string, shown: boolean) {
		void patch({ hiddenTrackIds: shown ? s.hiddenTracks.filter((t) => t !== id) : [...s.hiddenTracks, id] });
	}

	return (
		<div className="space-y-8">
			{page.url ? (
				<p className="flex flex-wrap items-baseline gap-x-2 px-1 text-base">
					<span className="text-muted-foreground">Your page is public at</span>
					<span className="break-all font-medium">{page.url.replace(/^https?:\/\//, "")}</span>
					<a href={page.url} target="_blank" rel="noreferrer" className="font-medium text-primary underline-offset-4 hover:underline">
						View your page
					</a>
				</p>
			) : null}

			<Group label="Your page">
				<Panel title="Your public page" intro="A page you can send to anyone. It shows what you choose below and nothing else. It is never listed in search.">
					<form
						className="space-y-4"
						onSubmit={(e) => {
							e.preventDefault();
							if (problem || linkProblems.some(Boolean)) return;
							void patch({ displayName: name.trim(), bio: bio.trim(), handle: cleaned === "" ? null : cleaned, links: [...new Set(newLinks)] });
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
										<span className="font-medium">{profileAddress(handle, site)}</span>
									</p>
								</div>
							)}
						</Field>
						<Field label="Bio" hint={`${140 - bio.length} characters left.`}>
							{(p) => <Textarea {...p} rows={3} value={bio} onChange={(e) => setBio(e.target.value)} maxLength={140} />}
						</Field>
						<fieldset className="space-y-3">
							<legend className="text-base font-medium">Links</legend>
							<p className="text-sm text-muted-foreground">Up to three, shown under your name. Only web addresses starting with https are kept.</p>
							{links.map((value, i) => (
								<Field key={i} label={`Link ${i + 1}`} error={linkProblems[i] ?? null}>
									{(p) => (
										<Input
											{...p}
											value={value}
											onChange={(e) => setLinks((all) => all.map((l, j) => (j === i ? e.target.value : l)))}
											maxLength={200}
											type="text"
											inputMode="url"
											autoCapitalize="none"
											autoCorrect="off"
											spellCheck={false}
											placeholder="github.com/you"
										/>
									)}
								</Field>
							))}
						</fieldset>
						<div className="flex flex-wrap items-center gap-3">
							<Button type="submit" disabled={update.isPending || !dirty || !!problem || linkProblems.some(Boolean)}>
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
					</div>
				</Panel>
			</Group>

			<Group label="Look">
				<Panel title="Your picture" intro="A picture drawn for you. You can change it as often as you like.">
					<div className="flex items-center gap-4">
						<Avatar avatar={s.avatar} size={72} title="Your picture" className="shadow-[0_0_0_1px_var(--rf-border)]" />
						<AvatarPicker current={s.avatar} variant="secondary" size="md" onPick={(avatar) => patch({ avatar })} />
					</div>
				</Panel>

				<Panel title="Your header" intro="What your name sits on at the top of your page. It changes at once, for you and for visitors.">
					<BackdropPicker current={s.backdrop} disabled={update.isPending} onPick={(backdrop) => void patch({ backdrop })} />
				</Panel>
			</Group>

			<Group label="What it shows">
				<Panel title="What the page shows" intro="Turn off anything you would rather keep to yourself. It leaves the page at once.">
					<div className="divide-y divide-border">
						{PROFILE_BLOCKS.map((id) => (
							<SwitchRow key={id} label={BLOCK_LABELS[id]} hint={BLOCK_HINTS[id]} checked={!s.hide.includes(id)} disabled={update.isPending} onChange={(next) => toggleBlock(id, next)} />
						))}
					</div>
					<p className="text-sm text-muted-foreground">The page shows only the takeaways you chose to share.</p>
				</Panel>

				<Panel title="One argument" intro="Pick one argument from your knowledge graph to show on your page. It is the only place a statement from your graph is shown, and only the one you pick.">
					{page.arguments.length === 0 ? (
						<p className="text-base text-muted-foreground">You have no arguments yet. They appear as you learn.</p>
					) : (
						<Field label="Argument to show" hint={s.hide.includes("graph") ? "Your knowledge graph is switched off, so no argument shows until you switch it on." : undefined}>
							{(p) => (
								<select
									{...p}
									value={s.argumentId ?? ""}
									disabled={update.isPending}
									onChange={(e) => void patch({ argumentId: e.target.value === "" ? null : e.target.value })}
									className="h-11 w-full rounded-[9px] border border-input bg-card px-3 text-base text-foreground focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 max-md:text-[16px] md:h-10"
								>
									<option value="">None</option>
									{page.arguments.map((a) => (
										<option key={a.id} value={a.id}>
											{clip(a.conclusion, 90)}
										</option>
									))}
								</select>
							)}
						</Field>
					)}
				</Panel>

				<Panel title="Tracks" intro="A hidden track keeps its name, cover and everything learned in it off the page. It still counts in your sessions, hours and days studied.">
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
			</Group>

			<Group label="The tutor's note">
				<Panel title="The tutor's note" intro="A short reference about what you can do, written by Renfy's tutor from what you have studied. You see it here first. It only goes on your page if you switch it on.">
					{note ? (
						<>
							<div className="space-y-3 rounded-[12px] bg-secondary p-4">
								{note.paragraphs.map((t, i) => (
									<p key={i} className={/^Still building/.test(t) ? "text-base text-muted-foreground" : "text-base"}>
										{t}
									</p>
								))}
							</div>
							<p className="text-sm text-muted-foreground">{`Written from ${count(note.sessions, "session")}${note.at ? ` on ${dayWords(note.at)}` : ""}.`}</p>
							<div className="border-t border-border pt-2">
								<SwitchRow
									label="Show it on my page"
									hint="It leaves your page if you hide or show a track, until you switch it on again."
									checked={s.showNote}
									disabled={update.isPending || noteBusy}
									onChange={(next) => void patch({ showNote: next })}
								/>
							</div>
							<div className="flex flex-wrap items-center gap-2">
								<Button variant="ghost" size="sm" disabled={noteBusy} onClick={() => void noteCall(() => writeNote.mutateAsync({}), "The tutor could not write your note. Please try again.")}>
									{writeNote.isPending ? "Writing" : "Write it again"}
								</Button>
								<Button variant="ghost" size="sm" disabled={noteBusy} onClick={() => void noteCall(() => removeNote.mutateAsync({}), "The note could not be removed. Please try again.")}>
									Remove
								</Button>
							</div>
						</>
					) : (
						<div className="flex flex-wrap items-center gap-3">
							<Button disabled={noteBusy} onClick={() => void noteCall(() => writeNote.mutateAsync({}), "The tutor could not write your note. Please try again.")}>
								{writeNote.isPending ? "Writing" : "Write my note"}
							</Button>
						</div>
					)}
					{noteError ? <Status error={noteError} /> : null}
				</Panel>
			</Group>
		</div>
	);
}
