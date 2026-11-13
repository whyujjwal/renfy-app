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
import { trackColor } from "@renfy/tokens";
import { Button, Chip, EmptyState, Equipment, LinkButton, PageLoading, ProgressBar, Stage } from "@/components/ui";
import { cn } from "@/lib/cn";
import { TrackCardShell, cardMeta, cardTitle } from "./track-card";
import { CommunitySection } from "./community";
import { ShelfFilters } from "./shelf-filters";
import { isCopyOf, messageOf, timeLeft } from "./track-utils";

const sectionTitle = "font-display text-xl font-medium leading-tight tracking-[-0.015em]";

const SOURCE: Record<CourseSummary["origin"], string> = { book: "A book", designed: "Planned for you", library: "Curated track", imported: "Your list" };

/** What a tile says under its title: the bar, the count, reviews due, and what is next. */
function TileProgress({ track, urgent }: { track: CourseSummary; urgent: boolean }) {
	const pct = track.total === 0 ? 0 : (track.done / track.total) * 100;
	const finished = track.total > 0 && track.done === track.total;
	return (
		<span className="mt-auto block pt-4">
			<ProgressBar value={pct} label={`${track.done} of ${track.total} done`} />
			<span className={cardMeta}>
				<span>
					{track.done} of {track.total}
				</span>
				{track.dueReviews > 0 ? (
					<Chip tone={urgent ? "now" : "brand"} className="px-2 py-0 font-sans text-[12px]">
						{track.dueReviews} {track.dueReviews === 1 ? "review" : "reviews"} due
					</Chip>
				) : null}
			</span>
			<span className="mt-2 block truncate text-sm font-medium">
				{finished ? "Finished" : track.nextTitle ? `Next: ${track.nextTitle}` : "Nothing planned yet"}
			</span>
		</span>
	);
}

function TrackTile({ track, urgent = false, busy, onRestore }: { track: CourseSummary; urgent?: boolean; busy?: boolean; onRestore?: () => void }) {
	const href = `/tracks/${encodeURIComponent(track.id)}`;
	const head = (
		<>
			<span className={cn(cardTitle, "block")}>{track.title}</span>
			<span className="mt-0.5 block truncate text-sm text-muted-foreground">{SOURCE[track.origin]}</span>
		</>
	);
	if (onRestore) {
		return (
			<li>
				<TrackCardShell id={track.id} className="opacity-90">
					<Link href={href} className="hover:underline">
						{head}
					</Link>
					<TileProgress track={track} urgent={false} />
					<Button size="sm" variant="secondary" className="mt-4 self-start" disabled={busy} onClick={onRestore}>
						{busy ? "Bringing back" : "Bring back"}
					</Button>
				</TrackCardShell>
			</li>
		);
	}
	return (
		<li>
			<Link href={href} className="group/card block h-full rounded-[14px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
				<TrackCardShell id={track.id} className="transition-colors group-hover/card:bg-accent">
					{head}
					<TileProgress track={track} urgent={urgent} />
				</TrackCardShell>
			</Link>
		</li>
	);
}

function ShelfCard({ entry, adding, onAdd }: { entry: LibraryEntry; adding: boolean; onAdd: () => void }) {
	const shelfLine = entryShelfLine(entry);
	return (
		// The whole card opens the track. The title's link stretches over it; Add sits above that link, not inside it.
		<TrackCardShell id={entry.id} className="group/card relative transition-colors hover:bg-accent">
			<h3 className={cardTitle}>
				<Link
					href={`/tracks/curated/${encodeURIComponent(entry.id)}`}
					className="after:absolute after:inset-0 after:rounded-[14px] focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-primary group-hover/card:underline"
				>
					{entry.title}
				</Link>
			</h3>
			{shelfLine ? <p className="mt-0.5 text-sm font-medium text-primary">{shelfLine}</p> : null}
			{entry.summary ? <p className="mt-2 line-clamp-3 text-sm text-muted-foreground">{entry.summary}</p> : null}
			{entry.prerequisites ? <p className="mt-2 line-clamp-3 text-sm text-muted-foreground">Know first: {entry.prerequisites}</p> : null}
			<div className="mt-auto">
				<p className={cardMeta}>{entryScale(entry)}</p>
				<Button size="sm" variant="secondary" className="relative z-10 mt-3" disabled={adding} onClick={onAdd} aria-label={`Add ${entry.title}`}>
					{adding ? "Adding" : "Add"}
				</Button>
			</div>
		</TrackCardShell>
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
					{groups.length > 1 || g.area ? <h3 className="px-1 font-display text-lg font-medium">{g.label}</h3> : null}
					<ul className="grid grid-cols-2 gap-4 max-sm:grid-cols-1 lg:grid-cols-3 xl:grid-cols-4">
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
	const urgentId = active.reduce<CourseSummary | null>((top, t) => (t.dueReviews > (top?.dueReviews ?? 0) ? t : top), null)?.id;
	const shelf = library.filter((l) => ![...active, ...archived].some((t) => t.origin === "library" && isCopyOf(t.id, l.id)));
	return (
		<div className="space-y-9">
			<Stage
				title="Your tracks"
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
				<ul aria-label="Your tracks" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
					{active.map((t) => (
						<TrackTile key={t.id} track={t} urgent={t.id === urgentId} />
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
					<ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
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
