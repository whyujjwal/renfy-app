"use client";

/**
 * PROGRESS (Renfy mind gym) — how the learning is going: the streak in words
 * on the stage, the week in kettlebells against the goal, each track's pace,
 * a 26-week calendar and a 30-day timeline (everything, or only the
 * takeaways). `ProgressBody` is pure props in, markup out (the render-test
 * seam); `ProgressPage` adds the log dialog and fetching.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BookOpenIcon, CheckIcon, DumbbellIcon, LayersIcon, PencilIcon, PlusIcon, type LucideIcon } from "lucide-react";
import { TopBar } from "@/components/top-bar";
import { Button } from "@/components/ui/button";
import { LogDialog } from "@/components/log-dialog";
import { Equipment } from "@/components/gym/equipment-img";
import { gymVar, trackEquipment } from "@/components/gym/palette";
import {
	aboutDuration,
	daySummary,
	lastSevenDays,
	streakSentence,
	takeawaysOnly,
	weekSentence,
	type LogEntry,
	type ProgressDay,
	type ProgressView,
	type TimelineItem,
	type TrackProgress,
} from "@/src/core";

const sectionTitle = "font-display text-[19px] font-bold leading-tight";
const quietLink = "font-semibold text-[var(--gym-cobalt-text)] hover:underline";

/** No study, then four shades of the action colour laid over the empty square. */
const SHADES = [
	"bg-secondary",
	"bg-[color-mix(in_srgb,var(--primary)_32%,var(--secondary))]",
	"bg-[color-mix(in_srgb,var(--primary)_55%,var(--secondary))]",
	"bg-[color-mix(in_srgb,var(--primary)_78%,var(--secondary))]",
	"bg-primary",
] as const;

/** The last seven days: a kettlebell for each day studied, a ghost for the rest. */
function WeekBells({ view }: { view: ProgressView }) {
	const studied = new Set(view.calendar.weeks.flat().filter((d) => d.level > 0).map((d) => d.day));
	return (
		<div data-testid="progress-week-days" className="-mx-1 flex justify-between" aria-label="The last seven days">
			{lastSevenDays(studied, view.today).map((d) => (
				<span key={d.day} className="flex min-w-0 flex-col items-center" title={d.studied ? `${d.day}: studied` : d.day}>
					<Equipment kind="kettlebell" color="cobalt" ghost={!d.studied} size={46} className="h-auto w-[46px] max-w-full" />
					<span className={`text-xs ${d.isToday ? "font-bold text-foreground" : "text-muted-foreground"}`}>{d.letter}</span>
					<span className="sr-only">{d.studied ? "studied" : "no study"}</span>
				</span>
			))}
		</div>
	);
}

function Calendar({ view }: { view: ProgressView }) {
	const { weeks, months } = view.calendar;
	// On a narrow screen the grid scrolls: start at this week, not 26 weeks ago.
	const scroller = useRef<HTMLDivElement | null>(null);
	useEffect(() => {
		const el = scroller.current;
		if (!el) return;
		const toEnd = () => { el.scrollLeft = el.scrollWidth; };
		toEnd();
		// The first layout isn't final (fonts, the sidebar): follow size changes too.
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
		// The padding leaves room for today's outline, which the scroller would clip.
		<div ref={scroller} className="-m-1.5 overflow-x-auto p-1.5" data-testid="progress-calendar">
			<div className="min-w-[35rem]">
				<div className="grid h-5 gap-x-1 text-xs text-muted-foreground sm:gap-x-[5px]" style={{ gridTemplateColumns: `repeat(${weeks.length}, minmax(0, 1fr))` }}>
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
		<p data-testid="progress-legend" className="flex items-center justify-end gap-1.5 text-xs text-muted-foreground">
			Less
			{SHADES.map((shade) => <span key={shade} className={`size-3 rounded-[3px] ${shade}`} aria-hidden="true" />)}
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
	const gear = trackEquipment({ id: summary.id, unit: track.unit });
	const line = trackLine(track);
	return (
		<li data-testid="progress-track">
			<Link href={track.href} className="flex items-center gap-3 rounded-2xl px-2 py-1.5 transition-colors hover:bg-accent">
				<Equipment kind={gear.kind} color={gear.color} size={54} />
				<span className="min-w-0 flex-1">
					<span className="flex items-baseline justify-between gap-3">
						<span className="truncate text-sm font-semibold">{summary.title}</span>
						<span className="shrink-0 text-[12.5px] tabular-nums text-muted-foreground">{summary.done} of {summary.total}</span>
					</span>
					<span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-secondary" aria-hidden="true">
						<span className="block h-full rounded-full" style={{ width: `${pct}%`, background: gymVar(gear.color) }} />
					</span>
					{line && <span className="mt-1 block text-[12.5px] text-muted-foreground">{line}</span>}
				</span>
			</Link>
		</li>
	);
}

const TIMELINE_ICON: Record<TimelineItem["kind"], LucideIcon> = {
	lesson: BookOpenIcon,
	practice: DumbbellIcon,
	review: LayersIcon,
	finished: CheckIcon,
	solved: CheckIcon,
	log: PencilIcon,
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
				<p className="break-words text-sm font-semibold">
					{item.href ? <Link href={item.href} className="hover:text-[var(--gym-cobalt-text)] hover:underline">{item.title}</Link> : item.title}
				</p>
				<p className="break-words text-[13px] text-muted-foreground">{sub}</p>
				{item.takeaway && <p className="mt-1 break-words text-sm italic">{item.takeaway}</p>}
			</div>
			{item.logEntry && (
				<span className="-mr-2 flex shrink-0 gap-0.5">
					<Button size="sm" variant="ghost" className="text-muted-foreground" aria-label={`Edit ${item.title}`} onClick={() => onEdit?.(item.logEntry!)}>Edit</Button>
					<Button size="sm" variant="ghost" className="text-muted-foreground" aria-label={`Delete ${item.title}`} onClick={() => onDelete?.(item.logEntry!)}>Delete</Button>
				</span>
			)}
		</li>
	);
}

const segment = (on: boolean) =>
	`rounded-lg px-3 py-1.5 max-md:min-h-10 text-[13px] font-semibold transition-colors ${on ? "bg-card text-foreground ring-1 ring-border" : "text-muted-foreground hover:text-foreground"}`;

/** The page body: pure props in, markup out. */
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
		<div className="space-y-9">
			<section className="rf-stage rf-lanes">
				<div className="relative flex flex-col justify-between gap-4 p-6 sm:flex-row sm:items-end sm:gap-6 sm:p-8 lg:p-10">
					<div className="relative z-10 min-w-0 max-w-[34rem]">
						<h1 className="font-display pr-24 text-[40px] font-bold leading-[1.02] sm:pr-0 sm:text-[46px]">Progress</h1>
						<p data-testid="progress-streak" className="mt-3 pr-24 text-base text-balance text-muted-foreground sm:pr-0">{streakSentence(view.streak)}</p>
						<Button size="xl" className="mt-7" onClick={onLog} data-testid="progress-log">
							<PlusIcon className="size-4" />
							Log learning
						</Button>
					</div>
					{/* On a phone the stopwatch sits beside the title; from there up it stands at the bottom right. */}
					<div className="absolute right-4 top-4 z-10 shrink-0 sm:static sm:self-end" aria-hidden="true">
						<Equipment kind="stopwatch" size={190} className="rf-float h-auto w-[92px] sm:w-[150px] lg:w-[190px]" />
					</div>
				</div>
			</section>
			{error && <p role="alert" className="px-1 text-sm text-destructive">{error}</p>}

			{view.empty && (
				<div data-testid="progress-empty" className="px-1">
					<p className="text-base font-semibold">Nothing here yet.</p>
					<p className="mt-1 text-sm text-muted-foreground">Finish a lesson or log something you studied, and your weeks start to fill in.</p>
				</div>
			)}

			<div className="grid gap-x-10 gap-y-9 px-1 lg:grid-cols-[minmax(20.5rem,1fr)_minmax(0,1.6fr)]">
				<section aria-label="This week" data-testid="progress-week">
					<h2 className={sectionTitle}>This week</h2>
					<div className="mt-3 max-w-[26rem]">
						<WeekBells view={view} />
					</div>
					<p className="mt-4 text-sm font-medium" data-testid="progress-week-line">{weekSentence({ days: view.week.days, minutes: view.week.minutes, goalHours: view.week.goalMinutes / 60 })}</p>
					<span data-testid="progress-week-bar" className="mt-2 block h-2 overflow-hidden rounded-full bg-secondary" aria-hidden="true">
						<span className="block h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
					</span>
					<p className="mt-3">
						<Link href="/week" data-testid="progress-week-review" className={`text-sm max-md:inline-flex max-md:min-h-10 max-md:items-center ${quietLink}`}>This week in review</Link>
					</p>
				</section>

				<section aria-label="Tracks" data-testid="progress-tracks">
					<h2 className={sectionTitle}>Tracks</h2>
					{view.tracks.length > 0 ? (
						<ul className="-mx-2 mt-3 space-y-0.5">
							{view.tracks.map((t) => <TrackRow key={t.summary.id} track={t} />)}
						</ul>
					) : (
						<p className="mt-3 text-sm text-muted-foreground">No tracks yet. <Link href="/tracks" className={quietLink}>Add one</Link> and its pace shows up here.</p>
					)}
				</section>
			</div>

			<section aria-label="The last 26 weeks" data-testid="progress-calendar-panel" className="px-1">
				<h2 className={sectionTitle}>The last 26 weeks</h2>
				<div className="mt-4"><Calendar view={view} /></div>
				<div className="mt-3"><CalendarLegend /></div>
			</section>

			<section aria-label="Timeline" data-testid="progress-timeline" className="max-w-[56rem] px-1">
				<div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
					<h2 className={sectionTitle}>The last 30 days</h2>
					<div className="flex flex-wrap items-center gap-x-4 gap-y-2">
						<Link href="/notebook" data-testid="progress-open-notebook" className={`text-[13px] max-md:inline-flex max-md:min-h-10 max-md:items-center ${quietLink}`}>Open the notebook</Link>
						<div role="group" aria-label="Show in the timeline" className="inline-flex items-center gap-0.5 rounded-xl bg-secondary p-1">
							<button type="button" aria-pressed={!onlyTakeaways} data-testid="timeline-everything" className={segment(!onlyTakeaways)} onClick={() => { if (onlyTakeaways) onToggleTakeaways(); }}>
								Everything
							</button>
							<button type="button" aria-pressed={onlyTakeaways} data-testid="takeaways-only" className={segment(onlyTakeaways)} onClick={() => { if (!onlyTakeaways) onToggleTakeaways(); }}>
								Takeaways
							</button>
						</div>
					</div>
				</div>
				{timeline.length === 0 ? (
					<p className="mt-4 text-sm text-muted-foreground">
						{onlyTakeaways ? "No takeaways yet. Write one line when you finish something, and it shows up here." : "Nothing in the last 30 days."}
					</p>
				) : (
					<div className="mt-5 space-y-7">
						{timeline.map((d) => (
							<div key={d.day} className="grid gap-x-8 gap-y-2.5 sm:grid-cols-[9.5rem_minmax(0,1fr)]">
								<h3 className="text-[15px] font-semibold leading-8">{d.label}</h3>
								<ul className="divide-y divide-border">
									{d.items.map((i) => <TimelineRow key={i.id} item={i} onEdit={onEdit} onDelete={onDelete} />)}
								</ul>
							</div>
						))}
					</div>
				)}
			</section>
		</div>
	);
}

export function ProgressPage({ initial }: { initial: ProgressView }) {
	const router = useRouter();
	const [dialog, setDialog] = useState<{ open: boolean; entry?: LogEntry }>({ open: false });
	const [only, setOnly] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const close = useCallback(() => setDialog({ open: false }), []);

	const remove = async (entry: LogEntry) => {
		if (!window.confirm("Delete this log entry?")) return;
		setError(null);
		try {
			const res = await fetch(`/api/log/${encodeURIComponent(entry.id)}`, { method: "DELETE" });
			if (!res.ok) throw new Error();
			router.refresh();
		} catch {
			setError("That entry wasn’t deleted. Try again.");
		}
	};

	return (
		<div className="flex h-dvh flex-col">
			<TopBar>
				<span className="text-sm font-semibold">Progress</span>
			</TopBar>
			<main className="min-h-0 flex-1 overflow-y-auto">
				<div className="rf-page mx-auto max-w-[72rem] px-4 pb-12 sm:px-6">
					<ProgressBody
						view={initial}
						onlyTakeaways={only}
						onToggleTakeaways={() => setOnly((v) => !v)}
						onLog={() => setDialog({ open: true })}
						onEdit={(entry) => setDialog({ open: true, entry })}
						onDelete={(entry) => void remove(entry)}
						error={error}
					/>
				</div>
			</main>
			<LogDialog open={dialog.open} entry={dialog.entry} onClose={close} onSaved={() => router.refresh()} />
		</div>
	);
}
