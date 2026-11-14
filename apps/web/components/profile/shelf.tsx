import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { PublicProfile, ShelfBook } from "@renfy/core/profile";
import { TrackCover } from "@/components/ui/art";
import { Ticks } from "@/components/ui/ticks";
import { cn } from "@/lib/cn";
import { count, dayLong, relativeDay, scaledTicks } from "./model";
import { Section, Sub } from "./section";

const isFinished = (b: ShelfBook): boolean => b.finishedOn !== null || (b.total > 0 && b.done >= b.total);

function Book({ book, today, handle }: { book: ShelfBook; today: string; handle?: string | null }) {
	const finished = isFinished(book);
	const kind = finished
		? [book.area, count(book.total, book.unit), book.hours > 0 ? count(book.hours, "hour") : ""].filter(Boolean).join(" · ")
		: [book.area, book.level].filter(Boolean).join(" · ");
	const bar = scaledTicks(book.done, book.total, 12);
	const when = finished ? (book.finishedOn ? `Finished ${dayLong(book.finishedOn, today)}` : "Finished") : book.lastActiveOn ? `Studied ${relativeDay(book.lastActiveOn, today)}` : "Not started yet";
	const body = (
		<>
			<span className="relative block aspect-[3/4] overflow-hidden rounded-[4px_9px_9px_4px] shadow-[0_18px_26px_-18px_rgb(6_44_64/.45)] after:absolute after:inset-0 after:rounded-[inherit] after:shadow-[inset_8px_0_0_rgb(6_44_64/.1),inset_0_0_0_1px_rgb(6_44_64/.06)]">
				<TrackCover id={book.cover} variant="shelf" />
			</span>
			<h4 className="mt-3.5 font-display text-[15.5px] font-semibold leading-tight tracking-[-0.015em] group-hover/book:underline group-hover/book:underline-offset-4">{book.title}</h4>
			{kind ? <p className="mt-[3px] font-mono text-[12px] text-muted-foreground">{kind}</p> : null}
			{!finished ? (
				<div className="mt-2.5 flex flex-wrap items-center gap-x-2.5 gap-y-1">
					<Ticks decorative total={bar.total} done={bar.done} label={`${book.done} of ${book.total}`} />
					<span className="font-mono text-[12px] text-muted-foreground">{book.unit === "problem" ? `${book.done} of ${book.total} problems` : `${book.done} of ${book.total}`}</span>
				</div>
			) : null}
			<p className="mt-1.5 text-[13px] text-muted-foreground">{when}</p>
			{book.slug ? (
				<p className="mt-1 inline-flex items-center gap-1 text-[13px] font-medium text-primary">
					Open track <ArrowRight aria-hidden="true" className="size-3.5" />
				</p>
			) : null}
		</>
	);
	// A finished track with a public page also has a record of its own, once there is a handle to put it under.
	const record = handle && book.slug && book.finishedOn ? `/u/${handle}/finished/${book.slug}` : null;
	// A phone scrolls its books sideways, so each keeps a fixed width there.
	const box = "group/book block w-[132px] shrink-0 @min-[640px]:w-auto";
	const card = book.slug ? (
		<Link href={`/learn/${book.slug}`} className={cn(box, "rounded-[6px]", record && "!w-full")}>
			{body}
		</Link>
	) : (
		<div className={cn(box, record && "!w-full")}>{body}</div>
	);
	if (!record) return card;
	return (
		<div className={box}>
			{card}
			<Link href={record} className="mt-1.5 inline-flex items-center gap-1 text-[13px] font-medium text-primary underline-offset-4 hover:underline">
				See the record <ArrowRight aria-hidden="true" className="size-3.5" />
			</Link>
		</div>
	);
}

/**
 * The shelf: tracks as paperbacks, the ones on the desk and the finished ones side by side on a wide
 * screen. A book with a public page opens it. Phones scroll each row sideways.
 */
export function ShelfSection({ data, today, handle }: { data: PublicProfile; today: string; handle?: string | null }) {
	const books = data.shelf ?? [];
	if (books.length === 0) return null;
	const desk = books.filter((b) => !isFinished(b));
	const done = books.filter(isFinished);
	const both = desk.length > 0 && done.length > 0;
	const rail = "-mr-[18px] flex gap-4 overflow-x-auto pb-3 pr-[18px] @min-[640px]:mr-0 @min-[640px]:grid @min-[640px]:gap-[26px] @min-[640px]:overflow-visible @min-[640px]:pb-0 @min-[640px]:pr-0";
	return (
		<Section title="The shelf" note={books.some((b) => b.slug) ? "Each track opens its public page, where a visitor can start it too." : undefined}>
			<div className={cn(both && "@min-[1024px]:grid @min-[1024px]:grid-cols-[3fr_2fr] @min-[1024px]:gap-x-11")}>
				{desk.length > 0 ? (
					<div>
						<Sub>On the desk</Sub>
						<div className={cn(rail, both ? "@min-[640px]:grid-cols-3" : "@min-[640px]:grid-cols-[repeat(auto-fill,minmax(180px,1fr))]")}>
							{desk.map((b, i) => (
								<Book key={`${b.title}-${i}`} book={b} today={today} handle={handle} />
							))}
						</div>
					</div>
				) : null}
				{done.length > 0 ? (
					<div className={cn(both && "mt-10 @min-[1024px]:mt-0 @min-[1024px]:border-l @min-[1024px]:border-border @min-[1024px]:pl-11")}>
						<Sub>Finished</Sub>
						<div className={cn(rail, both ? "@min-[640px]:grid-cols-3 @min-[1024px]:grid-cols-2" : "@min-[640px]:grid-cols-[repeat(auto-fill,minmax(180px,1fr))]")}>
							{done.map((b, i) => (
								<Book key={`${b.title}-${i}`} book={b} today={today} handle={handle} />
							))}
						</div>
					</div>
				) : null}
			</div>
		</Section>
	);
}
