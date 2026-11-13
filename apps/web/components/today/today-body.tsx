"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, ExternalLink, Plus } from "lucide-react";
import type { ResOf } from "@renfy/core/contract";
import type { PublicBudget } from "@renfy/core/budget";
import type { BudgetNotice as Notice } from "@renfy/core/budget";
import type { CourseSectionView } from "@renfy/core/course";
import { TAKEAWAY_MAX } from "@renfy/core/course";
import { recallLine } from "@renfy/core/recall";
import { longSectionLine } from "@renfy/core/workout";
import { streakSentence, weekSentence } from "@renfy/core/progress";
import { sessionNeeds, type TodayItem } from "@renfy/core/today";
import { defaultSet, type SetKey, type TodaySet } from "@renfy/core/today-sets";
import { cn } from "@/lib/cn";
import { Button, buttonClass, Equipment, Frost, Input, LinkButton, ProgressBar, Stage, Ticks, TrackCover, TutoringMeter, BudgetNotice } from "@/components/ui";
import { DIFFICULTY_LABEL, greetingLine, plannedMinutes, sectionName, setMinutes, timeAgo, weekLine, workoutLine } from "./lines";
import { WorkoutRack } from "./rack";
import { StartError } from "./start-error";

export type TodayData = ResOf<"today">;
export type SectionAction = (courseId: string, s: CourseSectionView) => void;
type SaveDone = (courseId: string, s: CourseSectionView, takeaway: string) => void;

function DifficultyChip({ difficulty }: { difficulty: CourseSectionView["difficulty"] }) {
	if (!difficulty) return null;
	return <span className="rounded-full border border-border bg-card px-2 py-0.5 text-sm font-medium text-foreground">{DIFFICULTY_LABEL[difficulty]}</span>;
}

/** The optional one-line takeaway asked for when something is marked done. */
function TakeawayField({ busy, onSave, onSkip }: { busy: boolean; onSave: (takeaway: string) => void; onSkip: () => void }) {
	const [text, setText] = useState("");
	return (
		<form
			data-testid="takeaway-field"
			className="mt-4 max-w-[26rem] space-y-2.5"
			onSubmit={(e) => {
				e.preventDefault();
				onSave(text.trim());
			}}
		>
			<label className="block text-base font-medium">
				Your takeaway (optional)
				<Input className="mt-1.5 font-normal" value={text} maxLength={TAKEAWAY_MAX} autoFocus placeholder="One line you want to remember" onChange={(e) => setText(e.target.value)} />
			</label>
			<div className="flex gap-2">
				<Button type="submit" disabled={busy}>
					Save
				</Button>
				<Button type="button" variant="ghost" disabled={busy} onClick={onSkip}>
					Skip
				</Button>
			</div>
		</form>
	);
}

// Inside a row of the plan: the row already names the set, so these are its smaller lines.
const setTitle = "text-lg font-medium leading-snug tracking-[-0.01em] text-foreground";
const setText = "mt-1 max-w-[36rem] text-base text-muted-foreground";
const setActions = "mt-4 flex flex-wrap items-center gap-x-1.5 gap-y-2";

function WarmupSet({ view, busy, onReview }: { view: TodayData; busy: (s: CourseSectionView) => boolean; onReview: SectionAction }) {
	const { warmup, courses } = view.workout;
	if (warmup.items.length === 0) {
		return (
			<>
				<h2 className={setTitle}>{warmup.done ? "Warm-up done" : view.study.reviews ? "Nothing to review today" : "Reviews are off"}</h2>
				<p className={setText}>
					{!view.study.reviews ? "You can turn them on in Settings, under Study." : warmup.done ? "Done for today." : "Finished sections come back after a day, three days, a week and later."}
				</p>
			</>
		);
	}
	return (
		<>
			<h2 className={setTitle}>Bring back what you finished</h2>
			<p className={setText}>
				A few minutes on each, before it fades.
				{warmup.more > 0 && ` ${warmup.more} more can wait for another day.`}
			</p>
			<ul className="mt-3 space-y-2">
				{warmup.items.map(({ courseId, section }, i) => (
					<li key={`${courseId}:${section.id}`} className="flex items-center gap-3 rounded-[10px] bg-secondary py-2 pl-3.5 pr-2">
						<span className="min-w-0 flex-1">
							{/* On a phone the title wraps to two lines; cut to "Review 1.2 Program S..." it said too little. */}
							<span className="block text-base font-medium leading-snug max-sm:line-clamp-2 sm:truncate">Review {sectionName(section)}</span>
							<span className="block truncate text-sm text-muted-foreground">{courses[courseId]?.title}</span>
						</span>
						<Button size="sm" variant={i === 0 ? "default" : "secondary"} disabled={busy(section)} onClick={() => onReview(courseId, section)}>
							{busy(section) ? "Starting" : "Start review"}
						</Button>
					</li>
				))}
			</ul>
		</>
	);
}

function MainSet({
	view,
	busy,
	onStart,
	onMarkDone,
	takeawayFor,
	onSaveDone,
}: {
	view: TodayData;
	busy: (s: CourseSectionView) => boolean;
	onStart: SectionAction;
	onMarkDone: SectionAction;
	takeawayFor: string | null;
	onSaveDone: SaveDone;
}) {
	const main = view.workout.main;
	if (!main) {
		return (
			<>
				<h2 className={setTitle}>Learn something new</h2>
				<p className={setText}>You have finished every track you are on. Add another when you are ready.</p>
				<LinkButton href="/tracks/new" className="mt-4">
					<Plus />
					Add a track
				</LinkButton>
			</>
		);
	}
	const problem = main.kind === "problem";
	const isBook = view.workout.courses[main.courseId]?.origin !== "designed";
	const open = main.section.sessions[0];
	// A paper or a long chapter is studied over several days: today is one sitting of it.
	const long = longSectionLine({ count: main.sittings, minutes: main.minutes }, main.sectionMinutes);
	return (
		<>
			<h2 className={setTitle}>{problem ? main.section.title : sectionName(main.section)}</h2>
			<p className={cn(setText, "flex flex-wrap items-center gap-x-2 gap-y-1")}>
				{problem ? <DifficultyChip difficulty={main.section.difficulty} /> : null}
				<span>
					{main.courseTitle}. About {main.minutes} {main.minutes === 1 ? "minute" : "minutes"}
					{long ? " today" : ""}.{long ? ` ${long}` : ""}
					{main.finishedToday ? ` You finished "${main.finishedToday}" today, so this one is a bonus.` : ""}
					{open && !main.finishedToday ? (problem ? " You have a session open on it." : " You have a lesson open on it.") : ""}
				</span>
			</p>
			{takeawayFor === main.section.id ? (
				<TakeawayField busy={busy(main.section)} onSave={(t) => onSaveDone(main.courseId, main.section, t)} onSkip={() => onSaveDone(main.courseId, main.section, "")} />
			) : (
				<div className={setActions}>
					{open ? (
						<LinkButton href={`/chat/${open.id}`} data-testid="today-continue-main">
							{problem ? "Continue" : "Continue lesson"}
							<ArrowRight />
						</LinkButton>
					) : (
						<Button data-testid="today-start-main" disabled={busy(main.section)} onClick={() => onStart(main.courseId, main.section)}>
							{busy(main.section) ? "Starting" : problem ? "Solve with the tutor" : "Start lesson"}
							{busy(main.section) ? null : <ArrowRight />}
						</Button>
					)}
					{problem && main.section.url ? (
						<a href={main.section.url} target="_blank" rel="noopener noreferrer" className={buttonClass("ghost")}>
							Open problem
							<ExternalLink />
						</a>
					) : null}
					<Button variant="ghost" disabled={busy(main.section)} onClick={() => onMarkDone(main.courseId, main.section)}>
						{problem ? "Mark as solved" : isBook ? "Mark as read" : "Mark as done"}
					</Button>
				</div>
			)}
			{problem && main.more.length > 0 ? (
				<div className="mt-5 max-w-[26rem]">
					<p className="text-base text-muted-foreground">Then, if you have time:</p>
					<ul className="mt-2 space-y-1.5">
						{main.more.map((p) => (
							<li key={p.id} className="flex items-center gap-2 text-base">
								{p.url ? (
									<a href={p.url} target="_blank" rel="noopener noreferrer" className="min-w-0 truncate font-medium hover:text-primary hover:underline">
										{p.title}
									</a>
								) : (
									<span className="min-w-0 truncate font-medium">{p.title}</span>
								)}
								<DifficultyChip difficulty={p.difficulty} />
							</li>
						))}
					</ul>
				</div>
			) : null}
		</>
	);
}

function PractiseSet({ view, busy, onPractice }: { view: TodayData; busy: (s: CourseSectionView) => boolean; onPractice: SectionAction }) {
	const cool = view.workout.cooldown;
	if (!cool) {
		return (
			<>
				<h2 className={setTitle}>Practice comes after a lesson</h2>
				<p className={setText}>After your first lesson, Renfy gives you problems on it here.</p>
			</>
		);
	}
	return (
		<>
			<h2 className={setTitle}>
				{cool.section.kind === "problem" ? "Two or three variations of" : "Three problems on"} {sectionName(cool.section)}
			</h2>
			<p className={setText}>About {cool.minutes} minutes. Thinking it through is what makes it stick.</p>
			<Button className="mt-4" disabled={busy(cool.section)} onClick={() => onPractice(cool.courseId, cool.section)}>
				{busy(cool.section) ? "Starting" : cool.done ? "Practise again" : "Start practice"}
				{busy(cool.section) ? null : <ArrowRight />}
			</Button>
		</>
	);
}

/** The greeting and date, the stage's sentence. It uses the browser's hour, so a server clock never decides morning or evening. */
function DateLine({ dateLabel, name }: { dateLabel: string; name: string }) {
	const [hour, setHour] = useState<number | null>(null);
	useEffect(() => setHour(new Date().getHours()), []);
	const text = hour === null ? dateLabel : greetingLine(name, hour, dateLabel);
	return <span data-testid="today-date">{text.endsWith(".") ? text : `${text}.`}</span>;
}

/** The stage's count: planned minutes of the sets done today, out of the day's planned minutes. */
function DayTicks({ done, total }: { done: number; total: number }) {
	return (
		<Frost className="inline-flex items-center gap-3 px-3.5 py-2">
			<Ticks total={15} done={(15 * done) / total} tone="glass" label={`${done} of ${total} planned minutes done`} />
			<span aria-hidden="true" className="font-mono text-[12px] leading-4 text-[var(--rf-on-glass)]">{`${done} of ${total} min`}</span>
		</Frost>
	);
}

const capitalised = (s: string) => (s ? `${s[0]!.toUpperCase()}${s.slice(1)}` : s);

/** What a closed row says its set holds. Minutes are not repeated here: they sit on the right. */
function rowLine(set: TodaySet, view: TodayData): ReactNode {
	const { warmup, main, cooldown } = view.workout;
	if (set.state === "done") return capitalised(set.line);
	if (set.key === "warmup" && warmup.items.length > 0) {
		const n = warmup.items.length;
		return `${n === 1 ? "One review" : `${n} reviews`} of what you finished${warmup.more > 0 ? `, ${warmup.more} more can wait` : ""}`;
	}
	if (set.key === "main" && main) {
		return (
			<>
				<span className="font-medium text-foreground">{main.kind === "problem" ? main.section.title : sectionName(main.section)}</span> in {main.courseTitle}
			</>
		);
	}
	if (set.key === "cooldown" && cooldown) return `Problems on ${sectionName(cooldown.section)}`;
	return capitalised(set.line);
}

/** What the three sets are, for a learner with no track yet. */
const FIRST_SETS = [
	{ equipment: "cards", title: "Warm up", line: "A few reviews of what you finished, before it fades." },
	{ equipment: "book", title: "Learn", line: "The next section of your track, with a tutor." },
	{ equipment: "dumbbell", title: "Practise", line: "Problems on what you just learned." },
] as const;

/** Today for a learner with no tracks yet: the stage, then one panel that explains the sets and asks for a track. */
function FirstTrackStage({ view, name }: { view: TodayData; name: string }) {
	return (
		<section data-testid="today-workout">
			<Stage title="Your daily workout">
				<DateLine dateLabel={view.dateLabel} name={name} />
			</Stage>
			<div data-testid="today-first-track" className="mt-[18px] overflow-hidden rounded-[14px] border border-border">
				<ol>
					{FIRST_SETS.map((s, i) => (
						<li key={s.title} className={cn("grid grid-cols-[48px_minmax(0,1fr)] items-center gap-x-3 px-4 py-4 sm:gap-x-4 sm:px-[22px] sm:py-5", i > 0 && "border-t border-border")}>
							<Equipment kind={s.equipment} size={48} />
							<span className="min-w-0">
								<span className="block font-mono text-[12px] leading-4 text-muted-foreground">Set {i + 1}</span>
								<span className="mt-0.5 block text-[18px] font-medium leading-tight tracking-[-0.02em] text-foreground">{s.title}</span>
								<span className="mt-1 block text-base leading-snug text-muted-foreground">{s.line}</span>
							</span>
						</li>
					))}
				</ol>
				<div className="flex flex-col gap-3 border-t border-border bg-secondary px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6 sm:px-[22px] sm:py-5">
					<p className="max-w-[34rem] text-base text-foreground">Add a track to get your first workout. Renfy plans the track and gives you a short session each day.</p>
					<div className="flex flex-wrap items-center gap-1.5">
						<LinkButton href="/tracks/new">
							<Plus />
							Add a track
						</LinkButton>
						<LinkButton href="/tracks/import" variant="ghost">
							Import a list
						</LinkButton>
					</div>
				</div>
			</div>
		</section>
	);
}

function WorkoutStage({
	view,
	busyId,
	onStart,
	onReview,
	onPractice,
	onMarkDone,
	takeawayFor,
	onSaveDone,
	name,
}: {
	view: TodayData;
	busyId: string | null;
	onStart: SectionAction;
	onReview: SectionAction;
	onPractice: SectionAction;
	onMarkDone: SectionAction;
	takeawayFor: string | null;
	onSaveDone: SaveDone;
	name: string;
}) {
	const sets = view.sets;
	const [picked, setPicked] = useState<SetKey | null>(null);
	// A takeaway being written belongs to the main set, whatever was picked.
	const asking = takeawayFor !== null && view.workout.main?.section.id === takeawayFor;
	const selected: SetKey | null = asking ? "main" : (picked ?? defaultSet(sets));
	const busy = (s: CourseSectionView) => busyId === s.id;
	const minutes = setMinutes(view.workout);
	const day = plannedMinutes(view.workout, sets.sets);
	const content: Record<SetKey, ReactNode> = {
		warmup: <WarmupSet view={view} busy={busy} onReview={onReview} />,
		main: <MainSet view={view} busy={busy} onStart={onStart} onMarkDone={onMarkDone} takeawayFor={takeawayFor} onSaveDone={onSaveDone} />,
		cooldown: <PractiseSet view={view} busy={busy} onPractice={onPractice} />,
	};
	return (
		<section data-testid="today-workout">
			<Stage title="Today’s workout" action={day.total > 0 ? <DayTicks {...day} /> : null}>
				<DateLine dateLabel={view.dateLabel} name={name} />{" "}
				<span data-testid="today-workout-line">{sets.allDone ? `Done for today. ${streakSentence(view.streak)}` : workoutLine(view.workout.minutes)}</span>
			</Stage>
			<WorkoutRack
				className="mt-[18px]"
				rows={sets.sets.map((set) => ({ set, minutes: minutes[set.key], line: rowLine(set, view), content: content[set.key] }))}
				selected={selected}
				onSelect={setPicked}
			/>
		</section>
	);
}

// The lower part of the page: three quiet columns of hairline rows.
const lowerHeading = "mb-3.5 text-[15px] font-semibold leading-tight tracking-[-0.01em]";
const rowLink = "block rounded-[10px] px-2 py-2.5 transition-colors hover:bg-accent";

function ContinueLine({ item }: { item: TodayItem }) {
	const needs = sessionNeeds(item);
	return (
		<Link href={`/chat/${item.id}`} data-testid="today-continue" className={cn(rowLink, "flex items-center gap-3")}>
			<span className="min-w-0 flex-1">
				<span className="block truncate text-base font-medium">{item.section ? sectionName(item.section) : item.title}</span>
				<span className="block truncate text-sm text-muted-foreground" suppressHydrationWarning>
					{needs || timeAgo(item.updatedAt)}
				</span>
			</span>
			<ArrowRight className="size-4 shrink-0 text-primary" aria-hidden="true" />
		</Link>
	);
}

/** The last seven days as boxes: filled for a day studied; today outlined until it is studied. */
function WeekBoxes({ view }: { view: TodayData }) {
	return (
		<ol data-testid="today-week" className="grid grid-cols-7 gap-1.5" aria-label="The last seven days">
			{view.week.map((d) => (
				<li key={d.day} className="text-center">
					<span
						data-box=""
						aria-hidden="true"
						className={cn("block h-[30px] rounded-[7px]", d.studied ? "bg-brand" : d.isToday ? "border-[1.5px] border-dashed border-now" : "bg-border")}
					/>
					<span className={cn("mt-1.5 block font-mono text-[11px] leading-4", d.isToday ? "text-foreground" : "text-muted-foreground")}>{d.letter}</span>
					<span className="sr-only">{d.studied ? `${d.day}, studied` : `${d.day}, no study`}</span>
				</li>
			))}
		</ol>
	);
}

function TrackList({ view }: { view: TodayData }) {
	return (
		<ul className="-mx-2">
			{view.courses.map((c, i) => {
				const pct = c.total === 0 ? 0 : (c.done / c.total) * 100;
				return (
					<li key={c.id} className={cn(i > 0 && "border-t border-border")}>
						<Link href={`/tracks/${encodeURIComponent(c.id)}`} className={cn(rowLink, "grid grid-cols-[38px_minmax(0,1fr)] items-center gap-3 py-3")}>
							<TrackCover id={c.id} variant="thumb" />
							<span className="min-w-0">
								<span className="flex items-baseline justify-between gap-3">
									<span className="line-clamp-2 text-base font-medium">{c.title}</span>
									<span className="shrink-0 font-mono text-[12px] text-muted-foreground">{`${c.done} of ${c.total}`}</span>
								</span>
								<ProgressBar className="mt-2 h-[3px]" value={pct} label={`${c.title}, ${c.done} of ${c.total} done`} />
								<span className="mt-1.5 block truncate text-sm text-muted-foreground">{c.total > 0 && c.done >= c.total ? "Finished" : c.nextTitle ? `Next: ${c.nextTitle}` : "Nothing planned yet"}</span>
							</span>
						</Link>
					</li>
				);
			})}
		</ul>
	);
}

function RecentList({ pickUp, items }: { pickUp: TodayItem | null; items: readonly TodayItem[] }) {
	const rows = [
		...(pickUp ? [<ContinueLine key={pickUp.id} item={pickUp} />] : []),
		...items.map((s) => (
			<Link key={s.id} href={`/chat/${s.id}`} className={rowLink}>
				<span className="block truncate text-base font-medium">{s.section ? sectionName(s.section) : s.title}</span>
				<span className="block truncate text-sm text-muted-foreground" suppressHydrationWarning>
					{s.kind === "practice" ? "Practice" : "Lesson"}, {timeAgo(s.updatedAt)}
					{s.courseTitle ? `, ${s.courseTitle}` : ""}
				</span>
			</Link>
		)),
	];
	return (
		<>
			{rows.length > 0 ? (
				<ul className="-mx-2">
					{rows.map((row, i) => (
						<li key={row.key} className={cn(i > 0 && "border-t border-border")}>
							{row}
						</li>
					))}
				</ul>
			) : null}
			{items.length === 0 ? <p className={cn("text-base text-muted-foreground", pickUp && "mt-2.5")}>Your earlier sessions will show up here.</p> : null}
		</>
	);
}

/** A quiet way into Recall when takeaways are due: no tutor, about two minutes. */
function RecallEntry({ due }: { due: number }) {
	return (
		<Link href="/recall" data-testid="today-recall" className="group flex min-h-12 items-center justify-between gap-4 rounded-[14px] border border-border px-5 py-3.5 transition-colors hover:bg-accent">
			<span className="min-w-0 text-lg">{recallLine(due)}</span>
			<span className="inline-flex shrink-0 items-center gap-1.5 text-base font-medium text-primary group-hover:underline">
				Recall
				<ArrowRight className="size-4" aria-hidden="true" />
			</span>
		</Link>
	);
}

/** The page body: pure props in, markup out (the render-test seam). */
export function TodayBody({
	view,
	name = "",
	budget = null,
	busyId = null,
	error = null,
	errorNotice = null,
	onStart,
	onReview,
	onPractice,
	onMarkDone,
	takeawayFor = null,
	onSaveDone = () => {},
}: {
	view: TodayData;
	name?: string;
	/** Shown as "Tutoring this month" when the plan has a limit. */
	budget?: PublicBudget | null;
	busyId?: string | null;
	error?: string | null;
	errorNotice?: Notice | null;
	onStart: SectionAction;
	onReview: SectionAction;
	onPractice: SectionAction;
	onMarkDone: SectionAction;
	takeawayFor?: string | null;
	onSaveDone?: SaveDone;
}) {
	const mainSessionId = view.workout.main?.section.sessions[0]?.id;
	const pickUp = view.continueSession && view.continueSession.id !== mainSessionId ? view.continueSession : null;
	const goalPct = view.goalMinutes === 0 ? 0 : Math.min(100, (view.weekMinutes / view.goalMinutes) * 100);
	const paused = budget?.notice ?? null;
	return (
		<div className="space-y-8">
			{view.sets.sets.length === 0 ? (
				<FirstTrackStage view={view} name={name} />
			) : (
				<WorkoutStage view={view} busyId={busyId} onStart={onStart} onReview={onReview} onPractice={onPractice} onMarkDone={onMarkDone} takeawayFor={takeawayFor} onSaveDone={onSaveDone} name={name} />
			)}
			{error || errorNotice ? <StartError message={error ?? ""} notice={errorNotice} /> : paused ? <BudgetNotice notice={paused} /> : null}
			{view.recallDue ? <RecallEntry due={view.recallDue} /> : null}

			<div className="grid gap-x-11 gap-y-9 px-1.5 md:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_minmax(0,1fr)]">
				<section aria-label="This week">
					<h2 className={lowerHeading}>This week</h2>
					<WeekBoxes view={view} />
					<p data-testid="today-goal-line" className="mt-3.5 text-base">
						{weekSentence({ days: view.streak.lastSevenDays, minutes: view.weekMinutes, goalHours: view.goalMinutes / 60 })}
					</p>
					<ProgressBar className="mt-2 h-[3px]" value={goalPct} label="Progress toward your weekly goal" />
					<p data-testid="today-week-line" className="mt-2.5 text-sm text-muted-foreground">
						{weekLine(view.streak)}
					</p>
					{budget && budget.percentUsed !== null ? <TutoringMeter budget={budget} className="pt-5" /> : null}
				</section>

				<section aria-label="Your tracks" data-testid="today-courses">
					<div className="mb-3.5 flex items-baseline justify-between gap-2">
						<h2 className={cn(lowerHeading, "mb-0")}>Your tracks</h2>
						<Link href="/tracks" className="-my-2 inline-flex min-h-10 items-center text-sm font-medium text-primary hover:underline">
							All tracks
						</Link>
					</div>
					{view.courses.length > 0 ? <TrackList view={view} /> : <p className="text-base text-muted-foreground">None yet. Add one and it shows up here.</p>}
				</section>

				<section aria-label="Recent sessions" data-testid="today-recent" className="md:col-span-2 lg:col-span-1">
					<h2 className={lowerHeading}>{pickUp ? "Pick up where you left off" : "Recent"}</h2>
					<RecentList pickUp={pickUp} items={view.recent} />
				</section>
			</div>
		</div>
	);
}
