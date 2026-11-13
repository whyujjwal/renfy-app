"use client";

/**
 * A curated track's own page (/tracks/curated/<id>): what is in it before the learner adds it.
 * The stage names it and says who it is for; the cover sits beside a table of facts; then what the
 * learner will be able to do, the add button, and the chapters with their sections.
 * CuratedBody is props in, markup out; CuratedTrackPage loads the track and does the adding.
 */
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { useMutation } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";
import { useEndpoint, useMutate } from "@renfy/client/react";
import type { BudgetNotice as Notice } from "@renfy/core/budget";
import { TRACK_AREA_LABEL, TRACK_LEVEL_LABEL } from "@renfy/core/course";
import type { LibraryTrackView } from "@renfy/core/course-library";
import { PageTitle } from "@/components/shell/top-bar";
import { BudgetNotice, Button, EmptyState, LinkButton, PageLoading, Stage, TrackCover } from "@/components/ui";
import { cn } from "@/lib/cn";
import { CuratedContents, materialLine } from "./curated-contents";
import { copyOfLibrary, messageOf, noticeOf, safeUrl } from "./track-utils";

/**
 * The first sentence of a summary, for the stage, and the rest, for under the facts. A sentence ends
 * at a full stop, question or exclamation mark followed by a space and a capital letter, so "d2l.ai"
 * and "6.5840" stay whole.
 */
export function splitSummary(summary: string): { lead: string; rest: string } {
	const text = summary.trim();
	const end = /[.!?](?=\s+[A-Z])/.exec(text);
	if (!end) return { lead: text, rest: "" };
	return { lead: text.slice(0, end.index + 1), rest: text.slice(end.index + 1).trim() };
}

function Fact({ label, mono, children }: { label: string; mono?: boolean; children: ReactNode }) {
	return (
		<div className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-x-4 px-4 py-2.5 sm:grid-cols-[8rem_minmax(0,1fr)]">
			<dt className="text-sm text-muted-foreground">{label}</dt>
			<dd className={cn("min-w-0 text-sm text-foreground", mono && "font-mono text-[13px] tabular-nums")}>{children}</dd>
		</div>
	);
}

/** The main material, linked; alone, what it is and why it was chosen; with more, a note that the rest are listed below. */
function Source({ view }: { view: LibraryTrackView }) {
	const [main, ...more] = view.materials;
	if (!main) return null;
	const href = safeUrl(main.url);
	return (
		<>
			{href ? (
				<a href={href} target="_blank" rel="noopener noreferrer" className="font-medium text-primary underline-offset-2 hover:underline">
					{main.title}
					{/* The no-break space keeps the icon with the last word. */}
					<span className="whitespace-nowrap">
						{"\u00a0"}
						<ExternalLink className="inline-block size-3.5 align-[-2px]" aria-hidden="true" />
					</span>
				</a>
			) : (
				<span className="font-medium">{main.title}</span>
			)}
			<span className="block text-muted-foreground">{more.length > 0 ? `and ${more.length} more, listed below` : materialLine(main)}</span>
			{/* With one source there is no Built on list, so why this source is said here. */}
			{more.length === 0 && main.why ? <span className="mt-1 block text-muted-foreground">{main.why}</span> : null}
		</>
	);
}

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
	const { lead, rest } = splitSummary(entry.summary ?? "");
	const problems = entry.unit === "problem";
	return (
		<div className="space-y-10">
			<Stage
				title={entry.title}
				action={
					<LinkButton href="/tracks" size="lg" variant="glass">
						Back to tracks
					</LinkButton>
				}
			>
				{lead || null}
			</Stage>

			<section aria-label="About this track" className="grid gap-6 md:grid-cols-[288px_minmax(0,1fr)] md:items-start md:gap-8">
				<div className="aspect-[2/1] overflow-hidden rounded-[14px] border border-border md:aspect-auto md:h-[200px]" aria-hidden="true">
					<TrackCover id={entry.id} variant="shelf" />
				</div>
				<div className="min-w-0 max-w-2xl">
					<dl className="divide-y divide-border rounded-[14px] border border-border bg-card">
						{entry.level ? <Fact label="Level">{TRACK_LEVEL_LABEL[entry.level]}</Fact> : null}
						{entry.area ? <Fact label="Subject">{TRACK_AREA_LABEL[entry.area]}</Fact> : null}
						<Fact label={problems ? "Problems" : "Sections"} mono>
							{entry.sections}
						</Fact>
						<Fact label="Length" mono>
							about {entry.hours} {entry.hours === 1 ? "hour" : "hours"}
						</Fact>
						{view.materials.length > 0 ? (
							<Fact label="Source">
								<Source view={view} />
							</Fact>
						) : null}
						{entry.prerequisites ? <Fact label="Know first">{entry.prerequisites}</Fact> : null}
					</dl>
					{rest ? <p className="mt-5 text-base leading-relaxed text-foreground">{rest}</p> : null}
					<div className="mt-5 flex flex-wrap items-center gap-3">
						{copyId ? (
							<LinkButton href={`/tracks/${encodeURIComponent(copyId)}`} size="lg">
								Open your copy
							</LinkButton>
						) : (
							<Button size="lg" disabled={adding || checking} onClick={onAdd}>
								{adding ? "Adding" : "Add to my tracks"}
							</Button>
						)}
						{copyId ? <span className="text-sm text-muted-foreground">It is already in your tracks.</span> : null}
					</div>
					{notice ? (
						<BudgetNotice notice={notice} className="mt-4 max-w-xl" />
					) : error ? (
						<p role="alert" className="mt-3 text-base text-destructive">
							{error}
						</p>
					) : null}
				</div>
			</section>

			<CuratedContents view={view} materials={view.materials.length > 1} />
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
