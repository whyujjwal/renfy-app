"use client";

/**
 * PROGRESS (Renfy learning centre) — the week against the goal, a 26-week
 * calendar, the streak in words, each track's pace and a 30-day timeline
 * (with a Takeaways-only switch). `ProgressBody` is pure props in, markup
 * out (the render-test seam); `ProgressPage` adds the log dialog and fetching.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PlusIcon } from "lucide-react";
import { TopBar } from "@/components/top-bar";
import { Button } from "@/components/ui/button";
import { LogDialog } from "@/components/log-dialog";
import {
	aboutDuration,
	daySummary,
	streakSentence,
	takeawaysOnly,
	weekSentence,
	type LogEntry,
	type ProgressDay,
	type ProgressView,
	type TimelineItem,
	type TrackProgress,
} from "@/src/core";

const SHADES = ["bg-border", "bg-primary/25", "bg-primary/50", "bg-primary/75", "bg-primary"] as const;

function Panel({ className = "", children, ...rest }: React.HTMLAttributes<HTMLElement>) {
	return (
		<section {...rest} className={`rounded-2xl border border-border bg-card p-6 ${className}`}>
			{children}
		</section>
	);
}

function Bar({ pct }: { pct: number }) {
	return (
		<span className="block h-1.5 overflow-hidden rounded-full bg-border" aria-hidden="true">
			<span className="block h-full rounded-full bg-primary" style={{ width: `${Math.min(100, Math.max(0, pct))}%` }} />
		</span>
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
		<div ref={scroller} className="overflow-x-auto pb-1" data-testid="progress-calendar">
			<div className="inline-block min-w-max">
				<div className="mb-1 grid h-4 text-xs text-muted-foreground" style={{ gridTemplateColumns: `repeat(${weeks.length}, 14px)`, columnGap: 3 }}>
					{months.map((m) => (
						<span key={`${m.week}-${m.label}`} style={{ gridColumnStart: m.week + 1 }} className="whitespace-nowrap">
							{m.label}
						</span>
					))}
				</div>
				<div role="group" aria-label="Study in the last 26 weeks" className="grid grid-flow-col gap-[3px]" style={{ gridTemplateRows: "repeat(7, 14px)", gridAutoColumns: "14px" }}>
					{weeks.flatMap((week, w) =>
						week.map((d: ProgressDay, i) => {
							const text = daySummary(d);
							return <span key={d.day} role="img" title={text} aria-label={text} data-level={d.level} style={{ gridColumn: w + 1, gridRow: i + 1 }} className={`rounded-[3px] ${SHADES[d.level]} ${d.day === view.today ? "ring-1 ring-primary/60" : ""}`} />;
						}),
					)}
				</div>
			</div>
		</div>
	);
}

function TrackRow({ track }: { track: TrackProgress }) {
	const { summary } = track;
	const pct = summary.total === 0 ? 0 : (summary.done / summary.total) * 100;
	const notes = [track.paceLine, track.estimateLine].filter(Boolean);
	return (
		<li data-testid="progress-track" className="py-3 first:pt-0 last:pb-0">
			<Link href={track.href} className="flex items-baseline justify-between gap-3 hover:text-primary">
				<span className="truncate text-sm font-medium">{summary.title}</span>
				<span className="shrink-0 text-[12px] tabular-nums text-muted-foreground">{summary.done} of {summary.total}</span>
			</Link>
			<span className="mt-1.5 block"><Bar pct={pct} /></span>
			{(notes.length > 0 || track.nudge) && (
				<p className="mt-1.5 text-[13px] text-muted-foreground">{track.nudge ?? notes.join(". ")}{track.nudge ? "" : "."}</p>
			)}
		</li>
	);
}

function TimelineRow({ item, onEdit, onDelete }: { item: TimelineItem; onEdit?: (e: LogEntry) => void; onDelete?: (e: LogEntry) => void }) {
	const sub = [item.trackTitle, item.minutes ? aboutDuration(item.minutes) : ""].filter(Boolean).join(", ");
	const title = item.href ? <Link href={item.href} className="hover:text-primary hover:underline">{item.title}</Link> : item.title;
	return (
		<li data-testid="timeline-item" className="py-2.5">
			<div className="flex items-start gap-3">
				<span className="mt-0.5 w-[4.5rem] shrink-0 text-[13px] text-muted-foreground">{item.label}</span>
				<div className="min-w-0 flex-1">
					<p className="break-words text-sm font-medium">{title}</p>
					{sub && <p className="text-[13px] text-muted-foreground">{sub}</p>}
					{item.takeaway && <p className="mt-1 break-words text-sm">{item.takeaway}</p>}
				</div>
				{item.logEntry && (
					<span className="flex shrink-0 gap-1">
						<Button size="sm" variant="ghost" aria-label={`Edit ${title}`} onClick={() => onEdit?.(item.logEntry!)}>Edit</Button>
						<Button size="sm" variant="ghost" aria-label={`Delete ${title}`} onClick={() => onDelete?.(item.logEntry!)}>Delete</Button>
					</span>
				)}
			</div>
		</li>
	);
}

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
	const pct = view.week.goalMinutes === 0 ? 0 : (view.week.minutes / view.week.goalMinutes) * 100;
	return (
		<div className="space-y-6">
			<header className="flex flex-wrap items-end justify-between gap-3">
				<h1 className="font-title text-[34px]">Progress</h1>
				<Button onClick={onLog} data-testid="progress-log">
					<PlusIcon className="size-4" />
					Log learning
				</Button>
			</header>
			{error && <p role="alert" className="text-sm text-destructive">{error}</p>}

			{view.empty && (
				<Panel data-testid="progress-empty">
					<p className="text-[15px]">Nothing here yet.</p>
					<p className="mt-1 text-sm text-muted-foreground">Finish a lesson or log something you studied, and your weeks start to fill in.</p>
				</Panel>
			)}

			<Panel aria-label="This week" data-testid="progress-week">
				<h2 className="text-base font-semibold">This week</h2>
				<p className="mt-2 text-sm" data-testid="progress-week-line">{weekSentence({ days: view.week.days, minutes: view.week.minutes, goalHours: view.week.goalMinutes / 60 })}</p>
				<div className="mt-3"><Bar pct={pct} /></div>
			</Panel>

			<Panel aria-label="The last 26 weeks" data-testid="progress-calendar-panel">
				<h2 className="text-base font-semibold">The last 26 weeks</h2>
				<div className="mt-4"><Calendar view={view} /></div>
				<p data-testid="progress-streak" className="mt-4 text-sm text-muted-foreground">{streakSentence(view.streak)}</p>
			</Panel>

			<Panel aria-label="Tracks" data-testid="progress-tracks">
				<h2 className="text-base font-semibold">Tracks</h2>
				{view.tracks.length > 0 ? (
					<ul className="mt-3 divide-y divide-border">
						{view.tracks.map((t) => <TrackRow key={t.summary.id} track={t} />)}
					</ul>
				) : (
					<p className="mt-2 text-sm text-muted-foreground">No tracks yet. <Link href="/tracks" className="font-medium text-primary hover:underline">Add one</Link> and its pace shows up here.</p>
				)}
			</Panel>

			<Panel aria-label="Timeline" data-testid="progress-timeline">
				<div className="flex flex-wrap items-center justify-between gap-3">
					<h2 className="text-base font-semibold">The last 30 days</h2>
					<button type="button" role="switch" aria-checked={onlyTakeaways} data-testid="takeaways-only" onClick={onToggleTakeaways} className="inline-flex items-center gap-2 text-sm text-muted-foreground">
						<span className={`relative h-5 w-9 rounded-full transition-colors ${onlyTakeaways ? "bg-primary" : "bg-border"}`}>
							<span className={`absolute top-0.5 size-4 rounded-full bg-white transition-all ${onlyTakeaways ? "left-[18px]" : "left-0.5"}`} />
						</span>
						Takeaways only
					</button>
				</div>
				{timeline.length === 0 ? (
					<p className="mt-3 text-sm text-muted-foreground">
						{onlyTakeaways ? "No takeaways yet. Write one line when you finish something, and it shows up here." : "Nothing in the last 30 days."}
					</p>
				) : (
					<div className="mt-3 space-y-5">
						{timeline.map((d) => (
							<div key={d.day}>
								<h3 className="text-[13px] font-semibold text-muted-foreground">{d.label}</h3>
								<ul className="mt-1 divide-y divide-border">
									{d.items.map((i) => <TimelineRow key={i.id} item={i} onEdit={onEdit} onDelete={onDelete} />)}
								</ul>
							</div>
						))}
					</div>
				)}
			</Panel>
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
				<span className="text-sm font-medium text-muted-foreground">Progress</span>
			</TopBar>
			<main className="min-h-0 flex-1 overflow-y-auto">
				<div className="mx-auto max-w-[56rem] px-4 py-10 md:px-10">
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
