"use client";

/**
 * The tracks page: a stage, one tile per track, the ready-made shelf, and the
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
import type { TrackColorName } from "@renfy/tokens";
import { trackColor } from "@renfy/tokens";
import { Button, Card, EmptyState, Equipment, LinkButton, ProgressBar, Spinner, Stage } from "@/components/ui";
import { isCopyOf, messageOf, shelfColor, timeLeft, trackArt, trackFill, trackInk } from "./track-utils";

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

function ShelfCard({ entry, color, adding, onAdd }: { entry: LibraryEntry; color: TrackColorName; adding: boolean; onAdd: () => void }) {
	const art = trackArt(entry.id, entry.unit, color);
	const size = entry.unit === "problem" ? `${entry.sections} problems` : `${entry.sections} sections`;
	return (
		<Card className="flex h-full flex-col">
			<div className="flex items-start gap-4">
				<Equipment kind={art.kind} size={56} className="shrink-0" />
				<div className="min-w-0">
					<h3 className="font-display line-clamp-2 text-lg font-bold leading-tight">{entry.title}</h3>
					<p className="mt-1 text-sm text-muted-foreground">
						{size}, about {entry.hours} {entry.hours === 1 ? "hour" : "hours"}
					</p>
				</div>
			</div>
			{entry.summary ? <p className="mt-3 line-clamp-3 text-base text-muted-foreground">{entry.summary}</p> : null}
			<div className="mt-auto pt-4">
				<Button size="sm" variant="secondary" disabled={adding} onClick={onAdd} aria-label={`Add ${entry.title}`}>
					{adding ? "Adding" : "Add"}
				</Button>
			</div>
		</Card>
	);
}

export interface TracksBodyProps {
	active: readonly CourseSummary[];
	archived: readonly CourseSummary[];
	library: readonly LibraryEntry[];
	busyId: string | null;
	error: string | null;
	onAdd: (libraryId: string) => void;
	onRestore: (trackId: string) => void;
}

export function TracksBody({ active, archived, library, busyId, error, onAdd, onRestore }: TracksBodyProps) {
	const minutes = active.reduce((sum, t) => sum + t.minutesLeft, 0);
	const shelf = library.filter((l) => ![...active, ...archived].some((t) => t.origin === "library" && isCopyOf(t.id, l.id)));
	const lead = active[0];
	const art = lead ? trackArt(lead.id, lead.unit) : trackArt("python", "section", "cobalt");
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
					? "No tracks yet. Tell Renfy what you want to learn, add a ready-made track, or bring in a list you already have."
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
					{library.length > 0 ? "Plan one with Renfy, import a list, or pick a ready-made track below. Those are planned already." : "Renfy looks for the best material and plans the track around your time."}
				</EmptyState>
			)}

			{shelf.length > 0 ? (
				<section aria-label="Ready-made tracks">
					<div className="px-1">
						<h2 className={sectionTitle}>Ready-made tracks</h2>
						<p className="mt-1 text-base text-muted-foreground">Planned already. Add one and start today.</p>
					</div>
					<ul className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
						{shelf.map((entry, i) => (
							<li key={entry.id}>
								<ShelfCard entry={entry} color={shelfColor(i)} adding={busyId === `library:${entry.id}`} onAdd={() => onAdd(entry.id)} />
							</li>
						))}
					</ul>
				</section>
			) : null}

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
			<div className="flex justify-center py-24">
				<Spinner className="size-6" label="Loading your tracks" />
			</div>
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
		/>
	);
}

// trackColor is re-exported so a test can check that tiles and the track page agree on a colour.
export { trackColor };
