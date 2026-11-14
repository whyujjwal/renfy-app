"use client";

/**
 * A track's Overview: the cover and title, progress, the one next step (continue where you are, or
 * start the first section), what the track is for and what to know first, recent sessions in it,
 * and the track's own options and sharing. OverviewBody is props in, markup out.
 */
import Link from "next/link";
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Check, ExternalLink, MoreHorizontal } from "lucide-react";
import type { CourseChatRef, CourseView } from "@renfy/core/course";
import { agoLabel } from "@renfy/core/sessions";
import { BudgetNotice, Button, Chip, Input, LinkButton, ProgressBar, Stage, TrackCover } from "@/components/ui";
import { DIFFICULTY, TakeawayField, practiceKey, sectionTitle, type TrackBodyBase, type TrackEdit } from "./track-parts";
import { isPracticeTrack, safeUrl, sectionContext, sectionName, sectionSource, timeLeft } from "./track-utils";

interface MoreItem {
	label: string;
	disabled?: boolean;
	onSelect: () => void;
}

/** A small "More" button that opens a menu of secondary actions. Escape or a click outside closes it and focus goes back to the button. */
function MoreMenu({ label, items }: { label: string; items: MoreItem[] }) {
	const [open, setOpen] = useState(false);
	const id = useId();
	const root = useRef<HTMLDivElement>(null);
	const button = useRef<HTMLButtonElement>(null);
	const first = useRef<HTMLButtonElement>(null);

	useEffect(() => {
		if (!open) return;
		first.current?.focus();
		const onDown = (e: MouseEvent) => {
			if (root.current && !root.current.contains(e.target as Node)) setOpen(false);
		};
		document.addEventListener("pointerdown", onDown);
		return () => document.removeEventListener("pointerdown", onDown);
	}, [open]);

	function close() {
		setOpen(false);
		button.current?.focus();
	}

	function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
		if (e.key === "Escape") {
			e.stopPropagation();
			close();
			return;
		}
		if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
		const els = [...(root.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)') ?? [])];
		if (els.length === 0) return;
		e.preventDefault();
		const at = els.indexOf(document.activeElement as HTMLButtonElement);
		const to = e.key === "ArrowDown" ? (at + 1) % els.length : (at - 1 + els.length) % els.length;
		els[to]?.focus();
	}

	return (
		<div
			ref={root}
			className="relative"
			onKeyDown={onKeyDown}
			// Tabbing out of the menu closes it, as a click outside does.
			onBlur={(e) => {
				if (open && !root.current?.contains(e.relatedTarget as Node | null)) setOpen(false);
			}}
		>
			<Button ref={button} size="xl" variant="ghost" className="px-3" aria-label={label} title={label} aria-haspopup="menu" aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen((o) => !o)}>
				<MoreHorizontal className="!size-5" aria-hidden="true" />
			</Button>
			{open ? (
				<div id={id} role="menu" aria-label={label} className="absolute right-0 top-full z-20 mt-1 min-w-48 rounded-xl border border-border bg-card p-1">
					{items.map((item, i) => (
						<button
							key={item.label}
							ref={i === 0 ? first : undefined}
							type="button"
							role="menuitem"
							disabled={item.disabled}
							className="flex min-h-10 w-full items-center rounded-lg px-3 text-left text-base hover:bg-accent focus-visible:bg-accent disabled:pointer-events-none disabled:opacity-50"
							onClick={() => {
								close();
								item.onSelect();
							}}
						>
							{item.label}
						</button>
					))}
				</div>
			) : null}
		</div>
	);
}

function TrackOptions({ view, busy, onEdit, onDelete }: { view: CourseView; busy: boolean; onEdit: (change: TrackEdit) => void; onDelete: () => void }) {
	const [renaming, setRenaming] = useState(false);
	const [title, setTitle] = useState(view.title);
	return (
		<section aria-label="Track options">
			<h2 className={sectionTitle}>This track</h2>
			{renaming ? (
				<form
					className="mt-3 flex flex-wrap items-center gap-2"
					onSubmit={(e) => {
						e.preventDefault();
						if (title.trim()) onEdit({ title: title.trim() });
						setRenaming(false);
					}}
				>
					<label className="sr-only" htmlFor="track-title">
						Track name
					</label>
					<Input id="track-title" value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} className="min-w-40 flex-1" />
					<Button type="submit" disabled={busy || !title.trim()}>
						Save name
					</Button>
					<Button type="button" variant="ghost" onClick={() => setRenaming(false)}>
						Cancel
					</Button>
				</form>
			) : (
				<div className="mt-3 flex flex-wrap items-center gap-2">
					{view.origin === "designed" ? (
						<LinkButton href={`/tracks/new?revise=${encodeURIComponent(view.id)}`} variant="secondary">
							Change the plan
						</LinkButton>
					) : null}
					<Button variant="secondary" disabled={busy} onClick={() => setRenaming(true)}>
						Rename
					</Button>
					<Button variant="secondary" disabled={busy} onClick={() => onEdit({ archived: !view.archived })}>
						{view.archived ? "Bring back" : "Archive"}
					</Button>
					<Button variant="ghost" className="text-destructive" disabled={busy} onClick={onDelete}>
						Delete track
					</Button>
				</div>
			)}
			<p className="mt-3 text-sm text-muted-foreground">Archiving moves the track under Archived on Tracks. Deleting removes its plan, ticks and takeaways.</p>
		</section>
	);
}

/** The latest sessions in the track, lessons and practice together, newest first. */
export function recentSessions(view: Pick<CourseView, "chapters">, limit = 3): Array<CourseChatRef & { practice: boolean }> {
	const seen = new Map<string, CourseChatRef & { practice: boolean }>();
	for (const s of view.chapters.flatMap((c) => c.sections)) {
		for (const c of s.sessions) seen.set(c.id, { ...c, practice: false });
		for (const c of s.practiceSessions) seen.set(c.id, { ...c, practice: true });
	}
	return [...seen.values()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, limit);
}

export interface OverviewBodyProps extends TrackBodyBase {
	/** Sharing with the community, under the track's own options. */
	share?: ReactNode;
}

export function OverviewBody({ view, busyId, error, notice, takeawayId, takeawayInStage, onToggle, onStart, onOpen, onPractice, onOpenPractice, onEdit, onDelete, onTakeaway, onTakeawayEdit, share }: OverviewBodyProps) {
	const practice = isPracticeTrack(view);
	const isBook = view.origin === "book";
	const next = view.next;
	const nextIsProblem = next?.kind === "problem";
	const unit = practice ? "problems" : "sections";
	const progressLine = practice ? `${view.done} of ${view.total} problems solved` : `${view.done} of ${view.total} sections done`;
	const toGo = view.total > 0 && view.done === view.total ? (practice ? "Every problem solved" : "Every section done") : `${timeLeft(view.minutesLeft).replace(/^a/, "A")} of study to go`;
	const asked = takeawayInStage && takeawayId ? (view.chapters.flatMap((c) => c.sections).find((s) => s.id === takeawayId) ?? null) : null;
	// Nothing studied yet: the one action is to start at the beginning.
	const fresh = view.done === 0 && view.chapters.every((c) => c.sections.every((s) => !s.worked));
	const nextHref = safeUrl(next?.url);
	const outcome = view.goal ?? view.summary ?? "";
	const about = view.goal && view.summary ? view.summary : "";
	const recent = recentSessions(view);
	const now = new Date();
	const curriculum = `/tracks/${encodeURIComponent(view.id)}/curriculum`;
	return (
		<div className="space-y-9">
			<Stage title={view.title}>
				{progressLine}. {toGo}.
			</Stage>

			<section aria-label="Where you are" className="grid gap-6 sm:grid-cols-[288px_minmax(0,1fr)] sm:items-start">
				<div className="space-y-3">
					<div className="h-[150px] overflow-hidden rounded-[14px] border border-border sm:h-[200px]" aria-hidden="true">
						<TrackCover id={view.id} variant="shelf" />
					</div>
					<div className="flex items-center gap-3">
						<ProgressBar value={view.total === 0 ? 0 : (view.done / view.total) * 100} label={`${view.done} of ${view.total} ${unit}`} className="h-1 flex-1" />
						<span className="shrink-0 font-mono text-xs tabular-nums text-muted-foreground">
							{view.done} of {view.total} {unit}
						</span>
					</div>
				</div>
				<div className="min-w-0 max-w-2xl">
					{view.archived ? (
						<p className="mb-2">
							<Chip>Archived</Chip>
						</p>
					) : null}
					{asked ? (
						<>
							<p className="flex items-center gap-1.5 text-base font-medium text-success">
								<Check className="size-4" strokeWidth={3} aria-hidden="true" />
								{asked.kind === "problem" ? "Marked as solved" : "Marked as done"}
							</p>
							<h2 className="mt-1 text-2xl font-medium leading-tight">{sectionName(asked)}</h2>
							<div className="mt-2 max-w-xl">
								<TakeawayField key={asked.id} initial={asked.takeaway ?? ""} busy={busyId === asked.id} onSave={(text) => onTakeaway(asked, text)} onCancel={() => onTakeawayEdit(null)} />
							</div>
						</>
					) : next ? (
						<>
							<p className="text-base font-medium text-muted-foreground">{fresh ? "Where to begin" : practice ? "Next problem" : "Next in your track"}</p>
							<h2 className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-2xl font-medium leading-tight">
								{sectionName(next)}
								{nextIsProblem && next.difficulty ? <Chip>{DIFFICULTY[next.difficulty]}</Chip> : null}
							</h2>
							<p className="mt-2 max-w-xl text-base text-muted-foreground">
								{sectionContext(next, isBook)}
								{next.sessions.length > 0 ? (nextIsProblem ? " You have a session open on it." : " You have a lesson open on it.") : ""}
							</p>
							{!isBook && sectionSource(view, next) ? <p className="mt-1 max-w-xl text-base text-muted-foreground">From {sectionSource(view, next)}.</p> : null}
							{next.objectives && next.objectives.length > 0 ? (
								<ul className="mt-3 max-w-xl list-disc space-y-1 pl-5 text-base">
									{next.objectives.map((o) => (
										<li key={o}>{o}</li>
									))}
								</ul>
							) : null}
							<div className="mt-5 flex flex-wrap items-center gap-x-2 gap-y-2">
								{next.sessions.length > 0 ? (
									<Button size="xl" onClick={() => onOpen(next)}>
										{nextIsProblem ? "Continue" : "Continue lesson"}
									</Button>
								) : (
									<Button size="xl" disabled={busyId === next.id} onClick={() => onStart(next)}>
										{busyId === next.id ? "Starting" : fresh ? (practice ? "Start the first problem" : "Start the first section") : nextIsProblem ? "Solve with the tutor" : "Start lesson"}
									</Button>
								)}
								{nextIsProblem ? null : next.practiceSessions.length > 0 ? (
									<Button size="xl" variant="ghost" onClick={() => onOpenPractice(next)}>
										Continue practice
									</Button>
								) : (
									<Button size="xl" variant="ghost" disabled={busyId === practiceKey(next)} onClick={() => onPractice(next)}>
										{busyId === practiceKey(next) ? "Starting" : "Practice"}
									</Button>
								)}
								{nextIsProblem && nextHref ? (
									<a href={nextHref} target="_blank" rel="noopener noreferrer" className="inline-flex h-12 items-center gap-2 rounded-2xl px-4 text-lg font-medium hover:bg-accent">
										Open problem
										<ExternalLink className="size-3.5" aria-hidden="true" />
									</a>
								) : null}
								<MoreMenu
									label="More for this section"
									items={[
										...(next.sessions.length > 0 ? [{ label: nextIsProblem ? "Start a new session" : "Start a new lesson", disabled: busyId === next.id, onSelect: () => onStart(next) }] : []),
										{ label: nextIsProblem ? "Mark as solved" : "Mark as done", disabled: busyId === next.id, onSelect: () => onToggle(next, "stage") },
									]}
								/>
							</div>
						</>
					) : view.total === 0 ? (
						<h2 className="text-2xl leading-tight">This track has nothing in it yet.</h2>
					) : (
						<h2 className="text-2xl leading-tight">{practice ? "You have solved every problem." : "You have finished the track."}</h2>
					)}
					{notice ? <BudgetNotice notice={notice} className="mt-4 max-w-xl" /> : error ? <p role="alert" className="mt-4 text-base text-destructive">{error}</p> : null}
					{view.total > 0 ? (
						<p className="mt-5">
							<Link href={curriculum} className="text-base font-medium text-primary underline-offset-2 hover:underline">
								See every {practice ? "problem" : "section"} in the curriculum
							</Link>
						</p>
					) : null}
				</div>
			</section>

			<div className="grid gap-x-10 gap-y-9 lg:grid-cols-2">
				{outcome ? (
					<section aria-label="What you'll be able to do">
						<h2 className={sectionTitle}>What you&rsquo;ll be able to do</h2>
						<p className="mt-1.5 text-base leading-relaxed text-muted-foreground">{outcome}</p>
						{about ? <p className="mt-2 text-base leading-relaxed text-muted-foreground">{about}</p> : null}
					</section>
				) : null}
				{view.prerequisites ? (
					<section aria-label="Before you start">
						<h2 className={sectionTitle}>Before you start</h2>
						<p className="mt-1.5 text-base leading-relaxed text-muted-foreground">{view.prerequisites}</p>
					</section>
				) : null}
				{recent.length > 0 ? (
					<section aria-label="Recent sessions">
						<h2 className={sectionTitle}>Recent sessions</h2>
						<ul className="mt-2 divide-y divide-border overflow-hidden rounded-[14px] border border-border bg-card">
							{recent.map((c) => (
								<li key={c.id}>
									<Link href={`/chat/${encodeURIComponent(c.id)}`} className="flex items-baseline gap-3 px-4 py-2.5 transition-colors hover:bg-accent">
										<span className="min-w-0 flex-1 truncate text-base font-medium">{c.title}</span>
										<span className="shrink-0 text-sm text-muted-foreground" suppressHydrationWarning>
											{c.practice ? "Practice" : "Lesson"}, {agoLabel(c.updatedAt, now)}
										</span>
									</Link>
								</li>
							))}
						</ul>
					</section>
				) : null}
			</div>

			<div className="space-y-9">
				<TrackOptions view={view} busy={busyId === "track"} onEdit={onEdit} onDelete={onDelete} />
				{share}
			</div>
		</div>
	);
}
