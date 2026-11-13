"use client";

/**
 * Community tracks: what other learners planned and shared. A few on the Tracks page, all of them (with a
 * search) on /tracks/community, a preview of one with its sections and links, a way to add it and a way to
 * report it. Everything a learner wrote is shown as plain text, never as HTML or Markdown.
 * The bodies are props in, markup out; the containers below them read and write.
 */
import Link from "next/link";
import { useState } from "react";
import { keepPreviousData, useMutation } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";
import { useEndpoint, useMutate } from "@renfy/client/react";
import { COMMUNITY_LIMITS } from "@renfy/core/contract";
import { COMMUNITY_PAGE_SIZE, COMMUNITY_PREVIEW_COUNT, authorLine, checkReason, type CommunityPage as Page, type CommunityTrack, type CommunityTrackDetail, type OwnShare } from "@renfy/core/community";
import { Button, Dialog, EmptyState, Equipment, Field, Input, LinkButton, PageLoading, Stage, Textarea } from "@/components/ui";
import { ShareStateLine, WithdrawDialog } from "./share-panel";
import { messageOf, safeUrl } from "./track-utils";
import { CardSize, TrackCardShell, aboveStretched, cardTitle, stretched } from "./track-card";

const sectionTitle = "font-display text-xl font-medium leading-tight tracking-[-0.015em]";

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const sizeLine = (t: Pick<CommunityTrack, "sections" | "hours" | "unit">) => `${plural(t.sections, t.unit)}, about ${plural(t.hours, "hour")}`;
const learnersLine = (n: number) => (n === 0 ? "Nobody has added it yet" : `${plural(n, "learner")} added it`);

/**
 * One community track in a list, drawn like a curated card: cover, title, who made it, two lines of
 * what it is, and its size. Preview covers the card, so the whole card opens the preview; Add (or
 * Open your copy) is its own control above it.
 */
export function CommunityCard({ item, adding, onPreview, onAdd }: { item: CommunityTrack; adding: boolean; onPreview: () => void; onAdd: () => void }) {
	return (
		<TrackCardShell id={item.id}>
			<h3 className={cardTitle}>{item.title}</h3>
			<p className="mt-1 truncate text-sm text-muted-foreground">
				<span className="break-words">{authorLine(item.by)}</span>, {learnersLine(item.learners).toLowerCase()}
			</p>
			<p className="mt-2 line-clamp-2 break-words text-sm text-muted-foreground">{item.description}</p>
			<div className="mt-auto">
				<CardSize count={item.sections} unit={item.unit} hours={item.hours} />
				<div className="mt-3 flex flex-wrap items-center gap-2">
					<Button size="sm" variant="secondary" className={stretched} onClick={() => (adding ? undefined : onPreview())} aria-label={`Preview ${item.title}`}>
						Preview
					</Button>
					{item.added ? (
						<LinkButton size="sm" variant="ghost" className={aboveStretched} href={`/tracks/${encodeURIComponent(item.added)}`} aria-label={`Open your copy of ${item.title}`}>
							Open your copy
						</LinkButton>
					) : (
						<Button size="sm" className={aboveStretched} disabled={adding} onClick={onAdd} aria-label={`Add ${item.title}`}>
							{adding ? "Adding" : "Add"}
						</Button>
					)}
				</div>
			</div>
		</TrackCardShell>
	);
}

/** One section of a preview: its title, and its link, which opens in a new tab. */
function PreviewSection({ title, url }: { title: string; url: string | null }) {
	const href = safeUrl(url);
	return (
		<li className="flex min-h-10 items-center justify-between gap-3 border-b border-border py-1.5 last:border-b-0">
			<span className="min-w-0 break-words text-base">{title}</span>
			{href ? (
				<a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-lg px-2 text-sm font-medium text-primary hover:underline" aria-label={`Open ${title} in a new tab`}>
					Open
					<ExternalLink className="size-3.5" aria-hidden="true" />
				</a>
			) : null}
		</li>
	);
}

export interface PreviewBodyProps {
	detail: CommunityTrackDetail;
	busy: boolean;
	error: string | null;
	reporting: boolean;
	onAdd: () => void;
	onReport: () => void;
}

/** A community track in full: who made it, what it is built on, every section with its link. */
export function PreviewBody({ detail, busy, error, reporting, onAdd, onReport }: PreviewBodyProps) {
	const chapters: Array<{ n: number; title: string; items: Array<{ id: string; title: string; url: string | null }> }> = [];
	for (const s of detail.sectionList) {
		let c = chapters.find((x) => x.n === s.chapter);
		if (!c) chapters.push((c = { n: s.chapter, title: s.chapterTitle, items: [] }));
		c.items.push({ id: s.id, title: s.title, url: s.url });
	}
	return (
		<div className="space-y-5">
			<div>
				<p className="text-sm text-muted-foreground">
					<span className="break-words">{authorLine(detail.by)}</span>, {learnersLine(detail.learners).toLowerCase()}, {sizeLine(detail)}
				</p>
				<p className="mt-2 whitespace-pre-line break-words text-base">{detail.description}</p>
			</div>
			{detail.materialList.length > 0 ? (
				<section aria-label="Materials">
					<h3 className="font-display text-base font-medium">What it is built on</h3>
					<ul className="mt-1 space-y-0.5">
						{detail.materialList.map((m) => {
							const href = safeUrl(m.url);
							return (
								<li key={`${m.title}-${m.url}`} className="text-base text-muted-foreground">
									{href ? (
										<a href={href} target="_blank" rel="noopener noreferrer" className="break-words text-primary hover:underline">
											{m.title}
										</a>
									) : (
										<span className="break-words">{m.title}</span>
									)}
								</li>
							);
						})}
					</ul>
				</section>
			) : null}
			<section aria-label="Sections">
				<h3 className="font-display text-base font-medium">{plural(detail.sections, detail.unit)}</h3>
				<p className="mt-0.5 text-sm text-muted-foreground">Links open in a new tab.</p>
				<div className="mt-2 space-y-3">
					{chapters.map((c) => (
						<div key={`${c.n}-${c.title}`}>
							{chapters.length > 1 ? <h4 className="break-words text-sm font-medium text-muted-foreground">{c.title}</h4> : null}
							<ul>
								{c.items.map((s) => (
									<PreviewSection key={s.id} title={s.title} url={s.url} />
								))}
							</ul>
						</div>
					))}
				</div>
			</section>
			{error ? (
				<p role="alert" className="text-base text-destructive">
					{error}
				</p>
			) : null}
			<div className="flex flex-wrap items-center justify-between gap-2">
				{detail.reported ? (
					<span className="text-sm text-muted-foreground">You reported this track.</span>
				) : (
					<Button variant="ghost" disabled={busy || reporting} onClick={onReport}>
						Report this track
					</Button>
				)}
				{detail.added ? (
					<LinkButton href={`/tracks/${encodeURIComponent(detail.added)}`}>Open your copy</LinkButton>
				) : (
					<Button disabled={busy} onClick={onAdd}>
						{busy ? "Adding" : "Add to my tracks"}
					</Button>
				)}
			</div>
		</div>
	);
}

export function ReportForm({ busy, error, onSend, onCancel }: { busy: boolean; error: string | null; onSend: (reason: string) => void; onCancel: () => void }) {
	const [text, setText] = useState("");
	const checked = checkReason(text);
	const length = text.trim().length;
	return (
		<form
			className="space-y-4"
			onSubmit={(e) => {
				e.preventDefault();
				if (checked.ok && !busy) onSend(checked.text);
			}}
		>
			<Field label="What is wrong with it?" hint={`${COMMUNITY_LIMITS.reportMin} to ${COMMUNITY_LIMITS.reportMax} characters. ${length > 0 ? `${length} so far.` : "The owner reads every report."}`}>
				{(p) => <Textarea {...p} data-autofocus="" rows={4} value={text} maxLength={COMMUNITY_LIMITS.reportMax * 2} disabled={busy} onChange={(e) => setText(e.target.value)} />}
			</Field>
			{error ? (
				<p role="alert" className="text-base text-destructive">
					{error}
				</p>
			) : null}
			<div className="flex flex-wrap justify-end gap-2">
				<Button type="button" variant="ghost" disabled={busy} onClick={onCancel}>
					Back
				</Button>
				<Button type="submit" disabled={busy || !checked.ok}>
					{busy ? "Sending" : "Send report"}
				</Button>
			</div>
		</form>
	);
}

/** The preview dialog of one community track, with adding and reporting. */
export function CommunityPreview({ id, onClose, onAdded }: { id: string; onClose: () => void; onAdded: (trackId: string) => void }) {
	const detail = useEndpoint("communityTrack", { params: { id } });
	const add = useMutation(useMutate("addCommunityTrack", { invalidates: ["tracks", "today", "community", "communityTrack"] }));
	const report = useMutation(useMutate("reportCommunityTrack", { invalidates: ["communityTrack"] }));
	const [mode, setMode] = useState<"preview" | "report" | "reported">("preview");
	const [error, setError] = useState<string | null>(null);
	const d = detail.data;
	const title = d?.title ?? "Community track";
	return (
		<Dialog open onClose={onClose} title={mode === "preview" ? title : "Report this track"} description={mode === "preview" ? undefined : mode === "report" ? title : undefined} className="sm:max-w-2xl">
			{detail.isPending ? (
				<p role="status" className="text-base text-muted-foreground">
					Loading the track
				</p>
			) : detail.isError || !d ? (
				<div className="space-y-3">
					<p className="text-base text-muted-foreground">{(detail.error as { status?: number } | null)?.status === 404 ? "This track is not shared any more." : "This did not load. Check your connection and try again."}</p>
					<div className="flex gap-2">
						<Button variant="secondary" onClick={() => void detail.refetch()}>
							Try again
						</Button>
						<Button variant="ghost" onClick={onClose}>
							Close
						</Button>
					</div>
				</div>
			) : mode === "report" ? (
				<ReportForm
					busy={report.isPending}
					error={error}
					onCancel={() => {
						setMode("preview");
						setError(null);
					}}
					onSend={(reason) => {
						setError(null);
						report.mutate({ params: { id }, body: { reason } }, { onSuccess: () => setMode("reported"), onError: (err) => setError(messageOf(err, "That did not send. Try again.")) });
					}}
				/>
			) : mode === "reported" ? (
				<div className="space-y-3">
					<p role="status" className="text-base">
						Sent. The owner will look at this track.
					</p>
					<div className="flex justify-end">
						<Button onClick={onClose}>Close</Button>
					</div>
				</div>
			) : (
				<PreviewBody
					detail={d}
					busy={add.isPending}
					error={error}
					reporting={false}
					onReport={() => {
						setError(null);
						setMode("report");
					}}
					onAdd={() => {
						setError(null);
						add.mutate({ params: { id } }, { onSuccess: (r) => onAdded(r.trackId), onError: (err) => setError(messageOf(err, "That track was not added. Try again.")) });
					}}
				/>
			)}
		</Dialog>
	);
}

// ------------------------------------------------------------------ Tracks you shared

/** One row of "Tracks you shared". */
export function SharedRow({ share, onWithdraw }: { share: OwnShare; onWithdraw: () => void }) {
	return (
		<li className="rounded-[14px] border border-border bg-card p-5">
			<div className="flex flex-wrap items-start justify-between gap-3">
				<div className="min-w-0">
					{share.trackId ? (
						<Link href={`/tracks/${encodeURIComponent(share.trackId)}`} className="font-display break-words text-lg font-medium leading-tight tracking-[-0.015em] hover:underline">
							{share.title}
						</Link>
					) : (
						<span className="font-display break-words text-lg font-medium leading-tight tracking-[-0.015em]">{share.title}</span>
					)}
					<p className="mt-0.5 text-sm text-muted-foreground">{plural(share.sections, "section")}, about {plural(share.hours, "hour")}</p>
				</div>
			</div>
			<div className="mt-3">
				<ShareStateLine share={share} />
			</div>
			{share.status === "pending" || share.status === "approved" || share.live ? (
				<Button size="sm" variant="ghost" className="mt-3 -ml-3" onClick={onWithdraw}>
					Withdraw
				</Button>
			) : null}
		</li>
	);
}

/** The learner's shared tracks, hidden while there are none. */
export function SharedList() {
	const shared = useEndpoint("mySharedTracks");
	const withdraw = useMutation(useMutate("withdrawShare", { invalidates: ["mySharedTracks", "trackShare", "tracks"] }));
	const [target, setTarget] = useState<OwnShare | null>(null);
	const [error, setError] = useState<string | null>(null);
	if (!shared.data || shared.data.length === 0) return null;
	return (
		<section aria-label="Tracks you shared" className="space-y-3">
			<div className="px-1">
				<h2 className={sectionTitle}>Tracks you shared</h2>
				<p className="mt-1 text-base text-muted-foreground">Where each one stands. Learners who added a track keep their copy if you withdraw it.</p>
			</div>
			<ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
				{shared.data.map((s) => (
					<SharedRow
						key={s.id}
						share={s}
						onWithdraw={() => {
							setError(null);
							setTarget(s);
						}}
					/>
				))}
			</ul>
			{target ? (
				<WithdrawDialog
					open
					title={target.title}
					busy={withdraw.isPending}
					error={error}
					onCancel={() => setTarget(null)}
					onConfirm={() => {
						setError(null);
						withdraw.mutate({ params: { id: target.id } }, { onSuccess: () => setTarget(null), onError: (err) => setError(messageOf(err, "That did not work. Try again.")) });
					}}
				/>
			) : null}
		</section>
	);
}

// ------------------------------------------------------------------ the Tracks page's section

/** Add a community track and open it, or open the copy the learner already has. */
function useAddAndOpen(onOpen: (trackId: string) => void) {
	const add = useMutation(useMutate("addCommunityTrack", { invalidates: ["tracks", "today", "community"] }));
	const [busyId, setBusyId] = useState<string | null>(null);
	const [error, setError] = useState<string | null>(null);
	const run = async (id: string) => {
		setBusyId(id);
		setError(null);
		try {
			const r = await add.mutateAsync({ params: { id } });
			onOpen(r.trackId);
		} catch (err) {
			setError(messageOf(err, "That track was not added. Try again."));
			setBusyId(null);
		}
	};
	return { busyId, error, run };
}

export function CommunityGrid({ items, busyId, onPreview, onAdd }: { items: readonly CommunityTrack[]; busyId: string | null; onPreview: (id: string) => void; onAdd: (id: string) => void }) {
	return (
		<ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
			{items.map((item) => (
				<li key={item.id}>
					<CommunityCard item={item} adding={busyId === item.id} onPreview={() => onPreview(item.id)} onAdd={() => onAdd(item.id)} />
				</li>
			))}
		</ul>
	);
}

/** No community tracks yet: what to do. */
export function CommunityEmpty() {
	return (
		<EmptyState title="No community tracks yet" equipment={<Equipment kind="book" size={72} />} action={<LinkButton href="/tracks/new">Plan a track</LinkButton>}>
			Tracks that other learners share show up here once they are approved. Plan a track or import a list, then share it from its page.
		</EmptyState>
	);
}

function CommunityLoading() {
	return (
		<div role="status" aria-label="Loading community tracks" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
			{[0, 1, 2].map((i) => (
				<div key={i} data-placeholder className="h-64 rounded-[14px] border border-border bg-card p-5 motion-safe:animate-pulse">
					<span className="block h-4 w-1/2 rounded-full bg-secondary" />
					<span className="mt-3 block h-3 w-4/5 rounded-full bg-secondary opacity-70" />
				</div>
			))}
		</div>
	);
}

/** "Community tracks" on the Tracks page: a few, then a link to all of them. */
export function CommunitySection({ onOpen }: { onOpen: (trackId: string) => void }) {
	const list = useEndpoint("community", { query: { limit: COMMUNITY_PREVIEW_COUNT } });
	const [previewId, setPreviewId] = useState<string | null>(null);
	const adding = useAddAndOpen(onOpen);
	return (
		<>
			<SharedList />
			<section aria-label="Community tracks" className="space-y-4">
				<div className="flex flex-wrap items-end justify-between gap-3 px-1">
					<div>
						<h2 className={sectionTitle}>Community tracks</h2>
						<p className="mt-1 text-base text-muted-foreground">Planned and shared by other learners. Preview one, then add your own copy.</p>
					</div>
					{list.data && list.data.total > 0 ? (
						<LinkButton href="/tracks/community" variant="ghost">
							See all {list.data.total}
						</LinkButton>
					) : null}
				</div>
				{adding.error ? (
					<p role="alert" className="px-1 text-base text-destructive">
						{adding.error}
					</p>
				) : null}
				{list.isPending ? <CommunityLoading /> : null}
				{list.isError ? (
					<EmptyState title="Community tracks did not load" action={<Button onClick={() => void list.refetch()}>Try again</Button>}>
						Check your connection and try once more.
					</EmptyState>
				) : null}
				{list.data && list.data.items.length === 0 ? <CommunityEmpty /> : null}
				{list.data && list.data.items.length > 0 ? <CommunityGrid items={list.data.items} busyId={adding.busyId} onPreview={setPreviewId} onAdd={(id) => void adding.run(id)} /> : null}
			</section>
			{previewId ? <CommunityPreview id={previewId} onClose={() => setPreviewId(null)} onAdded={onOpen} /> : null}
		</>
	);
}

// ------------------------------------------------------------------ /tracks/community

export interface CommunityBodyProps {
	page: Page | undefined;
	query: string;
	onQuery: (q: string) => void;
	loadingMore: boolean;
	onMore: () => void;
	busyId: string | null;
	error: string | null;
	onPreview: (id: string) => void;
	onAdd: (id: string) => void;
}

export function CommunityBody({ page, query, onQuery, loadingMore, onMore, busyId, error, onPreview, onAdd }: CommunityBodyProps) {
	const searching = query.trim() !== "";
	return (
		<div className="space-y-6">
			<Stage
				title="Community tracks"
				action={
					<LinkButton href="/tracks" size="lg" variant="glass">
						Back to your tracks
					</LinkButton>
				}
			>
				Planned and shared by other learners. Preview one, then add your own copy.
			</Stage>
			<div className="max-w-xl">
				<Field label="Search by title or description">
					{(p) => <Input {...p} type="search" value={query} maxLength={100} placeholder="For example: statistics" onChange={(e) => onQuery(e.target.value)} />}
				</Field>
			</div>
			{error ? (
				<p role="alert" className="px-1 text-base text-destructive">
					{error}
				</p>
			) : null}
			{page && page.items.length === 0 ? (
				searching ? (
					<EmptyState title="Nothing matches that" action={<Button variant="secondary" onClick={() => onQuery("")}>Clear the search</Button>}>
						No community track has those words in its title or description. Try fewer words.
					</EmptyState>
				) : (
					<CommunityEmpty />
				)
			) : null}
			{page && page.items.length > 0 ? (
				<>
					<p className="px-1 text-base text-muted-foreground" aria-live="polite">
						{searching ? `${plural(page.total, "track")} match` : plural(page.total, "track")}
					</p>
					<CommunityGrid items={page.items} busyId={busyId} onPreview={onPreview} onAdd={onAdd} />
					{page.items.length < page.total ? (
						<div className="flex justify-center">
							<Button variant="secondary" disabled={loadingMore} onClick={onMore}>
								{loadingMore ? "Loading" : "Show more"}
							</Button>
						</div>
					) : null}
				</>
			) : null}
		</div>
	);
}

export function CommunityTracksPage({ onOpen }: { onOpen: (trackId: string) => void }) {
	const [query, setQuery] = useState("");
	const [pages, setPages] = useState(1);
	const [previewId, setPreviewId] = useState<string | null>(null);
	const list = useEndpoint("community", { query: { ...(query.trim() ? { q: query.trim() } : {}), limit: COMMUNITY_PAGE_SIZE * pages } }, { placeholderData: keepPreviousData });
	const adding = useAddAndOpen(onOpen);
	if (list.isPending) return <PageLoading title="Community tracks" label="Loading community tracks" className="space-y-9" />;
	if (list.isError && !list.data) {
		return (
			<EmptyState title="Community tracks did not load" action={<Button onClick={() => void list.refetch()}>Try again</Button>}>
				Check your connection and try once more.
			</EmptyState>
		);
	}
	return (
		<>
			<CommunityBody
				page={list.data}
				query={query}
				onQuery={(q) => {
					setQuery(q);
					setPages(1);
				}}
				loadingMore={list.isFetching}
				onMore={() => setPages((n) => n + 1)}
				busyId={adding.busyId}
				error={adding.error}
				onPreview={setPreviewId}
				onAdd={(id) => void adding.run(id)}
			/>
			{previewId ? <CommunityPreview id={previewId} onClose={() => setPreviewId(null)} onAdded={onOpen} /> : null}
		</>
	);
}
