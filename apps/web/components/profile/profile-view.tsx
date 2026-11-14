"use client";

import { useMemo } from "react";
import { useMutation } from "@tanstack/react-query";
import { useEndpoint, useMutate } from "@renfy/client/react";
import { PROFILE_BLOCKS, type ProfileBlock } from "@renfy/core/profile";
import { EmptyState, LinkButton, PageLoading } from "@/components/ui";
import { AvatarPicker } from "./avatar-picker";
import { backdropOf, heroIsDark, ProfileHero } from "./hero";
import { OwnerBar } from "./owner-bar";
import { isEmptyProfile, ProfileSections } from "./sections";

/**
 * The learner's own page: the public page exactly as visitors see it (or would see it), with a strip
 * above it to switch blocks on and off and to change the picture. Everything is saved the moment it changes.
 */
export function ProfileView() {
	const page = useEndpoint("profile");
	const me = useEndpoint("me");
	const update = useMutation(useMutate("updateProfile", { invalidates: ["profile", "me"] }));
	const show = useMemo(() => {
		if (!page.data) return null;
		const name = page.data.show.name || me.data?.user.name || "";
		return { ...page.data.show, name };
	}, [page.data, me.data]);

	if (page.isPending) return <PageLoading label="Loading your profile" className="space-y-4" />;
	if (page.isError || !page.data || !show) {
		return (
			<EmptyState title="Your profile could not load" action={<LinkButton href="/tracks" variant="secondary">Back to your tracks</LinkButton>}>
				Check your connection and try again. Nothing you have done is lost.
			</EmptyState>
		);
	}

	const { settings, url } = page.data;
	const live = settings.public && !!settings.handle && !!url;
	const today = show.builtOn;
	const allOff = PROFILE_BLOCKS.every((b) => settings.hide.includes(b));

	function toggle(id: ProfileBlock, shown: boolean) {
		const hide = shown ? settings.hide.filter((b) => b !== id) : [...settings.hide, id];
		update.mutate({ body: { hiddenBlocks: hide } });
	}
	async function pick(avatar: string): Promise<boolean> {
		try {
			await update.mutateAsync({ body: { avatar } });
			return true;
		} catch {
			return false;
		}
	}

	return (
		<div className="@container overflow-hidden rounded-2xl border border-border bg-background">
			<OwnerBar live={live} url={live ? url : null} name={show.name} hidden={settings.hide} busy={update.isPending} onToggle={toggle} />
			{update.isError ? (
				<p role="alert" className="border-b border-border px-[18px] py-3 text-[13.5px] text-destructive @min-[640px]:px-7">
					That did not save. Please try again.
				</p>
			) : null}
			<ProfileHero data={show} handle={settings.handle} today={today} avatarAction={<AvatarPicker current={settings.avatar} variant={heroIsDark(backdropOf(show)) ? "glass" : "secondary"} onPick={pick} />} />
			{isEmptyProfile(show) ? (
				<EmptyState
					className="m-[18px] border-0 @min-[640px]:m-8"
					title={allOff ? "Everything is switched off" : "Nothing to show yet"}
					action={
						allOff ? undefined : (
							<LinkButton href="/tracks" size="lg">
								Go to your tracks
							</LinkButton>
						)
					}
				>
					{allOff ? "Switch a block on above to show it." : "Finish a section or two and your page starts to fill in."}
				</EmptyState>
			) : (
				<div className="pb-12">
					<ProfileSections data={show} today={today} handle={settings.handle} />
				</div>
			)}
		</div>
	);
}
