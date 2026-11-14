import Link from "next/link";
import type { PublicProfile } from "@renfy/core/profile";
import { buttonClass } from "@/components/ui/button";
import { firstName, oneLine } from "@/lib/profile-share";

/** Where the Start button goes: the track's public page when it has one, else sign-up. The shelf book with the same cover and title is the track. */
export function inviteHref(data: PublicProfile): string {
	const now = data.now;
	const book = now ? (data.shelf ?? []).find((b) => b.cover === now.cover && b.title === now.title && b.slug) : undefined;
	return book?.slug ? `/learn/${encodeURIComponent(book.slug)}` : "/sign-up";
}

/**
 * For a visitor: start the track this person is on, or make a page of your own. Only when there is a
 * track to name. Server-safe: two links, no script.
 */
export function InviteCard({ data, handle, level = 3 }: { data: PublicProfile; handle?: string | null; level?: 2 | 3 }) {
	if (!data.now) return null;
	const who = firstName(data.name) || oneLine(handle ?? "") || "they";
	const Heading = level === 2 ? "h2" : "h3";
	return (
		<aside aria-label="Start learning" className="rounded-[20px] bg-[var(--pf-graph)] p-6 text-foreground shadow-[inset_0_0_0_1px_rgb(6_44_64/.06)] @min-[640px]:p-7">
			<Heading className="font-display text-[23px] font-medium leading-[1.12] tracking-[-0.03em]">{`Learn what ${who} is learning.`}</Heading>
			<p className="mt-2.5 text-[15px] leading-snug">{`Start ${data.now.title} with your own tutor. Free.`}</p>
			<div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
				<Link href={inviteHref(data)} className={buttonClass("default", "md", "rounded-full")}>
					Start this track
				</Link>
				<Link href="/sign-up" className="text-[14.5px] font-medium underline underline-offset-4">
					Make your own page
				</Link>
			</div>
		</aside>
	);
}
