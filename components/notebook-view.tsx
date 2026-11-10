"use client";

/**
 * NOTEBOOK (Renfy mind gym) — every takeaway the learner wrote, in one place:
 * the line saved when a section is finished and the line on a learning-log
 * entry. Newest first, grouped by month, searchable, and narrowed to one
 * track with the chips. The takeaway is the main thing on the page; where it
 * came from sits under it in one quiet line.
 *
 * `NotebookBody` is pure props in, markup out (the render-test seam);
 * `NotebookPage` holds the search and the chosen track.
 */
import { useState } from "react";
import Link from "next/link";
import { ArrowRightIcon, SearchIcon } from "lucide-react";
import { TopBar } from "@/components/top-bar";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Equipment } from "@/components/gym/equipment-img";
import { trackEquipment } from "@/components/gym/palette";
import { filterNotebook, notebookDay, notebookMonths, type NotebookItem, type NotebookView } from "@/src/core";

const sectionTitle = "font-display text-[19px] font-bold leading-tight";

const chip = (on: boolean) =>
	`inline-flex h-9 max-md:h-10 max-w-full items-center gap-2 rounded-full border px-3.5 text-sm font-semibold transition-colors ${
		on ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-muted-foreground hover:bg-accent hover:text-foreground"
	}`;

/** The stage: the title and the notebook itself. An empty notebook says what to do next here. */
function NotebookStage({ empty }: { empty: boolean }) {
	return (
		<section className="rf-stage rf-lanes">
			<div className="relative flex flex-col justify-between gap-4 p-6 sm:flex-row sm:items-end sm:gap-6 sm:p-8 lg:p-10">
				<div className="relative z-10 min-w-0 max-w-[34rem]">
					<h1 className="font-display pr-24 text-[40px] font-bold leading-[1.02] sm:pr-0 sm:text-[46px]">Notebook</h1>
					{empty ? (
						<div data-testid="notebook-empty">
							<p className="mt-3 pr-24 text-base font-semibold sm:pr-0">Nothing here yet.</p>
							<p className="mt-2 text-base text-muted-foreground sm:mt-1">When you finish a section, write one line you want to remember. It shows up here.</p>
							<Button asChild size="xl" className="mt-7">
								<Link href="/">
									Go to today’s workout
									<ArrowRightIcon className="size-4" />
								</Link>
							</Button>
						</div>
					) : (
						<>
							<p className="mt-3 pr-24 text-base text-balance text-muted-foreground sm:pr-0">Every takeaway you wrote, newest first.</p>
							<a href="/api/export/notebook" download data-testid="notebook-download" className={buttonVariants({ variant: "outline", size: "lg", className: "mt-6" })}>
								Download as Markdown
							</a>
						</>
					)}
				</div>
				{/* On a phone the notebook sits beside the title; from there up it stands at the bottom right. */}
				<div className="absolute right-4 top-4 z-10 shrink-0 sm:static sm:self-end" aria-hidden="true">
					<Equipment kind="notebook" size={170} className="rf-float h-auto w-[92px] sm:w-[140px] lg:w-[170px]" />
				</div>
			</div>
		</section>
	);
}

/** One takeaway, and under it where it came from and the day it was written. */
function TakeawayRow({ item, shared, onShare }: { item: NotebookItem; shared?: boolean; onShare?: (id: string, on: boolean) => void }) {
	// A track's own object; the pencil for something logged on its own.
	const gear = item.trackId ? trackEquipment({ id: item.trackId, unit: item.unit ?? undefined }) : null;
	const day = notebookDay(item.at);
	return (
		<li data-testid="notebook-item" className="py-4 first:pt-0 last:pb-0">
			<p className="break-words text-[17px] leading-[1.5] text-foreground">{item.text}</p>
			{/* One line is as tall as the picture; a source that wraps stays tight. */}
			<div className="mt-2 flex items-start gap-2 text-[13px] leading-[18px] text-muted-foreground">
				{gear ? <Equipment kind={gear.kind} color={gear.color} size={24} /> : <Equipment kind="pencil" size={24} />}
				<span className="min-w-0 flex-1 break-words py-[3px]">
					{item.href ? (
						<Link href={item.href} className="underline-offset-2 hover:text-foreground hover:underline">{item.source}</Link>
					) : (
						item.source
					)}
					{item.trackTitle && `, ${item.trackTitle}`}
				</span>
				{day && <span className="shrink-0 py-[3px] tabular-nums" suppressHydrationWarning>{day}</span>}
			</div>
			{onShare && item.kind === "section" && !item.id.startsWith("log:") && (
				<label className="mt-2 inline-flex items-center gap-2 text-[13px] text-muted-foreground">
					<input
						type="checkbox"
						data-testid="notebook-share"
						checked={shared === true}
						onChange={(e) => onShare(item.id, e.target.checked)}
						className="size-4 accent-primary"
					/>
					Share on my profile
				</label>
			)}
		</li>
	);
}

/** The page body: pure props in, markup out. */
export function NotebookBody({
	view,
	query,
	trackId,
	onQuery,
	onTrack,
	shared,
	onShare,
}: {
	/** The takeaway ids picked for the profile; with onShare, each section takeaway gets a toggle. */
	shared?: ReadonlySet<string>;
	onShare?: (id: string, on: boolean) => void;
	view: NotebookView;
	query: string;
	/** The track the list is narrowed to, or null for all of them. */
	trackId: string | null;
	onQuery: (query: string) => void;
	onTrack: (trackId: string | null) => void;
}) {
	if (view.items.length === 0) {
		return (
			<div className="space-y-9">
				<NotebookStage empty />
			</div>
		);
	}
	// A track that has no takeaways any more cannot stay chosen.
	const chosen = trackId !== null && view.tracks.some((t) => t.id === trackId) ? trackId : null;
	const shown = filterNotebook(view.items, { query, trackId: chosen });
	const months = notebookMonths(shown);
	return (
		<div className="space-y-9">
			<NotebookStage empty={false} />

			<div className="flex flex-col gap-x-5 gap-y-3 px-1 xl:flex-row xl:items-start">
				<div className="relative w-full shrink-0 sm:max-w-[22rem] xl:w-[20rem]">
					<SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
					<Input
						type="search"
						data-testid="notebook-search"
						aria-label="Search your takeaways"
						placeholder="Search your takeaways"
						className="h-10 rounded-full bg-card pl-10 pr-4"
						value={query}
						onChange={(e) => onQuery(e.target.value)}
					/>
				</div>
				<div role="group" aria-label="Show takeaways from" className="flex min-w-0 flex-wrap gap-2 xl:mt-0.5">
					<button type="button" data-testid="notebook-all" aria-pressed={chosen === null} aria-label={`All, ${view.items.length} ${view.items.length === 1 ? "takeaway" : "takeaways"}`} className={chip(chosen === null)} onClick={() => onTrack(null)}>
						All
						<span className="font-medium tabular-nums">{view.items.length}</span>
					</button>
					{view.tracks.map((t) => (
						<button
							key={t.id}
							type="button"
							data-testid={`notebook-track-${t.id}`}
							aria-pressed={chosen === t.id}
							aria-label={`${t.title}, ${t.count} ${t.count === 1 ? "takeaway" : "takeaways"}`}
							className={chip(chosen === t.id)}
							onClick={() => onTrack(chosen === t.id ? null : t.id)}
						>
							<span className="truncate">{t.title}</span>
							<span className="font-medium tabular-nums">{t.count}</span>
						</button>
					))}
				</div>
			</div>

			<p role="status" className="sr-only">
				{shown.length} {shown.length === 1 ? "takeaway" : "takeaways"} shown
			</p>

			{shown.length === 0 ? (
				<div data-testid="notebook-no-match" className="px-1">
					<p className="text-base font-semibold">No takeaway matches that.</p>
					<Button variant="secondary" className="mt-4" data-testid="notebook-clear" onClick={() => onQuery("")}>
						Clear search
					</Button>
				</div>
			) : (
				<div className="max-w-[56rem] space-y-9 px-1" data-testid="notebook-list">
					{months.map((m) => (
						<section key={m.key} aria-label={m.label} className="grid gap-x-8 gap-y-3 sm:grid-cols-[9.5rem_minmax(0,1fr)]">
							<h2 className={`${sectionTitle} sm:sticky sm:top-4 sm:self-start`} suppressHydrationWarning>{m.label}</h2>
							<ul className="divide-y divide-border">
								{m.items.map((item) => <TakeawayRow key={item.id} item={item} shared={shared?.has(item.id)} onShare={onShare} />)}
							</ul>
						</section>
					))}
				</div>
			)}
		</div>
	);
}

export function NotebookPage({ initial, sharedTakeaways = [] }: { initial: NotebookView; sharedTakeaways?: string[] }) {
	const [shared, setShared] = useState<string[]>(sharedTakeaways);
	async function share(id: string, on: boolean) {
		const next = on ? [...shared.filter((x) => x !== id), id] : shared.filter((x) => x !== id);
		setShared(next);
		const res = await fetch("/api/profile", {
			method: "PUT",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({ sharedTakeaways: next }),
		}).catch(() => null);
		if (!res?.ok) setShared(shared);
	}
	const [query, setQuery] = useState("");
	const [trackId, setTrackId] = useState<string | null>(null);
	return (
		<div className="flex h-dvh flex-col">
			<TopBar>
				<span className="text-sm font-semibold">Notebook</span>
			</TopBar>
			<main className="min-h-0 flex-1 overflow-y-auto">
				<div className="rf-page mx-auto max-w-[72rem] px-4 pb-12 sm:px-6">
					<NotebookBody view={initial} query={query} trackId={trackId} onQuery={setQuery} onTrack={setTrackId} shared={new Set(shared)} onShare={share} />
				</div>
			</main>
		</div>
	);
}
