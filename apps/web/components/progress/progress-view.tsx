"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useMutation } from "@tanstack/react-query";
import { BookOpen, Check, Dumbbell, Layers, Pencil, Plus, type LucideIcon } from "lucide-react";
import { useEndpoint, useMutate } from "@renfy/client/react";
import type { LogEntry } from "@renfy/core/learning-log";
import { aboutDuration, daySummary, streakSentence, takeawaysOnly, weekSentence, type ProgressDay, type ProgressView, type TimelineItem, type TrackProgress } from "@renfy/core/progress";
import { lastSevenDays } from "@renfy/core/study";
import { Button, Dialog, EmptyState, Equipment, PageLoading, ProgressBar, Stage } from "@/components/ui";
import { LogDialog } from "@/components/log-dialog";
import { TrackGear, quietLink, sectionTitle, trackFill } from "./gear";

/** No study, then four shades of the action blue laid over the empty square. */
const SHADES = [
	"bg-secondary",
	"bg-[color-mix(in_srgb,var(--rf-primary)_30%,var(--rf-secondary))]",
	"bg-[color-mix(in_srgb,var(--rf-primary)_55%,var(--rf-secondary))]",
	"bg-[color-mix(in_srgb,var(--rf-primary)_78%,var(--rf-secondary))]",
	"bg-primary",
] as const;

/** The last seven days: a kettlebell for each day studied, a ghost for the rest. */
function WeekBells({ view }: { view: ProgressView }) {
	const studied = new Set(view.calendar.weeks.flat().filter((d) => d.level > 0).map((d) => d.day));
	return (
		<ol data-testid="progress-week-days" className="flex justify-between gap-1" aria-label="The last seven days">
			{lastSevenDays(studied, view.today).map((d) => (
				<li key={d.day} className="flex min-w-0 flex-col items-center" title={d.studied ? `${d.day}: studied` : d.day}>
					<Equipment kind={d.studied ? "kettlebell-cobalt" : "kettlebell-ghost"} size={44} />
					<span className={`text-sm ${d.isToday ? "font-bold text-foreground" : "text-muted-foreground"}`}>{d.letter}</span>
					<span className="sr-only">{d.studied ? "studied" : "no study"}</span>
				</li>
			))}
		</ol>
	);
}

function Calendar({ view }: { view: ProgressView }) {
	const { weeks, months } = view.calendar;
	// On a narrow screen the grid scrolls: start at this week, not 26 weeks ago.
	const scroller = useRef<HTMLDivElement | null>(null);
	useEffect(() => {
		const el = scroller.current;
		if (!el) return;
		const toEnd = () => {
			el.scrollLeft = el.scrollWidth;
		};
		toEnd();
		const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(toEnd);
		observer?.observe(el);
		if (el.firstElementChild) observer?.observe(el.firstElementChild);
		window.addEventListener("resize", toEnd);
		return () => {
			observer?.disconnect();
			window.removeEventListener("resize", toEnd);
		};
	}, [weeks.length]);
	return (
		<div ref={scroller} className="-m-1.5 overflow-x-auto p-1.5" data-testid="progress-calendar">
			<div className="min-w-[35rem]">
				<div className="grid h-5 gap-x-1 text-sm text-muted-foreground sm:gap-x-[5px]" style={{ gridTemplateColumns: `repeat(${weeks.length}, minmax(0, 1fr))` }}>
					{months.map((m) => (
						<span key={`${m.week}-${m.label}`} style={{ gridColumnStart: m.week + 1 }} className={`whitespace-nowrap ${m.week >= weeks.length - 1 ? "justify-self-end" : ""}`}>
							{m.label}
						</span>
					))}
				</div>
				<div role="group" aria-label="Study in the last 26 weeks" className="grid gap-1 sm:gap-[5px]" style={{ gridTemplateColumns: `repeat(${weeks.length}, minmax(0, 1fr))` }}>
					{weeks.flatMap((week, w) =>
						week.map((d: ProgressDay, i) => {
							const text = daySummary(d);
							return (
								<span
									key={d.day}
									role="img"
									title={text}
									aria-label={text}
									data-level={d.level}
									style={{ gridColumn: w + 1, gridRow: i + 1 }}
									className={`aspect-square rounded-[3px] ${SHADES[d.level]} ${d.day === view.today ? "ring-2 ring-primary ring-offset-2 ring-offset-background" : ""}`}
								/>
							);
						}),
					)}
				</div>
			</div>
		</div>
	);
}

function CalendarLegend() {
	return (
		<p data-testid="progress-legend" className="flex items-center justify-end gap-1.5 text-sm text-muted-foreground">
			Less
			{SHADES.map((shade) => (
				<span key={shade} className={`size-3 rounded-[3px] ${shade}`} aria-hidden="true" />
			))}
			More
		</p>
	);
}

/** The pace and finish sentence, the nudge after a quiet spell, or "Finished". */
function trackLine(track: TrackProgress): string | null {
	if (track.nudge) return track.nudge;
	const notes = [track.paceLine, track.estimateLine].filter(Boolean);
	if (notes.length > 0) return `${notes.join(". ")}.`.replace(/^./, (c) => c.toUpperCase());
	const { done, total } = track.summary;
	return total > 0 && done >= total ? "Finished" : null;
}

function TrackRow({ track }: { track: TrackProgress }) {
	const { summary } = track;
	const pct = summary.total === 0 ? 0 : Math.min(100, (summary.done / summary.total) * 100);
	const line = trackLine(track);
	return (
		<li data-testid="progress-track">
			<Link href={track.href} className="flex min-h-12 items-center gap-3 rounded-2xl px-2 py-1.5 transition-colors hover:bg-accent">
				<TrackGear id={summary.id} unit={track.unit} size={48} />
				<span className="min-w-0 flex-1">
					<span className="flex items-baseline justify-between gap-3">
						<span className="truncate text-base font-medium">{summary.title}</span>
						<span className="shrink-0 text-sm tabular-nums text-muted-foreground">
							{summary.done} of {summary.total}
						</span>
					</span>
					<ProgressBar value={pct} color={trackFill(summary.id)} label={`${summary.title}, ${summary.done} of ${summary.total}`} className="mt-1.5" />
					{line ? <span className="mt-1 block text-sm text-muted-foreground">{line}</span> : null}
				</span>
			</Link>
		</li>
	);
}

const TIMELINE_ICON: Record<TimelineItem["kind"], LucideIcon> = {
	lesson: BookOpen,
	practice: Dumbbell,
	review: Layers,
	finished: Check,
	solved: Check,
	log: Pencil,
};

function TimelineRow({ item, onEdit, onDelete }: { item: TimelineItem; onEdit?: (e: LogEntry) => void; onDelete?: (e: LogEntry) => void }) {
	const Icon = TIMELINE_ICON[item.kind];
	const sub = [item.label, item.trackTitle, item.minutes ? aboutDuration(item.minutes) : ""].filter(Boolean).join(", ");
	return (
		<li data-testid="timeline-item" className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
			<span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-secondary text-muted-foreground" aria-hidden="true">
				<Icon className="size-4" />
			</span>
			<div className="min-w-0 flex-1">
				<p className="break-words text-base font-medium">
					{item.href ? (
						<Link href={item.href} className="hover:text-primary hover:underline">
							{item.title}
						</Link>
					) : (
						item.title
					)}
				</p>
				<p className="break-words text-sm text-muted-foreground">{sub}</p>
				{item.takeaway ? <p className="mt-1 break-words text-base italic">{item.takeaway}</p> : null}
			</div>
			{item.logEntry ? (
				<span className="-mr-2 flex shrink-0 gap-0.5">
					<Button size="sm" variant="ghost" className="text-muted-foreground" aria-label={`Edit ${item.title}`} onClick={() => onEdit?.(item.logEntry!)}>
						Edit
					</Button>
					<Button size="sm" variant="ghost" className="text-muted-foreground" aria-label={`Delete ${item.title}`} onClick={() => onDelete?.(item.logEntry!)}>
						Delete
					</Button>
				</span>
			) : null}
		</li>
	);
}

const segment = (on: boolean) =>
	`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors max-md:min-h-10 ${on ? "bg-card text-foreground ring-1 ring-border" : "text-muted-foreground hover:text-foreground"}`;

/** The page body: props in, markup out. */
export function ProgressBody({
	view,
	onlyTakeaways,
	onToggleTakeaways,
	onLog,
	onEdit,
	onDelete,
	error,
}: {
	view: ProgressView;
	onlyTakeaways: boolean;
	onToggleTakeaways: () => void;
	onLog: () => void;
	onEdit?: (e: LogEntry) => void;
	onDelete?: (e: LogEntry) => void;
	error?: string | null;
}) {
	const timeline = onlyTakeaways ? takeawaysOnly(view.timeline) : view.timeline;
	const pct = view.week.goalMinutes === 0 ? 0 : Math.min(100, (view.week.minutes / view.week.goalMinutes) * 100);
	return (
		<div className="space-y-8">
			<Stage
				title="Progress"
				equipment={<Equipment kind="stopwatch" size={140} float />}
				action={
					<Button size="xl" onClick={onLog} data-testid="progress-log">
						<Plus />
						Log learning
					</Button>
				}
			>
				<span data-testid="progress-streak">{streakSentence(view.streak)}</span>
			</Stage>
			{error ? (
				<p role="alert" className="px-1 text-base text-destructive">
					{error}
				</p>
			) : null}

			{view.empty ? (
				<div data-testid="progress-empty">
					<EmptyState title="Nothing here yet.">Finish a lesson or log something you studied, and your weeks start to fill in.</EmptyState>
				</div>
			) : null}

			<div className="grid gap-x-10 gap-y-8 px-1 lg:grid-cols-[minmax(20.5rem,1fr)_minmax(0,1.6fr)]">
				<section aria-label="This week" data-testid="progress-week">
					<h2 className={sectionTitle}>This week</h2>
					<div className="mt-3 max-w-sm">
						<WeekBells view={view} />
					</div>
					<p className="mt-4 text-base font-medium" data-testid="progress-week-line">
						{weekSentence({ days: view.week.days, minutes: view.week.minutes, goalHours: view.week.goalMinutes / 60 })}
					</p>
					<ProgressBar value={pct} size="md" label="Time studied against this week's goal" className="mt-2" />
					<p className="mt-3">
						<Link href="/week" data-testid="progress-week-review" className={`text-base max-md:inline-flex max-md:min-h-10 max-md:items-center ${quietLink}`}>
							This week in review
						</Link>
					</p>
				</section>

				<section aria-label="Tracks" data-testid="progress-tracks">
					<h2 className={sectionTitle}>Tracks</h2>
					{view.tracks.length > 0 ? (
						<ul className="-mx-2 mt-3 space-y-0.5">
							{view.tracks.map((t) => (
								<TrackRow key={t.summary.id} track={t} />
							))}
						</ul>
					) : (
						<p className="mt-3 text-base text-muted-foreground">
							No tracks yet.{" "}
							<Link href="/tracks" className={quietLink}>
								Add one
							</Link>{" "}
							and its pace shows up here.
						</p>
					)}
				</section>
			</div>

			<section aria-label="The last 26 weeks" data-testid="progress-calendar-panel" className="px-1">
				<h2 className={sectionTitle}>The last 26 weeks</h2>
				<div className="mt-4">
					<Calendar view={view} />
				</div>
				<div className="mt-3">
					<CalendarLegend />
				</div>
			</section>

			<section aria-label="Timeline" data-testid="progress-timeline" className="max-w-4xl px-1">
				<div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
					<h2 className={sectionTitle}>The last 30 days</h2>
					<div className="flex flex-wrap items-center gap-x-4 gap-y-2">
						<Link href="/notebook" data-testid="progress-open-notebook" className={`text-base max-md:inline-flex max-md:min-h-10 max-md:items-center ${quietLink}`}>
							Open the notebook
						</Link>
						<div role="group" aria-label="Show in the timeline" className="inline-flex items-center gap-0.5 rounded-xl bg-secondary p-1">
							<button
								type="button"
								aria-pressed={!onlyTakeaways}
								data-testid="timeline-everything"
								className={segment(!onlyTakeaways)}
								onClick={() => {
									if (onlyTakeaways) onToggleTakeaways();
								}}
							>
								Everything
							</button>
							<button
								type="button"
								aria-pressed={onlyTakeaways}
								data-testid="takeaways-only"
								className={segment(onlyTakeaways)}
								onClick={() => {
									if (!onlyTakeaways) onToggleTakeaways();
								}}
							>
								Takeaways only
							</button>
						</div>
					</div>
				</div>
				{timeline.length === 0 ? (
					<p className="mt-4 text-base text-muted-foreground">{onlyTakeaways ? "No takeaways yet. Write one line when you finish something, and it shows up here." : "Nothing in the last 30 days."}</p>
				) : (
					<div className="mt-5 space-y-7">
						{timeline.map((d) => (
							<div key={d.day} className="grid gap-x-8 gap-y-2.5 sm:grid-cols-[9.5rem_minmax(0,1fr)]">
								<h3 className="text-lg font-semibold leading-8">{d.label}</h3>
								<ul className="divide-y divide-border">
									{d.items.map((i) => (
										<TimelineRow key={i.id} item={i} onEdit={onEdit} onDelete={onDelete} />
									))}
								</ul>
							</div>
						))}
					</div>
				)}
			</section>
		</div>
	);
}

export function ProgressPage() {
	const progress = useEndpoint("progress");
	const remove = useMutation(useMutate("deleteLog", { invalidates: ["progress", "today", "notebook", "week", "recall"] }));
	const [dialog, setDialog] = useState<{ open: boolean; entry?: LogEntry }>({ open: false });
	const [confirm, setConfirm] = useState<LogEntry | null>(null);
	const [only, setOnly] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const close = useCallback(() => setDialog({ open: false }), []);

	if (progress.isPending) {
		return (
			<PageLoading title="Progress" label="Loading your progress" equipment={<Equipment kind="stopwatch" size={140} float />} />
		);
	}
	if (progress.isError || !progress.data) {
		return (
			<EmptyState
				title="Progress did not load."
				action={
					<Button size="lg" onClick={() => void progress.refetch()}>
						Try again
					</Button>
				}
			>
				Check your connection and try again.
			</EmptyState>
		);
	}

	function doDelete() {
		const entry = confirm;
		if (!entry) return;
		setConfirm(null);
		setError(null);
		remove.mutate({ params: { id: entry.id } }, { onError: () => setError("That entry was not deleted. Try again.") });
	}

	return (
		<>
			<ProgressBody
				view={progress.data}
				onlyTakeaways={only}
				onToggleTakeaways={() => setOnly((v) => !v)}
				onLog={() => setDialog({ open: true })}
				onEdit={(entry) => setDialog({ open: true, entry })}
				onDelete={setConfirm}
				error={error}
			/>
			<LogDialog open={dialog.open} entry={dialog.entry} onClose={close} onSaved={() => void progress.refetch()} />
			<Dialog open={confirm !== null} onClose={() => setConfirm(null)} title="Delete this entry?" description={confirm ? `"${confirm.what}" will be removed from your log. This cannot be undone.` : undefined}>
				<div className="flex flex-wrap justify-end gap-3">
					<Button variant="secondary" onClick={() => setConfirm(null)} data-autofocus>
						Keep it
					</Button>
					<Button variant="destructive" onClick={doDelete} data-testid="progress-confirm-delete">
						Delete
					</Button>
				</div>
			</Dialog>
		</>
	);
}
