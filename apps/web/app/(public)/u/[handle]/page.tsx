import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProfileHero } from "@/components/profile/hero";
import { navTone, PublicNav, PublicShell } from "@/components/profile/public-shell";
import { isEmptyProfile, NothingYet, ProfileSections } from "@/components/profile/sections";
import { shareDescription, shownName } from "@/lib/profile-share";
import { handleOf, loadProfile as load } from "@/lib/public-profile";

// The page is rendered from fresh data on every visit, so a profile switched to private disappears at once.
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ handle: string }> }): Promise<Metadata> {
	const handle = await handleOf(params);
	const loaded = await load(handle);
	const hold = { robots: { index: false, follow: false }, referrer: "no-referrer" } as const;
	if (loaded.kind !== "ok") return { title: "Profile", ...hold };
	const p = loaded.profile;
	const title = `${shownName(p, handle)} is learning on Renfy`;
	const description = shareDescription(p, handle);
	// The picture itself is the opengraph-image file next to this page.
	return {
		title: { absolute: title },
		description,
		openGraph: { type: "profile", siteName: "Renfy", title, description, url: `/u/${handle}` },
		twitter: { card: "summary_large_image", title, description },
		...hold,
	};
}

export default async function Page({ params }: { params: Promise<{ handle: string }> }) {
	const handle = await handleOf(params);
	const loaded = await load(handle);
	if (loaded.kind === "missing") notFound();
	if (loaded.kind === "busy") {
		return (
			<PublicShell narrow>
				<section className="rounded-2xl border border-border bg-card p-6">
					<h1 className="text-3xl">Please try again in a minute</h1>
					<p className="mt-2 text-base text-muted-foreground">This page could not load right now.</p>
				</section>
			</PublicShell>
		);
	}

	const p = loaded.profile;
	// The learner's own day: relative words and the days grid both end on it.
	const today = p.builtOn;
	return (
		<PublicShell>
			<ProfileHero data={p} handle={handle} today={today} nav={<PublicNav tone={navTone(p)} />} />
			<div className="mx-auto max-w-[1280px]">{isEmptyProfile(p) ? <NothingYet /> : <ProfileSections data={p} today={today} handle={handle} invite />}</div>
		</PublicShell>
	);
}
