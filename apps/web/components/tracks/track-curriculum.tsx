"use client";

/**
 * A track's Curriculum: its chapters (units) and their sections, each with Learn and Practice, the
 * done marks, and the next section highlighted. Ticks are the learner's call; nothing ticks itself.
 * CurriculumBody is props in, markup out.
 */
import { useState } from "react";
import { Check, ChevronRight, ExternalLink } from "lucide-react";
import { sectionLabel, type CourseChapterView, type CourseSectionView } from "@renfy/core/course";
import { BudgetNotice, Button, Chip, ProgressBar, Stage } from "@/components/ui";
import { cn } from "@/lib/cn";
import { DIFFICULTY, TakeawayField, practiceKey, sectionTitle, type TrackBodyBase } from "./track-parts";
import { hostOf, isPracticeTrack, minutesText, safeUrl, timeLeft } from "./track-utils";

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
							<li key={s.id} className={cn("px-1 py-1", isNext && "bg-accent")} aria-current={isNext ? "step" : undefined}>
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
											rel="noopener noreferrer"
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

export type CurriculumBodyProps = Omit<TrackBodyBase, "onEdit" | "onDelete" | "takeawayInStage"> & Partial<Pick<TrackBodyBase, "onEdit" | "onDelete" | "takeawayInStage">>;

export function CurriculumBody({ view, busyId, error, notice, takeawayId, onToggle, onStart, onOpen, onPractice, onOpenPractice, onTakeaway, onTakeawayEdit }: CurriculumBodyProps) {
	const practice = isPracticeTrack(view);
	const isBook = view.origin === "book";
	const next = view.next;
	const progress = practice ? `${view.done} of ${view.total} problems solved` : `${view.done} of ${view.total} sections done`;
	const toGo = view.total > 0 && view.done === view.total ? (practice ? "Every problem solved" : "Every section done") : `${timeLeft(view.minutesLeft).replace(/^a/, "A")} of study to go`;
	return (
		<div className="space-y-9">
			<Stage title="Curriculum">
				{progress}. {toGo}.
			</Stage>
			{notice ? <BudgetNotice notice={notice} className="max-w-xl" /> : error ? <p role="alert" className="text-base text-destructive">{error}</p> : null}
			<section aria-label="Units" className="min-w-0">
				<h2 className={sectionTitle}>{isBook ? "Chapters" : "Units"}</h2>
				{view.total === 0 ? <p className="mt-2 text-base text-muted-foreground">This track has nothing in it yet.</p> : null}
				<div className="-mx-2 mt-2 space-y-0.5">
					{view.chapters.map((ch) => (
						<Chapter
							key={ch.chapter}
							chapter={ch}
							open={ch.chapter === next?.chapter || ch.sections.some((x) => x.id === takeawayId)}
							nextId={next?.id ?? null}
							busyId={busyId}
							takeawayId={takeawayId}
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
		</div>
	);
}
