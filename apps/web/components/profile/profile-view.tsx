"use client";

import { useMemo } from "react";
import { Pencil } from "lucide-react";
import { useEndpoint } from "@renfy/client/react";
import { Chip, EmptyState, Equipment, LinkButton, Spinner, Stage } from "@/components/ui";
import { TopBarActions } from "@/components/shell/top-bar";
import { dataFromView, headline, isEmptyProfile, sinceLine } from "./model";
import { ProfileSections } from "./sections";

/** The private view of the public page. */
export function ProfileView() {
	const page = useEndpoint("profile");
	const me = useEndpoint("me");
	const data = useMemo(() => {
		if (!page.data) return null;
		const name = page.data.settings.name || me.data?.user.name || "";
		return dataFromView(page.data.view, name, page.data.settings.bio);
	}, [page.data, me.data]);

	if (page.isPending) {
		return (
			<div className="flex justify-center py-20">
				<Spinner className="size-6" />
			</div>
		);
	}
	if (page.isError || !data || !page.data) {
		return (
			<EmptyState title="Your profile could not load" action={<LinkButton href="/today" variant="secondary">Back to Today</LinkButton>}>
				Check your connection and try again. Nothing you have done is lost.
			</EmptyState>
		);
	}

	const today = page.data.view.builtOn;
	const live = page.data.settings.public && page.data.settings.handle && page.data.url;
	const empty = isEmptyProfile(data);
	const line = headline(data, today);
	const since = sinceLine(data.since);

	return (
		<div className="space-y-4">
			<TopBarActions>
				<LinkButton href="/settings/profile" variant="secondary" size="sm">
					<Pencil /> Edit profile
				</LinkButton>
			</TopBarActions>
			<Stage
				title={data.name || "Your profile"}
				equipment={<Equipment kind="notebook" size={140} float />}
				action={
					<>
						<LinkButton href="/settings/profile" variant="secondary">Edit profile</LinkButton>
						{live ? (
							<a href={page.data.url!} target="_blank" rel="noreferrer" className="text-base font-medium text-primary underline-offset-4 hover:underline">
								View your public page
							</a>
						) : null}
					</>
				}
			>
				{data.bio || "What you know, how well it has stuck, and how you show up. Only you can see this page until you make it public."}
			</Stage>

			<div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-1">
				<Chip tone={live ? "brand" : "neutral"}>{live ? "Public" : "Private"}</Chip>
				<p className="text-base text-muted-foreground">{[since, line].filter(Boolean).join(" ") || "Finish a section and your profile starts to fill in."}</p>
			</div>
			{live ? (
				<p className="px-1 text-sm text-muted-foreground">{`Anyone with the link can see the public version at ${page.data.url!.replace(/^https?:\/\//, "")}. You choose what it shows in Settings.`}</p>
			) : (
				<p className="px-1 text-sm text-muted-foreground">Nobody else can see this. To share it, turn on your public page in Settings.</p>
			)}

			{empty ? (
				<EmptyState
					title="Nothing to show yet"
					action={
						<LinkButton href="/today" size="lg">
							Go to Today
						</LinkButton>
					}
				>
					Finish a section or two and your topics, tracks and calendar appear here.
				</EmptyState>
			) : (
				<ProfileSections data={data} today={today} />
			)}
		</div>
	);
}
