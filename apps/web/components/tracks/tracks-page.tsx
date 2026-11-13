"use client";

/**
 * The tracks page: a stage, one tile per track, the curated tracks by subject, and the
 * archived tracks. TracksBody is props in, markup out.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { ChevronRight, Plus } from "lucide-react";
import { useEndpoint, useMutate } from "@renfy/client/react";
import type { CourseSummary } from "@renfy/core/course";
import type { LibraryEntry } from "@renfy/core/course-library";
import { areaGroups, entryScale, entryShelfLine, type ShelfFilter } from "@renfy/core/track-shelf";
import type { TrackColorName } from "@renfy/tokens";
import { trackColor } from "@renfy/tokens";
import { Button, Card, EmptyState, Equipment, LinkButton, PageLoading, ProgressBar, Stage } from "@/components/ui";
import { CommunitySection } from "./community";
import { ShelfFilters } from "./shelf-filters";
import { isCopyOf, messageOf, timeLeft, trackArt, trackFill, trackInk } from "./track-utils";

const sectionTitle = "font-display text-xl font-bold leading-tight";

/** What a tile says under its bar: the count, reviews due, and what is next. */
function TileProgress({ track, color }: { track: CourseSummary; color: TrackColorName }) {
	const pct = track.total === 0 ? 0 : (track.done / track.total) * 100;
	const finished = track.total > 0 && track.done === track.total;
	return (
		<span className="mt-auto block pt-5">
			<ProgressBar value={pct} color={trackFill(color)} label={`${track.done} of ${track.total} done`} />
			<span className="mt-2 flex items-baseline justify-between gap-3 text-sm text-muted-foreground">
				<span className="shrink-0 tabular-nums">
					{track.done} of {track.total}
				</span>
				{track.dueReviews > 0 ? (
					<span className="truncate" style={{ color: trackInk(color) }}>
						{track.dueReviews} {track.dueReviews === 1 ? "review" : "reviews"} due
					</span>
				) : null}
			</span>
			<span className="mt-1.5 block truncate text-base font-medium">
				{finished ? "Finished" : track.nextTitle ? `Next: ${track.nextTitle}` : "Nothing planned yet"}
			</span>
		</span>
	);
}

const tileClass = "flex h-full flex-col rounded-2xl border border-border bg-card p-5";
const tileTitle = "font-display mt-3 line-clamp-2 text-xl font-bold leading-[1.2]";

function TrackTile({ track, busy, onRestore }: { track: CourseSummary; busy?: boolean; onRestore?: () => void }) {
	const art = trackArt(track.id, track.unit);
	const href = `/tracks/${encodeURIComponent(track.id)}`;
	if (onRestore) {
		return (
			<li className={tileClass}>
				<Equipment kind={art.kind} size={72} className="-ml-1 opacity-70" />
				<Link href={href} className={`${tileTitle} hover:underline`}>
					{track.title}
				</Link>
				<TileProgress track={track} color={art.color} />
				<Button size="sm" variant="secondary" className="mt-4 self-start" disabled={busy} onClick={onRestore}>
					{busy ? "Bringing back" : "Bring back"}
				</Button>
			</li>
		);
	}
	return (
		<li>
			<Link href={href} className={`${tileClass} transition-colors hover:bg-accent`}>
				<Equipment kind={art.kind} size={72} className="-ml-1" />
				<span className={tileTitle}>{track.title}</span>
				<TileProgress track={track} color={art.color} />
			</Link>
		</li>
	);
}

function ShelfCard({ entry, adding, onAdd }: { entry: LibraryEntry; adding: boolean; onAdd: () => void }) {
	const art = trackArt(entry.id, entry.unit);
	const shelfLine = entryShelfLine(entry);
	return (
		// The whole card opens the track. The title's link stretches over it; Add sits above that link, not inside it.
		<Card className="group/card relative flex h-full flex-col transition-colors hover:bg-accent">
			<div className="flex items-start gap-4">
				<Equipment kind={art.kind} size={56} className="shrink-0" />
				<div className="min-w-0">
					<h3 className="font-display line-clamp-2 text-lg font-bold leading-tight">
						<Link
							href={`/tracks/curated/${encodeURIComponent(entry.id)}`}
							className="after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-primary group-hover/card:underline"
						>
							{entry.title}
						</Link>
					</h3>
					{shelfLine ? <p className="mt-1 text-sm font-medium text-primary">{shelfLine}</p> : null}
					<p className="mt-1 text-sm text-muted-foreground">{entryScale(entry)}</p>
				</div>
			</div>
			{entry.summary ? <p className="mt-3 line-clamp-3 text-base text-muted-foreground">{entry.summary}</p> : null}
			{entry.prerequisites ? <p className="mt-2 line-clamp-3 text-sm text-muted-foreground">Know first: {entry.prerequisites}</p> : null}
			<div className="mt-auto pt-4">
				<Button size="sm" variant="secondary" className="relative z-10" disabled={adding} onClick={onAdd} aria-label={`Add ${entry.title}`}>
					{adding ? "Adding" : "Add"}
				</Button>
			</div>
		</Card>
	);
}

/** The curated tracks the learner does not have yet, by subject, with filters to narrow them. */
function Shelf({ shelf, busyId, onAdd }: { shelf: readonly LibraryEntry[]; busyId: string | null; onAdd: (libraryId: string) => void }) {
	const [filter, setFilter] = useState<ShelfFilter>({});
	const groups = areaGroups(shelf, filter);
	return (
		<section aria-label="Curated tracks" className="space-y-4">
			<div className="px-1">
				<h2 className={sectionTitle}>Curated tracks</h2>
				<p className="mt-1 text-base text-muted-foreground">Planned already, built on free material. Add one and start today.</p>
			</div>
			<ShelfFilters entries={shelf} value={filter} onChange={setFilter} />
			{groups.length === 0 ? <p className="px-1 text-base text-muted-foreground">No tracks match. Choose All subjects or All levels to see more.</p> : null}
			{groups.map((g) => (
				<div key={g.area ?? "more"} role="group" aria-label={g.label} className="space-y-3">
					{groups.length > 1 || g.area ? <h3 className="px-1 text-lg font-bold">{g.label}</h3> : null}
					<ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
						{g.entries.map((entry) => (
							<li key={entry.id}>
								<ShelfCard entry={entry} adding={busyId === `library:${entry.id}`} onAdd={() => onAdd(entry.id)} />
							</li>
						))}
					</ul>
				</div>
			))}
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
	const shelf = library.filter((l) => ![...active, ...archived].some((t) => t.origin === "library" && isCopyOf(t.id, l.id)));
	const lead = active[0];
	const art = lead ? trackArt(lead.id, lead.unit) : trackArt("book", "section", "cobalt");
	return (
		<div className="space-y-9">
			<Stage
				title="Your tracks"
				equipment={<Equipment kind={art.kind} size={128} float className="max-sm:size-24!" />}
				action={
					<>
						<LinkButton href="/tracks/new" size="xl">
							<Plus />
							Plan a track
						</LinkButton>
						<LinkButton href="/tracks/import" size="xl" variant="ghost">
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
				<ul aria-label="Your tracks" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
					{active.map((t) => (
						<TrackTile key={t.id} track={t} />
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
					<ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
						{archived.map((t) => (
							<TrackTile key={t.id} track={t} busy={busyId === t.id} onRestore={() => onRestore(t.id)} />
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
