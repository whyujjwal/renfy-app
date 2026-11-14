import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { GUTTER } from "@/components/profile/hero";
import { count, dayFull } from "@/components/profile/model";
import { PublicNav, PublicShell } from "@/components/profile/public-shell";
import { buttonClass } from "@/components/ui/button";
import { TrackCover } from "@/components/ui/art";
import { Chip } from "@/components/ui/chip";
import { cn } from "@/lib/cn";
import { finishedBook, firstName, linkedInUrl, shownName } from "@/lib/profile-share";
import { handleOf, loadProfile as load } from "@/lib/public-profile";
import { absoluteUrl } from "@/lib/site";

// Fresh on every visit, like the profile: a page switched to private disappears at once.
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ handle: string; slug: string }> };

const slugOf = async (params: Props["params"]): Promise<string> => {
	const { slug } = await params;
	try {
		return decodeURIComponent(slug);
	} catch {
		return "";
	}
};

const HOLD = { robots: { index: false, follow: false }, referrer: "no-referrer" } as const;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
	const handle = await handleOf(params);
	const loaded = await load(handle);
	const book = loaded.kind === "ok" ? finishedBook(loaded.profile, await slugOf(params)) : null;
	if (loaded.kind !== "ok" || !book) return { title: "Not found", ...HOLD };
	return { title: { absolute: `${shownName(loaded.profile, handle)} finished ${book.title}` }, ...HOLD };
}

export default async function Page({ params }: Props) {
	const handle = await handleOf(params);
	const slug = await slugOf(params);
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
	const book = finishedBook(p, slug);
	if (!book) notFound();

	const name = shownName(p, handle);
	const first = firstName(p.name) || handle;
	const facts = [name, count(book.total, book.unit), book.hours > 0 ? `about ${count(book.hours, "hour")}` : ""].filter(Boolean).join(" · ");
	const here = absoluteUrl(`/u/${handle}/finished/${encodeURIComponent(book.slug)}`);
	const action = buttonClass("secondary", "lg", "rounded-full");
	return (
		<PublicShell>
			<div className="@container">
				<header className={cn("mx-auto flex max-w-[1280px] items-center py-4", GUTTER)}>
					<PublicNav />
				</header>
				<article className={cn("mx-auto grid max-w-[1000px] gap-8 pb-4 pt-6 @min-[760px]:grid-cols-[minmax(0,320px)_1fr] @min-[760px]:items-center @min-[760px]:gap-14 @min-[760px]:pt-14", GUTTER)}>
					<div className="relative mx-auto aspect-[3/4] w-[220px] overflow-hidden rounded-[6px_14px_14px_6px] shadow-[0_28px_40px_-24px_rgb(6_44_64/.5)] after:absolute after:inset-0 after:rounded-[inherit] after:shadow-[inset_12px_0_0_rgb(6_44_64/.1),inset_0_0_0_1px_rgb(6_44_64/.06)] @min-[760px]:w-full">
						<TrackCover id={book.cover} variant="shelf" title={`${book.title} cover`} />
					</div>
					<div className="min-w-0">
						<Chip tone="brand">{`Finished ${dayFull(book.finishedOn)}`}</Chip>
						<h1 className="mt-4 text-balance text-[34px] font-medium leading-[1.05] tracking-[-0.04em] @min-[760px]:text-[48px]">{book.title}</h1>
						<p className="mt-3 text-[16px] text-muted-foreground">{facts}</p>
						<p className="mt-5 max-w-[460px] text-[15px] leading-relaxed">A record from Renfy: every section of this track was finished with the tutor.</p>
						<div className="mt-7 flex flex-wrap items-center gap-3">
							<a href={linkedInUrl({ title: book.title, finishedOn: book.finishedOn, certUrl: here })} target="_blank" rel="noopener noreferrer" className={buttonClass("default", "lg", "rounded-full")}>
								Add to LinkedIn
							</a>
							<Link href={`/u/${handle}`} className={action}>
								{`See ${first}'s page`}
							</Link>
							<Link href={`/learn/${encodeURIComponent(book.slug)}`} className={cn(action, "gap-1.5")}>
								Start this track <ArrowRight aria-hidden="true" />
							</Link>
						</div>
					</div>
				</article>
			</div>
		</PublicShell>
	);
}
