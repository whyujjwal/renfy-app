import type { Metadata } from "next";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { heroIsDark, ProfileHero, type HeroBackdrop } from "@/components/profile/hero";
import { PublicNav } from "@/components/profile/public-shell";
import { EMPTY_SAMPLE, SAMPLE_PROFILE, SPARSE_SAMPLE } from "@/components/profile/sample";
import { isEmptyProfile, NothingYet, NumbersRow, ProfileSections } from "@/components/profile/sections";

export const metadata: Metadata = { title: "Profile sheet", robots: { index: false, follow: false } };

function Label({ title, note }: { title: string; note: string }) {
	return (
		<div className="mx-auto mb-3 mt-12 flex max-w-[1280px] items-baseline gap-3 px-4 sm:px-8">
			<h2 className="text-lg font-medium">{title}</h2>
			<span className="text-sm text-muted-foreground">{note}</span>
		</div>
	);
}

function Board({ children }: { children: ReactNode }) {
	return <div className="overflow-hidden border-y border-border bg-background">{children}</div>;
}

/**
 * The public profile page drawn from made-up learners, for looking at the design without data: a full
 * one, one a few days in, and one with nothing to show. Only in development: it is not there in a
 * production build. Open it in light and dark, wide and at 375px.
 */
export default function ProfileSheet() {
	if (process.env.NODE_ENV === "production") notFound();
	const samples = [
		{ title: "Full", note: "every block filled", data: SAMPLE_PROFILE, handle: "maya" },
		{ title: "A few days in", note: "one track, no graph yet", data: SPARSE_SAMPLE, handle: "noor" },
		{ title: "Empty", note: "only the header: a hero and one friendly line", data: EMPTY_SAMPLE, handle: "sam" },
	];
	const backdrops: { id: HeroBackdrop; title: string; note: string }[] = [
		{ id: "plain", title: "A. Nothing at all", note: "the page itself, ink type (what a learner has until they choose)" },
		{ id: "paper", title: "B. Pale sky paper", note: "the same tint as the knowledge graph panel" },
		{ id: "sky", title: "C. Flat blue", note: "brand blue, white type, no ribs and no bloom" },
		{ id: "glass", title: "D. Ribbed glass", note: "the landing page's glass" },
	];
	return (
		<main className="pb-20">
			<div className="mx-auto max-w-[1280px] px-4 pt-10 sm:px-8">
				<h1 className="text-2xl font-medium">Profile sheet</h1>
				<p className="mt-1 text-sm text-muted-foreground">The public profile page from made-up learners. Development only.</p>
			</div>
			{backdrops.map((b) => (
				<section key={b.id}>
					<Label title={b.title} note={b.note} />
					<Board>
						<ProfileHero data={SAMPLE_PROFILE} handle="maya" today={SAMPLE_PROFILE.builtOn} backdrop={b.id} nav={<PublicNav tone={heroIsDark(b.id) ? "glass" : "page"} />} />
						<div className="@container mx-auto max-w-[1280px]">
							<NumbersRow numbers={SAMPLE_PROFILE.numbers!} />
						</div>
					</Board>
				</section>
			))}
			<div className="mx-auto mt-16 max-w-[1280px] px-4 sm:px-8">
				<h2 className="text-2xl font-medium">Whole pages</h2>
			</div>
			{samples.map((s) => (
				<section key={s.title}>
					<Label title={s.title} note={s.note} />
					<Board>
						<ProfileHero data={s.data} handle={s.handle} today={s.data.builtOn} nav={<PublicNav />} />
						<div className="mx-auto max-w-[1280px]">{isEmptyProfile(s.data) ? <NothingYet /> : <ProfileSections data={s.data} today={s.data.builtOn} handle={s.handle} invite />}</div>
					</Board>
				</section>
			))}
		</main>
	);
}
