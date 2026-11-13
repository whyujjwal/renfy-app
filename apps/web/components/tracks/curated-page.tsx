"use client";

/**
 * A curated track's own page (/tracks/curated/<id>): what is in it before the learner adds it.
 * CuratedBody is props in, markup out; CuratedTrackPage loads the track and does the adding.
 */
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useEndpoint, useMutate } from "@renfy/client/react";
import type { BudgetNotice as Notice } from "@renfy/core/budget";
import type { LibraryTrackView } from "@renfy/core/course-library";
import { PageTitle } from "@/components/shell/top-bar";
import { BudgetNotice, Button, EmptyState, Equipment, LinkButton, PageLoading, Stage } from "@/components/ui";
import { CuratedContents, CuratedFacts } from "./curated-contents";
import { copyOfLibrary, messageOf, noticeOf, trackArt } from "./track-utils";

export interface CuratedBodyProps {
	view: LibraryTrackView;
	/** The id of the learner's own copy, when they have one. */
	copyId: string | null;
	/** True while the learner's tracks are still loading, so the main action does not flicker. */
	checking?: boolean;
	adding: boolean;
	error: string | null;
	notice: Notice | null;
	onAdd: () => void;
}

export function CuratedBody({ view, copyId, checking, adding, error, notice, onAdd }: CuratedBodyProps) {
	const { entry } = view;
	const art = trackArt(entry.id, entry.unit);
	return (
		<div className="space-y-9">
			<Stage
				title={entry.title}
				equipment={<Equipment kind={art.kind} size={128} float className="max-sm:size-24!" />}
				action={
					<>
						{copyId ? (
							<LinkButton href={`/tracks/${encodeURIComponent(copyId)}`} size="xl">
								Open your copy
							</LinkButton>
						) : (
							<Button size="xl" disabled={adding || checking} onClick={onAdd}>
								{adding ? "Adding" : "Add to my tracks"}
							</Button>
						)}
						<LinkButton href="/tracks" size="xl" variant="ghost">
							Back to tracks
						</LinkButton>
					</>
				}
			>
				{entry.summary ? <span className="block">{entry.summary}</span> : null}
				<CuratedFacts entry={entry} className="mt-3 text-foreground/80" />
			</Stage>
			{notice ? (
				<BudgetNotice notice={notice} className="max-w-xl" />
			) : error ? (
				<p role="alert" className="px-1 text-base text-destructive">
					{error}
				</p>
			) : null}
			<CuratedContents view={view} />
		</div>
	);
}

export function CuratedTrackPage({ id }: { id: string }) {
	const router = useRouter();
	const track = useEndpoint("libraryTrack", { params: { id } });
	const mine = useEndpoint("tracks");
	const add = useMutation(useMutate("addTrack", { invalidates: ["tracks", "today", "library"] }));
	const [error, setError] = useState<string | null>(null);
	const [notice, setNotice] = useState<Notice | null>(null);
	const [busy, setBusy] = useState(false);

	if (track.isPending) return <PageLoading label="Loading the track" className="space-y-9" />;
	if (track.isError || !track.data) {
		const gone = (track.error as { status?: number } | null)?.status === 404;
		return (
			<EmptyState
				title={gone ? "That track was not found" : "The track did not load"}
				action={gone ? <LinkButton href="/tracks">Back to tracks</LinkButton> : <Button onClick={() => void track.refetch()}>Try again</Button>}
			>
				{gone ? "It may have been renamed or taken off the shelf." : "Check your connection and try once more."}
			</EmptyState>
		);
	}

	const copyId = mine.data ? copyOfLibrary([...mine.data.active, ...mine.data.archived], id) : null;
	const onAdd = async () => {
		setBusy(true);
		setError(null);
		setNotice(null);
		try {
			const { trackId } = await add.mutateAsync({ body: { libraryId: id } });
			router.push(`/tracks/${encodeURIComponent(trackId)}`);
		} catch (err) {
			const n = noticeOf(err);
			if (n) setNotice(n);
			else setError(messageOf(err, "That track was not added. Try again."));
			setBusy(false);
		}
	};

	return (
		<>
			<PageTitle title={track.data.entry.title} />
			<CuratedBody view={track.data} copyId={copyId} checking={mine.isPending} adding={busy} error={error} notice={notice} onAdd={() => void onAdd()} />
		</>
	);
}
