"use client";

/**
 * The tracks page: a stage; the learner's tracks as rows in one hairline panel; the curated library
 * with a tab per shelf and a level select, as calm cards that open each track's preview; community
 * tracks; and the archived tracks. TracksBody is props in, markup out.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { ChevronRight, Plus } from "lucide-react";
import { useEndpoint, useMutate } from "@renfy/client/react";
import type { CourseSummary } from "@renfy/core/course";
import type { LibraryEntry } from "@renfy/core/course-library";
import { areaGroups, entryShelfLine, type ShelfFilter } from "@renfy/core/track-shelf";
import { trackColor } from "@renfy/tokens";
import { Button, Chip, EmptyState, Equipment, LinkButton, PageLoading, ProgressBar, Stage, TrackCover } from "@/components/ui";
import { cn } from "@/lib/cn";
import { CardSize, TrackCardShell, aboveStretched, cardTitle, holdWhile, stretched } from "./track-card";
import { CommunitySection } from "./community";
import { LibraryFilter } from "./library-filter";
import { isCopyOf, messageOf, timeLeft } from "./track-utils";

const sectionTitle = "font-display text-xl font-medium leading-tight tracking-[-0.015em]";

const SOURCE: Record<CourseSummary["origin"], string> = { book: "A book", designed: "Planned for you", library: "Curated track", imported: "Your list" };

/** The row's title link covers the row; its focus ring sits just inside the row, which the panel clips. */
const stretchedRow =
	"after:absolute after:inset-0 after:content-[''] focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-primary";

/**
 * One of the learner's tracks as a row: cover, title and where it came from, a thin bar with the
 * count, what is next, reviews due and Continue. The title's link covers the row, so the whole row
 * opens the track; Continue (or Bring back, for an archived track) is its own control above it.
 */
function TrackRow({ track, urgent = false, busy, onRestore }: { track: CourseSummary; urgent?: boolean; busy?: boolean; onRestore?: () => void }) {
	const titleId = useId();
	const href = `/tracks/${encodeURIComponent(track.id)}`;
	const archived = onRestore !== undefined;
	const pct = track.total === 0 ? 0 : (track.done / track.total) * 100;
	const finished = track.total > 0 && track.done === track.total;
	return (
		<li className="relative flex items-start gap-4 px-4 py-4 transition-colors hover:bg-accent sm:items-center sm:px-5">
			<TrackCover id={track.id} variant="thumb" size={{ w: 56, h: 72 }} className={cn(archived && "opacity-60")} />
			<div className="flex min-w-0 flex-1 flex-col gap-3 sm:flex-row sm:items-center sm:gap-6">
				<div className="min-w-0 flex-1">
					<p className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
						<Link id={titleId} href={href} onClick={holdWhile(busy === true)} className={cn(stretchedRow, "font-display text-base font-medium leading-snug tracking-[-0.015em]", archived && "text-muted-foreground")}>
							{track.title}
						</Link>
						<span className="text-sm text-muted-foreground">{SOURCE[track.origin]}</span>
					</p>
					<div className="mt-2 flex items-center gap-3">
						<ProgressBar value={pct} label={`${track.done} of ${track.total} done`} className={cn("h-1 max-w-[220px] flex-1", archived && "opacity-60")} />
						<span className="shrink-0 font-mono text-xs tabular-nums text-muted-foreground">
							{track.done} of {track.total}
						</span>
					</div>
					<p className="mt-1.5 truncate text-sm text-muted-foreground">{finished ? "Finished" : track.nextTitle ? `Next: ${track.nextTitle}` : "Nothing planned yet"}</p>
				</div>
				<div className="flex flex-wrap items-center gap-3 sm:shrink-0 sm:justify-end">
					{track.dueReviews > 0 ? (
						<Chip tone={archived ? "neutral" : urgent ? "now" : "brand"} className={cn("px-2.5 py-0.5 text-[12px]", !archived && !urgent && "text-foreground")}>
							{track.dueReviews} {track.dueReviews === 1 ? "review" : "reviews"} due
						</Chip>
					) : null}
					{archived ? (
						<Button size="sm" variant="secondary" className={aboveStretched} disabled={busy} onClick={onRestore}>
							{busy ? "Bringing back" : "Bring back"}
						</Button>
					) : (
						<LinkButton href={href} size="sm" className={cn(aboveStretched, "min-w-[5.5rem]")} aria-describedby={titleId}>
							{finished ? "Open" : "Continue"}
						</LinkButton>
					)}
				</div>
			</div>
		</li>
	);
}

const rowsPanel = "divide-y divide-border overflow-hidden rounded-[16px] border border-border bg-card";

/** One curated track: its cover, title, level and shelf, and size. The card opens the track's preview; Add is its own button. */
function ShelfCard({ entry, adding, onAdd }: { entry: LibraryEntry; adding: boolean; onAdd: () => void }) {
	const shelfLine = entryShelfLine(entry);
	return (
		<TrackCardShell id={entry.id}>
			<h3 className={cardTitle}>
				<Link href={`/tracks/curated/${encodeURIComponent(entry.id)}`} onClick={holdWhile(adding)} className={stretched}>
					{entry.title}
				</Link>
			</h3>
			{shelfLine ? <p className="mt-1 truncate text-sm text-muted-foreground">{shelfLine}</p> : null}
			<div className="mt-auto">
				<CardSize count={entry.sections} unit={entry.unit} hours={entry.hours} />
				<Button size="sm" variant="secondary" className={cn(aboveStretched, "mt-3")} disabled={adding} onClick={onAdd} aria-label={`Add ${entry.title}`}>
					{adding ? "Adding" : "Add"}
				</Button>
			</div>
		</TrackCardShell>
	);
}

/** The curated tracks the learner does not have yet, by shelf, with one row of controls to narrow them. */
function Shelf({ shelf, busyId, onAdd }: { shelf: readonly LibraryEntry[]; busyId: string | null; onAdd: (libraryId: string) => void }) {
	const [filter, setFilter] = useState<ShelfFilter>({});
	const groups = areaGroups(shelf, filter);
	// With one shelf chosen, its tab already names it.
	const named = (filter.area ?? "all") === "all";
	return (
		<section aria-label="Curated tracks" className="space-y-5">
			<div className="px-1">
				<h2 className={sectionTitle}>Curated tracks</h2>
				<p className="mt-1 text-base text-muted-foreground">Planned already, built on free material. Open one to see what is in it, or add it and start today.</p>
			</div>
			<LibraryFilter entries={shelf} value={filter} onChange={setFilter} />
			{groups.length === 0 ? <p className="px-1 text-base text-muted-foreground">No tracks match. Choose All, or All levels, to see more.</p> : null}
			<div className="space-y-8">
				{groups.map((g) => (
					<div key={g.area ?? "more"} role="group" aria-label={g.label} className="space-y-3">
						{named && (groups.length > 1 || g.area) ? <h3 className="px-1 font-display text-base font-medium tracking-[-0.01em]">{g.label}</h3> : null}
						<ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
							{g.entries.map((entry) => (
								<li key={entry.id} className="min-w-0">
									<ShelfCard entry={entry} adding={busyId === `library:${entry.id}`} onAdd={() => onAdd(entry.id)} />
								</li>
							))}
						</ul>
					</div>
				))}
			</div>
		</section>
	);
}

export interface TracksBodyProps {
	/** Shown between the curated tracks and the archive: the learner's shared tracks and the community's. */
	community?: React.ReactNode;
	active: readonly CourseSummary[];
	archived: readonly CourseSummary[];
	library: readonly LibraryEntry[];
	busyId: string | null;
	error: string | null;
	onAdd: (libraryId: string) => void;
	onRestore: (trackId: string) => void;
}

export function TracksBody({ active, archived, library, busyId, error, onAdd, onRestore, community }: TracksBodyProps) {
	const minutes = active.reduce((sum, t) => sum + t.minutesLeft, 0);
	const urgentId = active.reduce<CourseSummary | null>((top, t) => (t.dueReviews > (top?.dueReviews ?? 0) ? t : top), null)?.id;
	const shelf = library.filter((l) => ![...active, ...archived].some((t) => t.origin === "library" && isCopyOf(t.id, l.id)));
	return (
		<div className="space-y-10">
			<Stage
				title={active.length > 0 ? "Your tracks" : "Tracks"}
				action={
					<>
						<LinkButton href="/tracks/new" size="xl" variant="glass">
							<Plus />
							Plan a track
						</LinkButton>
						<LinkButton href="/tracks/import" size="xl" variant="glass">
							Import a list
						</LinkButton>
					</>
				}
			>
				{active.length === 0
					? "No tracks yet. Tell Renfy what you want to learn, add a curated track, or bring in a list you already have."
					: `${active.length} ${active.length === 1 ? "track" : "tracks"}, ${timeLeft(minutes)} of study left.`}
			</Stage>

			{error ? (
				<p role="alert" className="px-1 text-base text-destructive">
					{error}
				</p>
			) : null}

			{active.length > 0 ? (
				<ul aria-label="Your tracks" className={rowsPanel}>
					{active.map((t) => (
						<TrackRow key={t.id} track={t} urgent={t.id === urgentId} />
					))}
				</ul>
			) : (
				<EmptyState title="Start with one track" equipment={<Equipment kind="book" size={72} />}>
					{library.length > 0 ? "Plan one with Renfy, import a list, or pick a curated track below. Those are planned already." : "Renfy looks for the best material and plans the track around your time."}
				</EmptyState>
			)}

			{shelf.length > 0 ? <Shelf shelf={shelf} busyId={busyId} onAdd={onAdd} /> : null}

			{community}

			{archived.length > 0 ? (
				<details className="group">
					<summary className="flex min-h-10 w-fit cursor-pointer list-none items-center gap-1.5 rounded-lg px-1 text-base font-medium text-muted-foreground transition-colors hover:text-foreground [&::-webkit-details-marker]:hidden">
						<ChevronRight className="size-4 transition-transform group-open:rotate-90" aria-hidden="true" />
						Archived ({archived.length})
					</summary>
					<ul aria-label="Archived tracks" className={cn(rowsPanel, "mt-4")}>
						{archived.map((t) => (
							<TrackRow key={t.id} track={t} busy={busyId === t.id} onRestore={() => onRestore(t.id)} />
						))}
					</ul>
				</details>
			) : null}
		</div>
	);
}

export function TracksPage() {
	const router = useRouter();
	const tracks = useEndpoint("tracks");
	const library = useEndpoint("library");
	const add = useMutation(useMutate("addTrack", { invalidates: ["tracks", "today", "library"] }));
	const patch = useMutation(useMutate("patchTrack", { invalidates: ["tracks", "today", "track"] }));
	const [busyId, setBusyId] = useState<string | null>(null);
	const [error, setError] = useState<string | null>(null);

	if (tracks.isPending) {
		return (
			<PageLoading title="Your tracks" label="Loading your tracks" className="space-y-9" />
		);
	}
	if (tracks.isError || !tracks.data) {
		return (
			<EmptyState title="Your tracks did not load" action={<Button onClick={() => void tracks.refetch()}>Try again</Button>}>
				Check your connection and try once more.
			</EmptyState>
		);
	}

	const onAdd = async (libraryId: string) => {
		setBusyId(`library:${libraryId}`);
		setError(null);
		try {
			const { trackId } = await add.mutateAsync({ body: { libraryId } });
			router.push(`/tracks/${encodeURIComponent(trackId)}`);
		} catch (err) {
			setError(messageOf(err, "That track was not added. Try again."));
			setBusyId(null);
		}
	};

	const onRestore = async (trackId: string) => {
		setBusyId(trackId);
		setError(null);
		try {
			await patch.mutateAsync({ params: { id: trackId }, body: { archived: false } });
		} catch (err) {
			setError(messageOf(err, "That track was not brought back. Try again."));
		} finally {
			setBusyId(null);
		}
	};

	return (
		<TracksBody
			active={tracks.data.active}
			archived={tracks.data.archived}
			library={library.data ?? []}
			busyId={busyId}
			error={error}
			onAdd={(id) => void onAdd(id)}
			onRestore={(id) => void onRestore(id)}
			community={<CommunitySection onOpen={(trackId) => router.push(`/tracks/${encodeURIComponent(trackId)}`)} />}
		/>
	);
}

// trackColor is re-exported so a test can check that tiles and the track page agree on a colour.
export { trackColor };
