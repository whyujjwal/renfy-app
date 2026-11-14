"use client";

import { useMemo } from "react";
import { Pencil } from "lucide-react";
import { useEndpoint } from "@renfy/client/react";
import { Chip, EmptyState, LinkButton, buttonClass, PageLoading, Stage } from "@/components/ui";
import { TopBarActions } from "@/components/shell/top-bar";
import { dataFromView, isEmptyProfile, sinceLine } from "./model";
import { MapSection, TakeawaysSection, TopicsSection } from "./sections";

/**
 * The private view of the public page, kept to what the learner knows: topics and how sure they were,
 * the map, their own words, and the public page link. The calendar and track progress are not
 * shown here (the public page and its settings are unchanged).
 */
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
			<PageLoading label="Loading your profile" className="space-y-4" />
		);
	}
	if (page.isError || !data || !page.data) {
		return (
			<EmptyState title="Your profile could not load" action={<LinkButton href="/tracks" variant="secondary">Back to your tracks</LinkButton>}>
				Check your connection and try again. Nothing you have done is lost.
			</EmptyState>
		);
	}

	const today = page.data.view.builtOn;
	const live = page.data.settings.public && page.data.settings.handle && page.data.url;
	// Empty means nothing this page draws: track progress and the calendar are not shown here, so they do not count.
	const empty = isEmptyProfile({ ...data, tracks: [], days: [] });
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
				action={
					<>
						<LinkButton href="/settings/profile" variant="glass">Edit profile</LinkButton>
						{live ? (
							<a href={page.data.url!} target="_blank" rel="noreferrer" className={buttonClass("glass")}>
								View your public page
							</a>
						) : null}
					</>
				}
			>
				{data.bio || "What you've covered and what you're learning now. Only you can see this page until you make it public."}
			</Stage>

			<div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-1">
				<Chip tone={live ? "brand" : "neutral"}>{live ? "Public" : "Private"}</Chip>
				<p className="text-base text-muted-foreground">{since || "Finish a section and your profile starts to fill in."}</p>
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
						<LinkButton href="/tracks" size="lg">
							Go to your tracks
						</LinkButton>
					}
				>
					Finish a section or two and your topics and takeaways appear here.
				</EmptyState>
			) : (
				<>
					<TopicsSection data={data} today={today} />
					<MapSection data={data} today={today} />
					<TakeawaysSection data={data} today={today} />
				</>
			)}
		</div>
	);
}
