"use client";

/**
 * One track: a stage with the next section and its buttons, the chapters with
 * their rows (each with Learn and Practice), about, materials, and the track's
 * own options. Ticks are the learner's call; nothing ticks itself. Reviews are
 * hidden: no due list, review buttons or counts (ReviewList and SureDialog stay on disk).
 * TrackBody is props in, markup out.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, BookOpen, Check, ChevronRight, Dumbbell, ExternalLink, FileText, GraduationCap, Link as LinkIcon, Play, type LucideIcon } from "lucide-react";
import { endpointKey, useEndpoint, useMutate } from "@renfy/client/react";
import type { BudgetNotice as Notice } from "@renfy/core/budget";
import { TAKEAWAY_MAX, sectionLabel, type CourseChapterView, type CourseSectionView, type CourseView } from "@renfy/core/course";
import { localDay } from "@renfy/core/study";
import { PageTitle } from "@/components/shell/top-bar";
import { BudgetNotice, Button, Chip, Dialog, EmptyState, Input, LinkButton, PageLoading, ProgressBar, Stage, TrackCover } from "@/components/ui";
import { cn } from "@/lib/cn";
import { SharePanel } from "./share-panel";
import { hostOf, isPracticeTrack, messageOf, noticeOf, reviewLine, safeUrl, sectionContext, sectionName, sectionSource, minutesText, timeLeft } from "./track-utils";

const sectionTitle = "font-display text-xl font-medium leading-tight tracking-[-0.015em]";
const DIFFICULTY = { easy: "Easy", medium: "Medium", hard: "Hard" } as const;

const KIND_LABEL: Record<string, string> = {
	book: "Book",
	course: "Course",
	video: "Videos",
	article: "Article",
	docs: "Documentation",
	paper: "Paper",
	exercises: "Exercises",
	other: "Material",
};
const KIND_ICON: Record<string, LucideIcon> = { book: BookOpen, course: GraduationCap, video: Play, article: FileText, docs: FileText, paper: FileText, exercises: Dumbbell };

/** The ticked circle for one section. */
function DoneBox({ section, busy, onToggle }: { section: CourseSectionView; busy: boolean; onToggle: () => void }) {
	const problem = section.kind === "problem";
	const state = problem ? (section.done ? "solved" : "not solved yet") : section.done ? "done" : "not done yet";
	return (
		<button
			type="button"
			role="checkbox"
			aria-checked={section.done}
			aria-label={`${sectionLabel(section)}: ${state}`}
			disabled={busy}
			onClick={onToggle}
			className="group/tick flex size-10 shrink-0 items-center justify-center rounded-full disabled:opacity-50"
		>
			<span
				className={cn(
					"flex size-[22px] items-center justify-center rounded-full border-2 transition-colors",
					section.done ? "text-primary-foreground" : "border-input bg-card group-hover/tick:border-foreground",
				)}
				style={section.done ? { background: "var(--rf-brand)", borderColor: "var(--rf-brand)" } : undefined}
			>
				{section.done ? <Check className="size-3.5" strokeWidth={3.5} /> : null}
			</span>
		</button>
	);
}

/** The optional one-line takeaway, asked for where a section was finished. */
export function TakeawayField({ initial, busy, onSave, onCancel }: { initial: string; busy: boolean; onSave: (text: string) => void; onCancel: () => void }) {
	const [text, setText] = useState(initial);
	const changed = text.trim() !== initial.trim();
	return (
		<form
			className="space-y-2 py-2"
			onSubmit={(e) => {
				e.preventDefault();
				if (changed && !busy) onSave(text.trim());
			}}
		>
			<label htmlFor="takeaway" className="block text-base">
				<span className="font-medium">Your takeaway (optional).</span> <span className="text-muted-foreground">One line you want to remember.</span>
			</label>
			<div className="flex flex-wrap items-center gap-2">
				<Input id="takeaway" autoFocus value={text} maxLength={TAKEAWAY_MAX} onChange={(e) => setText(e.target.value)} className="min-w-40 flex-1" />
				<Button type="submit" size="md" disabled={busy || !changed}>
					{busy ? "Saving" : "Save"}
				</Button>
				<Button type="button" size="md" variant="ghost" disabled={busy} onClick={onCancel}>
					{initial ? "Cancel" : "Skip"}
				</Button>
			</div>
		</form>
	);
}

/** Finished sections that are due for a review, most overdue first. Not shown while reviews are hidden. */
export function ReviewList({ sections, today, busyId, onReview }: { sections: readonly CourseSectionView[]; today: string; busyId: string | null; onReview: (s: CourseSectionView) => void }) {
	return (
		<ul className="divide-y divide-border overflow-hidden rounded-[14px] border border-border bg-card">
			{sections.map((s, i) => (
				<li key={s.id} className="flex items-center gap-3 py-2 pl-4 pr-2">
					<span className="min-w-0 flex-1">
						<span className="flex items-center gap-2">
							<span className="line-clamp-2 text-base font-medium leading-snug">Review {sectionLabel(s)}</span>
							{i === 0 ? (
								<Chip tone="now" className="shrink-0 px-2 py-0 text-[11.5px]">
									Now
								</Chip>
							) : (
								<Chip tone="brand" className="shrink-0 px-2 py-0 text-[11.5px]">
									Due
								</Chip>
							)}
						</span>
						<span className="mt-0.5 block text-sm text-muted-foreground" suppressHydrationWarning>
							{reviewLine(s, today)}
						</span>
					</span>
					<Button size="sm" variant="secondary" disabled={busyId === s.id} onClick={() => onReview(s)}>
						{busyId === s.id ? "Starting" : "Start review"}
					</Button>
				</li>
			))}
		</ul>
	);
}

function MaterialsPanel({ view }: { view: CourseView }) {
	return (
		<section aria-label="Materials">
			<h2 className={sectionTitle}>Materials</h2>
			<p className="mt-1 text-base text-muted-foreground">What this track draws on. Lessons point you to these.</p>
			<ul className="-mx-2 mt-2 space-y-0.5">
				{view.materials.map((m) => {
					const Icon = KIND_ICON[m.kind] ?? LinkIcon;
					const href = safeUrl(m.url);
					const inner = (
						<>
							<span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-secondary text-muted-foreground">
								<Icon className="size-4" aria-hidden="true" />
							</span>
							<span className="min-w-0 flex-1">
								<span className="block text-base font-medium">{m.title}</span>
								<span className="block text-sm text-muted-foreground">{[KIND_LABEL[m.kind] ?? "Material", m.author, m.free ? "free" : "may cost money"].filter(Boolean).join(", ")}</span>
								{m.why ? <span className="mt-0.5 block text-sm text-muted-foreground">{m.why}</span> : null}
							</span>
							{href ? <ExternalLink className="mt-1.5 size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" /> : null}
						</>
					);
					return (
						<li key={m.id}>
							{href ? (
								<a href={href} target="_blank" rel="noreferrer noopener" className="flex items-start gap-3 rounded-2xl px-2 py-2 transition-colors hover:bg-accent">
									{inner}
								</a>
							) : (
								<div className="flex items-start gap-3 px-2 py-2">{inner}</div>
							)}
						</li>
					);
				})}
			</ul>
		</section>
	);
}

export type TrackEdit = { title?: string; archived?: boolean };

/** The busy key while a practice session on a section starts, apart from its lesson. */
const practiceKey = (s: Pick<CourseSectionView, "id">): string => `practice:${s.id}`;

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

interface ChapterProps {
	chapter: CourseChapterView;
	open: boolean;
	nextId: string | null;
	busyId: string | null;
	takeawayId: string | null;
	onToggle: (s: CourseSectionView) => void;
	onStart: (s: CourseSectionView) => void;
	onOpen: (s: CourseSectionView) => void;
	onPractice: (s: CourseSectionView) => void;
	onOpenPractice: (s: CourseSectionView) => void;
	onTakeaway: (s: CourseSectionView, text: string) => void;
	onTakeawayEdit: (s: CourseSectionView | null) => void;
}

/** One unit: a header that opens and closes it, and its sections in one card. */
function Chapter({ chapter: ch, open: initiallyOpen, nextId, busyId, takeawayId, onToggle, onStart, onOpen, onPractice, onOpenPractice, onTakeaway, onTakeawayEdit }: ChapterProps) {
	const [open, setOpen] = useState(initiallyOpen);
	const [seen, setSeen] = useState(initiallyOpen);
	// A unit the learner moves into (the next section changes unit) opens by itself.
	if (initiallyOpen !== seen) {
		setSeen(initiallyOpen);
		if (initiallyOpen) setOpen(true);
	}
	const numbered = ch.chapter !== 0;
	const listId = `chapter-${ch.chapter}`;
	return (
		<div>
			<button
				type="button"
				aria-expanded={open}
				aria-controls={listId}
				onClick={() => setOpen((o) => !o)}
				className="flex min-h-12 w-full items-center gap-3 rounded-[10px] px-2 py-2 text-left transition-colors hover:bg-accent"
			>
				<span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-secondary font-mono text-xs tabular-nums">{numbered ? ch.chapter : "-"}</span>
				<span className="font-display min-w-0 flex-1 text-lg font-medium leading-tight tracking-[-0.015em]">{ch.title}</span>
				<span className="hidden w-24 shrink-0 sm:block">
					<ProgressBar value={ch.total === 0 ? 0 : (ch.done / ch.total) * 100} label={`${ch.title}: ${ch.done} of ${ch.total}`} />
				</span>
				<span className="shrink-0 text-right font-mono text-xs tabular-nums text-muted-foreground">
					{ch.done} of {ch.total}
				</span>
				<ChevronRight className={cn("size-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-90")} aria-hidden="true" />
			</button>
			{open ? (
				<ul id={listId} className="mb-3 mt-1.5 divide-y divide-border overflow-hidden rounded-[14px] border border-border bg-card">
					{ch.sections.map((s) => {
						const isNext = s.id === nextId;
						const problem = s.kind === "problem";
						const busy = busyId === s.id;
						const practising = busyId === practiceKey(s);
						const name = sectionLabel(s);
						const href = safeUrl(s.url);
						const host = href ? hostOf(href) : "";
						return (
							<li key={s.id} className={cn("px-1 py-1", isNext && "bg-accent")}>
								<div className="flex flex-wrap items-center gap-1 sm:flex-nowrap">
									<DoneBox section={s} busy={busy} onToggle={() => onToggle(s)} />
									<span className="min-w-0 flex-1 py-1">
										<span className={cn("block text-base leading-snug", s.done ? "text-muted-foreground" : isNext ? "font-semibold" : "font-medium")}>
											{numbered ? <span className="mr-2 font-mono text-xs font-normal tabular-nums text-muted-foreground">{s.id}</span> : null}
											{s.isIntro ? "Introduction" : s.title}
										</span>
										<span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
											<span className="font-mono text-xs tabular-nums">{minutesText(s.minutes)}</span>
											{problem && s.difficulty ? <Chip className="px-2 py-0">{DIFFICULTY[s.difficulty]}</Chip> : null}
										</span>
									</span>
									{/* Two separate ways in. Learn carries on the latest lesson on this section (s.sessions holds lessons only) or starts one; Practice carries on the latest practice session (s.practiceSessions holds workouts only) or starts one. On a phone they sit on their own line under the title. */}
									<span className="flex shrink-0 items-center justify-end gap-0.5 max-sm:order-last max-sm:w-full max-sm:justify-start max-sm:pb-1 max-sm:pl-9">
										{s.sessions.length > 0 ? (
											<Button variant={isNext ? "secondary" : "ghost"} size="sm" aria-label={`${problem ? "Continue" : "Continue learning"} ${name}`} onClick={() => onOpen(s)}>
												{problem ? "Continue" : "Continue learning"}
											</Button>
										) : (
											<Button variant={isNext ? "secondary" : "ghost"} size="sm" aria-label={`${problem ? "Solve" : "Learn"} ${name}`} disabled={busy} onClick={() => onStart(s)}>
												{busy ? "Starting" : problem ? "Solve" : "Learn"}
											</Button>
										)}
										{problem ? null : s.practiceSessions.length > 0 ? (
											<Button variant="ghost" size="sm" aria-label={`Continue practice ${name}`} onClick={() => onOpenPractice(s)}>
												Continue practice
											</Button>
										) : (
											<Button variant="ghost" size="sm" aria-label={`Practice ${name}`} disabled={practising} onClick={() => onPractice(s)}>
												{practising ? "Starting" : "Practice"}
											</Button>
										)}
									</span>
									{href ? (
										<a
											href={href}
											target="_blank"
											rel="noreferrer noopener"
											aria-label={problem ? `Open problem: ${s.title}${host ? ` on ${host}` : ""}` : `${sectionLabel(s)}: open the material${host ? ` on ${host}` : ""}`}
											className="flex size-10 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
										>
											<ExternalLink className="size-4" aria-hidden="true" />
										</a>
									) : null}
								</div>
								{takeawayId === s.id ? (
									<div className="pb-1 pl-11 pr-2">
										<TakeawayField key={s.id} initial={s.takeaway ?? ""} busy={busy} onSave={(text) => onTakeaway(s, text)} onCancel={() => onTakeawayEdit(null)} />
									</div>
								) : s.takeaway ? (
									<p className="flex items-baseline gap-3 pb-1.5 pl-11 pr-2.5 text-sm text-muted-foreground">
										<span className="min-w-0 flex-1 italic">{`"${s.takeaway}"`}</span>
										<button
											type="button"
											aria-label={`Edit the takeaway for ${sectionLabel(s)}`}
											className="min-h-10 shrink-0 rounded px-2 text-sm font-medium text-primary underline-offset-2 hover:underline"
											onClick={() => onTakeawayEdit(s)}
										>
											Edit
										</button>
									</p>
								) : null}
							</li>
						);
					})}
				</ul>
			) : null}
		</div>
	);
}

export interface TrackBodyProps {
	view: CourseView;
	today: string;
	busyId: string | null;
	error: string | null;
	notice: Notice | null;
	takeawayId: string | null;
	/** True when the section was finished from the stage: the field opens there. */
	takeawayInStage: boolean;
	onToggle: (s: CourseSectionView, from?: "stage") => void;
	onStart: (s: CourseSectionView) => void;
	onOpen: (s: CourseSectionView) => void;
	/** Start a practice session on a section. */
	onPractice: (s: CourseSectionView) => void;
	/** Open the latest practice session on a section. */
	onOpenPractice: (s: CourseSectionView) => void;
	onEdit: (change: TrackEdit) => void;
	onDelete: () => void;
	onTakeaway: (s: CourseSectionView, text: string) => void;
	onTakeawayEdit: (s: CourseSectionView | null) => void;
	/** Sharing with the community, under the track's own options. */
	share?: React.ReactNode;
}

export function TrackBody({ view, busyId, error, notice, takeawayId, takeawayInStage, onToggle, onStart, onOpen, onPractice, onOpenPractice, onEdit, onDelete, onTakeaway, onTakeawayEdit, share }: TrackBodyProps) {
	if (!view.available) {
		return (
			<EmptyState title="This track's contents are not available" action={<LinkButton href="/tracks">Back to tracks</LinkButton>}>
				{view.error ?? "Try again in a little while."}
			</EmptyState>
		);
	}
	const practice = isPracticeTrack(view);
	const isBook = view.origin === "book";
	const next = view.next;
	const nextIsProblem = next?.kind === "problem";
	const progressLine = practice ? `${view.done} of ${view.total} problems solved` : `${view.done} of ${view.total} sections done`;
	const toGo = view.total > 0 && view.done === view.total ? (practice ? "Every problem solved" : "Every section done") : `${timeLeft(view.minutesLeft).replace(/^a/, "A")} of study to go`;
	const nextHeading = practice ? "Next problem" : "Next in your track";
	const asked = takeawayInStage && takeawayId ? view.chapters.flatMap((c) => c.sections).find((s) => s.id === takeawayId) ?? null : null;
	const rowTakeawayId = asked ? null : takeawayId;
	const about = view.summary ?? "";
	const hasAside = about !== "" || view.materials.length > 0;
	const nextHref = safeUrl(next?.url);
	return (
		<div className="space-y-9">
			<Stage title={view.title}>
				{progressLine}. {toGo}.
			</Stage>

			<section aria-label="Where you are" className="grid gap-6 sm:grid-cols-[288px_minmax(0,1fr)] sm:items-start">
				<div className="h-[150px] overflow-hidden rounded-[14px] border border-border sm:h-[200px]" aria-hidden="true">
					<TrackCover id={view.id} variant="shelf" />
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
							<p className="text-base font-medium text-muted-foreground">{nextHeading}</p>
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
										<ArrowRight />
									</Button>
								) : (
									<Button size="xl" disabled={busyId === next.id} onClick={() => onStart(next)}>
										{busyId === next.id ? "Starting" : nextIsProblem ? "Solve with the tutor" : "Start lesson"}
										{busyId === next.id ? null : <ArrowRight />}
									</Button>
								)}
								{next.sessions.length > 0 ? (
									<Button size="xl" variant="ghost" disabled={busyId === next.id} onClick={() => onStart(next)}>
										{nextIsProblem ? "Start a new session" : "Start a new lesson"}
									</Button>
								) : null}
								{nextIsProblem && nextHref ? (
									<a href={nextHref} target="_blank" rel="noreferrer noopener" className="inline-flex h-12 items-center gap-2 rounded-2xl px-4 text-lg font-medium hover:bg-accent">
										Open problem
										<ExternalLink className="size-3.5" aria-hidden="true" />
									</a>
								) : null}
								<Button size="xl" variant="ghost" disabled={busyId === next.id} onClick={() => onToggle(next, "stage")}>
									{nextIsProblem ? "Mark as solved" : "Mark as done"}
								</Button>
							</div>
						</>
					) : view.total === 0 ? (
						<h2 className="text-2xl leading-tight">This track has nothing in it yet.</h2>
					) : (
						<h2 className="text-2xl leading-tight">{practice ? "You have solved every problem." : "You have finished the track."}</h2>
					)}
					{notice ? <BudgetNotice notice={notice} className="mt-4 max-w-xl" /> : error ? <p role="alert" className="mt-4 text-base text-destructive">{error}</p> : null}
				</div>
			</section>

			<div className="grid gap-x-10 gap-y-9 xl:grid-cols-[minmax(0,1fr)_22rem] xl:grid-rows-[auto_1fr]">
				{hasAside ? (
					<div className="space-y-9 xl:col-start-2 xl:row-start-1">
						{about ? (
							<section aria-label="About this track">
								<h2 className={sectionTitle}>About this track</h2>
								<p className="mt-1.5 text-base leading-relaxed text-muted-foreground">{about}</p>
							</section>
						) : null}
						{view.materials.length > 0 ? <MaterialsPanel view={view} /> : null}
					</div>
				) : null}

				<section aria-label="Units" className="min-w-0 xl:col-start-1 xl:row-span-2 xl:row-start-1">
					<h2 className={sectionTitle}>{practice ? "Units" : isBook ? "Chapters" : "Units"}</h2>
					<div className="-mx-2 mt-2 space-y-0.5">
						{view.chapters.map((ch) => (
							<Chapter
								key={ch.chapter}
								chapter={ch}
								open={ch.chapter === next?.chapter || ch.sections.some((x) => x.id === rowTakeawayId)}
								nextId={next?.id ?? null}
								busyId={busyId}
								takeawayId={rowTakeawayId}
								onToggle={onToggle}
								onStart={onStart}
								onOpen={onOpen}
								onPractice={onPractice}
								onOpenPractice={onOpenPractice}
								onTakeaway={onTakeaway}
								onTakeawayEdit={onTakeawayEdit}
							/>
						))}
					</div>
				</section>

				<div className={cn("min-w-0 xl:col-start-2", hasAside ? "xl:row-start-2" : "xl:row-start-1")}>
					<TrackOptions view={view} busy={busyId === "track"} onEdit={onEdit} onDelete={onDelete} />
					{share ? <div className="mt-9">{share}</div> : null}
				</div>
			</div>
		</div>
	);
}

const SURE = [
	{ sure: 1, label: "Not sure" },
	{ sure: 2, label: "Fairly sure" },
	{ sure: 3, label: "Very sure" },
] as const;

/** Asked before a review starts, so the result can be judged against what the learner believed. Not shown while reviews are hidden. */
export function SureDialog({ open, title, onPick, onCancel }: { open: boolean; title: string; onPick: (sure: 1 | 2 | 3 | undefined) => void; onCancel: () => void }) {
	return (
		<Dialog open={open} onClose={onCancel} title="How sure are you that you still have this?" description={title}>
			<div className="flex flex-wrap gap-2">
				{SURE.map(({ sure, label }) => (
					<Button key={sure} variant="secondary" onClick={() => onPick(sure)}>
						{label}
					</Button>
				))}
			</div>
			<div className="mt-4 flex items-center justify-between">
				<Button variant="link" onClick={() => onPick(undefined)}>
					Skip
				</Button>
				<Button variant="ghost" onClick={onCancel}>
					Cancel
				</Button>
			</div>
		</Dialog>
	);
}

export function DeleteDialog({ open, title, busy, onConfirm, onCancel }: { open: boolean; title: string; busy: boolean; onConfirm: () => void; onCancel: () => void }) {
	return (
		<Dialog open={open} onClose={onCancel} title="Delete this track" description={`"${title}" and its ticks and takeaways will be removed. This cannot be undone.`}>
			<div className="flex flex-wrap justify-end gap-2">
				<Button variant="ghost" onClick={onCancel}>
					Keep it
				</Button>
				<Button variant="destructive" disabled={busy} onClick={onConfirm}>
					{busy ? "Deleting" : "Delete track"}
				</Button>
			</div>
		</Dialog>
	);
}

export function TrackPage({ id }: { id: string }) {
	const router = useRouter();
	const qc = useQueryClient();
	const track = useEndpoint("track", { params: { id } });
	const invalidates = ["today", "tracks", "progress", "notebook", "recall"] as const;
	const update = useMutation(useMutate("updateSection", { invalidates: [...invalidates] }));
	const patch = useMutation(useMutate("patchTrack", { invalidates: [...invalidates] }));
	const remove = useMutation(useMutate("deleteTrack", { invalidates: [...invalidates] }));
	const startChat = useMutation(useMutate("startChat", {}));
	const [busyId, setBusyId] = useState<string | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [notice, setNotice] = useState<Notice | null>(null);
	const [takeawayId, setTakeawayId] = useState<string | null>(null);
	const [takeawayInStage, setTakeawayInStage] = useState(false);
	const [confirmDelete, setConfirmDelete] = useState(false);

	const view = track.data;
	const clear = () => {
		setError(null);
		setNotice(null);
	};
	const put = (v: CourseView) => qc.setQueryData(endpointKey("track", { id }), v);

	if (track.isPending) {
		return (
			<PageLoading label="Loading the track" className="space-y-9" />
		);
	}
	if (track.isError || !view) {
		const gone = (track.error as { status?: number } | null)?.status === 404;
		return (
			<EmptyState
				title={gone ? "That track was not found" : "The track did not load"}
				action={gone ? <LinkButton href="/tracks">Back to tracks</LinkButton> : <Button onClick={() => void track.refetch()}>Try again</Button>}
			>
				{gone ? "It may have been deleted." : "Check your connection and try once more."}
			</EmptyState>
		);
	}

	const today = localDay(new Date());

	const toggle = async (s: CourseSectionView, from?: "stage") => {
		setBusyId(s.id);
		clear();
		try {
			put(await update.mutateAsync({ params: { id, key: s.id }, body: { done: !s.done } }));
			// Ticking something done is the moment to ask for a takeaway; unticking closes it.
			setTakeawayId(s.done ? null : s.id);
			setTakeawayInStage(from === "stage" && !s.done);
		} catch (err) {
			setError(messageOf(err, "That tick was not saved. Try again."));
		} finally {
			setBusyId(null);
		}
	};

	const saveTakeaway = async (s: CourseSectionView, takeaway: string) => {
		setBusyId(s.id);
		clear();
		try {
			put(await update.mutateAsync({ params: { id, key: s.id }, body: { takeaway } }));
			setTakeawayId(null);
		} catch (err) {
			setError(messageOf(err, "That takeaway was not saved. Try again."));
		} finally {
			setBusyId(null);
		}
	};

	/** A lesson teaches the section; a workout is a practice session on it. */
	const launch = async (s: CourseSectionView, purpose: "lesson" | "workout") => {
		setBusyId(purpose === "workout" ? practiceKey(s) : s.id);
		clear();
		try {
			const { chatId } = await startChat.mutateAsync({ body: { purpose, trackId: id, sectionKey: s.id } });
			router.push(`/chat/${encodeURIComponent(chatId)}`);
		} catch (err) {
			const n = noticeOf(err);
			if (n) setNotice(n);
			else setError(messageOf(err, "Renfy could not start that. Try again."));
			setBusyId(null);
		}
	};

	const edit = async (change: TrackEdit) => {
		setBusyId("track");
		clear();
		try {
			const next = await patch.mutateAsync({ params: { id }, body: change });
			put(next);
			if (change.archived === true) router.push("/tracks");
		} catch (err) {
			setError(messageOf(err, "That change was not saved. Try again."));
		} finally {
			setBusyId(null);
		}
	};

	const doDelete = async () => {
		setBusyId("track");
		try {
			await remove.mutateAsync({ params: { id } });
			qc.removeQueries({ queryKey: endpointKey("track", { id }) });
			router.push("/tracks");
		} catch (err) {
			setConfirmDelete(false);
			setError(messageOf(err, "The track was not deleted. Try again."));
			setBusyId(null);
		}
	};

	return (
		<>
			<PageTitle title={view.title} />
			<TrackBody
				view={view}
				today={today}
				busyId={busyId}
				error={error}
				notice={notice}
				takeawayId={takeawayId}
				takeawayInStage={takeawayInStage}
				onToggle={(s, from) => void toggle(s, from)}
				onStart={(s) => void launch(s, "lesson")}
				onOpen={(s) => {
					const latest = s.sessions[0];
					if (latest) router.push(`/chat/${encodeURIComponent(latest.id)}`);
				}}
				onPractice={(s) => void launch(s, "workout")}
				onOpenPractice={(s) => {
					const latest = s.practiceSessions[0];
					if (latest) router.push(`/chat/${encodeURIComponent(latest.id)}`);
				}}
				onEdit={(c) => void edit(c)}
				onDelete={() => setConfirmDelete(true)}
				onTakeaway={(s, text) => void saveTakeaway(s, text)}
				onTakeawayEdit={(s) => {
					setTakeawayId(s?.id ?? null);
					setTakeawayInStage(false);
				}}
				share={<SharePanel trackId={id} explain={view.origin === "designed" || view.origin === "imported"} />}
			/>
			<DeleteDialog open={confirmDelete} title={view.title} busy={busyId === "track"} onConfirm={() => void doDelete()} onCancel={() => setConfirmDelete(false)} />
		</>
	);
}
