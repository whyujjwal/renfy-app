"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { useApi, useEndpoint, useMutate } from "@renfy/client/react";
import { filterNotebook, notebookDay, notebookMonths, type NotebookItem, type NotebookView } from "@renfy/core/notebook";
import { Button, ChipButton, EmptyState, Equipment, Input, LinkButton, PageLoading, Stage } from "@/components/ui";
import { TrackGear, sectionTitle } from "@/components/progress/gear";

/** One takeaway, with where it came from and the day it was written under it. */
function TakeawayRow({ item, shared, onShare }: { item: NotebookItem; shared?: boolean; onShare?: (id: string, on: boolean) => void }) {
	const day = notebookDay(item.at);
	return (
		<li data-testid="notebook-item" className="py-4 first:pt-0 last:pb-0">
			<p className="break-words text-lg leading-relaxed text-foreground">{item.text}</p>
			<div className="mt-2 flex items-start gap-2 text-sm leading-[18px] text-muted-foreground">
				{item.trackId ? <TrackGear id={item.trackId} unit={item.unit} size={24} /> : <Equipment kind="pencil" size={24} />}
				<span className="min-w-0 flex-1 break-words py-[3px]">
					{item.href ? (
						<Link href={item.href} className="underline-offset-2 hover:text-foreground hover:underline">
							{item.source}
						</Link>
					) : (
						item.source
					)}
					{item.trackTitle ? `, ${item.trackTitle}` : ""}
				</span>
				{day ? (
					<span className="shrink-0 py-[3px] tabular-nums" suppressHydrationWarning>
						{day}
					</span>
				) : null}
			</div>
			{onShare && item.kind === "section" ? (
				<label className="mt-1 inline-flex min-h-10 items-center gap-2 text-sm text-muted-foreground md:min-h-8">
					<input type="checkbox" data-testid="notebook-share" checked={shared === true} onChange={(e) => onShare(item.id, e.target.checked)} className="size-4 accent-[var(--rf-primary)]" />
					Share on my profile
				</label>
			) : null}
		</li>
	);
}

/** The page body: props in, markup out. */
export function NotebookBody({
	view,
	query,
	trackId,
	onQuery,
	onTrack,
	shared,
	onShare,
	onDownload,
	downloadError,
}: {
	view: NotebookView;
	query: string;
	trackId: string | null;
	onQuery: (q: string) => void;
	onTrack: (id: string | null) => void;
	/** Takeaway ids picked for the profile; with onShare each section takeaway gets a toggle. */
	shared?: ReadonlySet<string>;
	onShare?: (id: string, on: boolean) => void;
	onDownload?: () => void;
	downloadError?: boolean;
}) {
	const equipment = <Equipment kind="notebook" size={120} float />;
	if (view.items.length === 0) {
		return (
			<div className="space-y-8">
				<Stage title="Notebook" equipment={equipment}>
					Every takeaway you write, newest first.
				</Stage>
				<div data-testid="notebook-empty">
					<EmptyState
						title="Nothing here yet."
						action={
							<LinkButton href="/today" size="lg">
								Go to today
							</LinkButton>
						}
					>
						When you finish a section, write one line you want to remember. It shows up here.
					</EmptyState>
				</div>
			</div>
		);
	}
	const chosen = trackId !== null && view.tracks.some((t) => t.id === trackId) ? trackId : null;
	const shown = filterNotebook(view.items, { query, trackId: chosen });
	const months = notebookMonths(shown);
	return (
		<div className="space-y-8">
			<Stage
				title="Notebook"
				equipment={equipment}
				action={
					onDownload ? (
						<Button variant="secondary" size="lg" onClick={onDownload} data-testid="notebook-download">
							Download as Markdown
						</Button>
					) : null
				}
			>
				Every takeaway you wrote, newest first.
			</Stage>
			{downloadError ? (
				<p role="alert" className="text-base text-destructive">
					The download did not work. Try again.
				</p>
			) : null}

			<div className="flex flex-col gap-3 px-1 xl:flex-row xl:items-start">
				<div className="relative w-full shrink-0 sm:max-w-sm xl:w-80">
					<Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
					<Input type="search" data-testid="notebook-search" aria-label="Search your takeaways" placeholder="Search your takeaways" className="pl-10" value={query} onChange={(e) => onQuery(e.target.value)} />
				</div>
				<div role="group" aria-label="Show takeaways from" className="flex min-w-0 flex-wrap gap-2">
					<ChipButton selected={chosen === null} data-testid="notebook-all" aria-label={`All, ${view.items.length} ${view.items.length === 1 ? "takeaway" : "takeaways"}`} onClick={() => onTrack(null)}>
						All <span className="tabular-nums">{view.items.length}</span>
					</ChipButton>
					{view.tracks.map((t) => (
						<ChipButton
							key={t.id}
							selected={chosen === t.id}
							data-testid={`notebook-track-${t.id}`}
							aria-label={`${t.title}, ${t.count} ${t.count === 1 ? "takeaway" : "takeaways"}`}
							className="max-w-full"
							onClick={() => onTrack(chosen === t.id ? null : t.id)}
						>
							<span className="truncate">{t.title}</span>
							<span className="tabular-nums">{t.count}</span>
						</ChipButton>
					))}
				</div>
			</div>

			<p role="status" className="sr-only">
				{shown.length} {shown.length === 1 ? "takeaway" : "takeaways"} shown
			</p>

			{shown.length === 0 ? (
				<div data-testid="notebook-no-match" className="px-1">
					<p className="text-lg font-medium">No takeaway matches that.</p>
					<Button variant="secondary" className="mt-3" data-testid="notebook-clear" onClick={() => onQuery("")}>
						Clear search
					</Button>
				</div>
			) : (
				<div className="max-w-4xl space-y-8 px-1" data-testid="notebook-list">
					{months.map((m) => (
						<section key={m.key} aria-label={m.label} className="grid gap-x-8 gap-y-3 sm:grid-cols-[9.5rem_minmax(0,1fr)]">
							<h2 className={`${sectionTitle} sm:sticky sm:top-4 sm:self-start`} suppressHydrationWarning>
								{m.label}
							</h2>
							<ul className="divide-y divide-border">
								{m.items.map((item) => (
									<TakeawayRow key={item.id} item={item} shared={shared?.has(item.id)} onShare={onShare} />
								))}
							</ul>
						</section>
					))}
				</div>
			)}
		</div>
	);
}

export function NotebookPage() {
	const api = useApi();
	const notebook = useEndpoint("notebook");
	const profile = useEndpoint("profile");
	const update = useMutation(useMutate("updateProfile", { invalidates: ["profile"] }));
	const [query, setQuery] = useState("");
	const [trackId, setTrackId] = useState<string | null>(null);
	const [pending, setPending] = useState<string[] | null>(null);
	const [downloadError, setDownloadError] = useState(false);

	if (notebook.isPending) {
		return (
			<PageLoading title="Notebook" label="Loading your notebook" equipment={<Equipment kind="notebook" size={120} float />} />
		);
	}
	if (notebook.isError || !notebook.data) {
		return (
			<EmptyState
				title="The notebook did not load."
				action={
					<Button onClick={() => void notebook.refetch()} size="lg">
						Try again
					</Button>
				}
			>
				Check your connection and try again.
			</EmptyState>
		);
	}
	const saved = profile.data?.settings.sharedTakeaways ?? [];
	const sharedList = pending ?? saved;

	function share(id: string, on: boolean) {
		const next = on ? [...sharedList.filter((x) => x !== id), id] : sharedList.filter((x) => x !== id);
		setPending(next);
		update.mutate({ body: { sharedTakeaways: next } }, { onSettled: () => setPending(null) });
	}

	async function download() {
		setDownloadError(false);
		try {
			const text = await api.call("notebookMarkdown");
			const url = URL.createObjectURL(new Blob([String(text)], { type: "text/markdown" }));
			const a = document.createElement("a");
			a.href = url;
			a.download = "renfy-notebook.md";
			document.body.append(a);
			a.click();
			a.remove();
			setTimeout(() => URL.revokeObjectURL(url), 1000);
		} catch {
			setDownloadError(true);
		}
	}

	return (
		<NotebookBody
			view={notebook.data}
			query={query}
			trackId={trackId}
			onQuery={setQuery}
			onTrack={setTrackId}
			shared={new Set(sharedList)}
			onShare={profile.data ? share : undefined}
			onDownload={() => void download()}
			downloadError={downloadError}
		/>
	);
}
