"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, Dumbbell, ExternalLink, Plus } from "lucide-react";
import type { ResOf } from "@renfy/core/contract";
import type { PublicBudget } from "@renfy/core/budget";
import type { BudgetNotice as Notice } from "@renfy/core/budget";
import type { CourseSectionView } from "@renfy/core/course";
import { TAKEAWAY_MAX } from "@renfy/core/course";
import { recallLine } from "@renfy/core/recall";
import { longSectionLine } from "@renfy/core/workout";
import { streakSentence, weekSentence } from "@renfy/core/progress";
import { sessionNeeds, type TodayItem } from "@renfy/core/today";
import { defaultSet, type SetKey } from "@renfy/core/today-sets";
import { cn } from "@/lib/cn";
import { Button, Equipment, Input, LinkButton, ProgressBar, TutoringMeter, BudgetNotice } from "@/components/ui";
import { DIFFICULTY_LABEL, greetingLine, sectionName, timeAgo, trackGear, weekLine, workoutLine } from "./lines";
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
				<Button type="submit" size="lg" disabled={busy}>
					Save
				</Button>
				<Button type="button" size="lg" variant="ghost" disabled={busy} onClick={onSkip}>
					Skip
				</Button>
			</div>
		</form>
	);
}

function SetChip({ n, label }: { n: number; label: string }) {
	return (
		<span className="inline-flex items-center gap-2 rounded-full border border-stage-line bg-card px-3 py-1 text-sm font-medium text-track-cobalt-text">
			<span className="size-1.5 rounded-full bg-primary" aria-hidden="true" />
			{`Set ${n} of 3: ${label}`}
		</span>
	);
}

const setTitle = "mt-3 text-[26px] leading-[1.1] sm:text-[30px]";
const setText = "mt-2 max-w-[26rem] text-lg text-muted-foreground";

function WarmupSet({ view, busy, onReview }: { view: TodayData; busy: (s: CourseSectionView) => boolean; onReview: SectionAction }) {
	const { warmup, courses } = view.workout;
	if (warmup.items.length === 0) {
		return (
			<>
				<SetChip n={1} label="Warm up" />
				<h2 className={setTitle}>{warmup.done ? "Warm-up done" : view.study.reviews ? "Nothing to review today" : "Reviews are off"}</h2>
				<p className={setText}>
					{!view.study.reviews ? "You can turn them on in Settings, under Study." : warmup.done ? "Done for today." : "Finished sections come back after a day, three days, a week and later."}
				</p>
			</>
		);
	}
	return (
		<>
			<SetChip n={1} label="Warm up" />
			<h2 className={setTitle}>Bring back what you finished</h2>
			<p className={setText}>
				A few minutes on each, before it fades.
				{warmup.more > 0 && ` ${warmup.more} more can wait for another day.`}
			</p>
			<ul className="mt-4 max-w-[28rem] space-y-2">
				{warmup.items.map(({ courseId, section }, i) => (
					<li key={`${courseId}:${section.id}`} className="flex items-center gap-3 rounded-2xl border border-stage-line bg-card py-2 pl-4 pr-2">
						<span className="min-w-0 flex-1">
							{/* On a phone the title wraps to two lines; cut to "Review 1.2 Program S..." it said too little. */}
							<span className="block text-lg font-medium leading-snug max-sm:line-clamp-2 sm:truncate">Review {sectionName(section)}</span>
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
				<SetChip n={2} label="Learn" />
				<h2 className={setTitle}>Learn something new</h2>
				<p className={setText}>You have finished every track you are on. Add another when you are ready.</p>
				<LinkButton href="/tracks/new" size="xl" className="mt-5">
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
			<SetChip n={2} label={problem ? "Solve" : "Learn"} />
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
				<div className="mt-5 flex flex-wrap items-center gap-x-1.5 gap-y-2">
					{open ? (
						<LinkButton href={`/chat/${open.id}`} size="xl" data-testid="today-continue-main">
							{problem ? "Continue" : "Continue lesson"}
							<ArrowRight />
						</LinkButton>
					) : (
						<Button size="xl" data-testid="today-start-main" disabled={busy(main.section)} onClick={() => onStart(main.courseId, main.section)}>
							{busy(main.section) ? "Starting" : problem ? "Solve with the tutor" : "Start lesson"}
							{busy(main.section) ? null : <ArrowRight />}
						</Button>
					)}
					{problem && main.section.url ? (
						<a href={main.section.url} target="_blank" rel="noopener noreferrer" className="inline-flex h-12 items-center gap-2 rounded-2xl px-4 text-lg font-medium text-foreground hover:bg-accent">
							Open problem
							<ExternalLink className="size-3.5" />
						</a>
					) : null}
					<Button size="xl" variant="ghost" disabled={busy(main.section)} onClick={() => onMarkDone(main.courseId, main.section)}>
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
				<SetChip n={3} label="Practise" />
				<h2 className={setTitle}>Practice comes after a lesson</h2>
				<p className={setText}>After your first lesson, Renfy gives you problems on it here.</p>
			</>
		);
	}
	return (
		<>
			<SetChip n={3} label="Practise" />
			<h2 className={setTitle}>
				{cool.section.kind === "problem" ? "Two or three variations of" : "Three problems on"} {sectionName(cool.section)}
			</h2>
			<p className={setText}>About {cool.minutes} minutes. Thinking it through is what makes it stick.</p>
			<Button size="xl" className="mt-5" disabled={busy(cool.section)} onClick={() => onPractice(cool.courseId, cool.section)}>
				{busy(cool.section) ? "Starting" : cool.done ? "Practise again" : "Start practice"}
				{busy(cool.section) ? null : <ArrowRight />}
			</Button>
		</>
	);
}

/** The small line above the title. The greeting uses the browser's hour, so a server clock never decides morning or evening. */
function DateLine({ dateLabel, name }: { dateLabel: string; name: string }) {
	const [hour, setHour] = useState<number | null>(null);
	useEffect(() => setHour(new Date().getHours()), []);
	return (
		<p data-testid="today-date" className="text-base font-medium text-muted-foreground">
			{hour === null ? dateLabel : greetingLine(name, hour, dateLabel)}
		</p>
	);
}

/** The stage a learner sees with no tracks yet: an invitation instead of a rack. */
function FirstTrackStage({ view, name }: { view: TodayData; name: string }) {
	return (
		<section data-testid="today-workout" className="rf-stage">
			<div className="relative grid items-center gap-8 p-6 sm:p-10 lg:grid-cols-[minmax(0,27rem)_minmax(0,1fr)] lg:p-12">
				<div className="relative z-10">
					<DateLine dateLabel={view.dateLabel} name={name} />
					<h1 className="mt-2 text-[36px] leading-[1.04] sm:text-[46px]">Your daily workout</h1>
					<p className="mt-3 text-lg text-muted-foreground">Add a track to get your first workout. Renfy plans the track and gives you a short session each day.</p>
					<div className="mt-7 flex flex-wrap items-center gap-2">
						<LinkButton href="/tracks/new" size="xl">
							<Plus />
							Add a track
						</LinkButton>
						<LinkButton href="/tracks/import" size="xl" variant="ghost">
							Import a list
						</LinkButton>
					</div>
				</div>
				<div className="relative z-10 flex items-end justify-center gap-2 sm:gap-4" aria-hidden="true">
					<Equipment kind="cards" size={110} className="max-sm:!size-20" />
					<Equipment kind="book" size={170} float className="max-sm:!size-28" />
					<Equipment kind="dumbbell" size={110} className="max-sm:!size-20" />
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
	return (
		<section data-testid="today-workout" className="rf-stage">
			<div className="relative grid gap-x-6 gap-y-6 p-5 sm:p-8 lg:p-10 xl:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
				<div className="relative z-10 flex min-w-0 flex-col">
					<DateLine dateLabel={view.dateLabel} name={name} />
					<h1 className="mt-2 text-[36px] leading-[1.04] sm:text-[46px]">Today&rsquo;s workout</h1>
					<p data-testid="today-workout-line" className="mt-2.5 text-lg text-muted-foreground">
						{sets.allDone ? `Done for today. ${streakSentence(view.streak)}` : workoutLine(view.workout.minutes)}
					</p>
					<div className="mt-7 xl:mt-auto xl:pt-8">
						<div data-testid="workout-warmup" hidden={selected !== "warmup"}>
							<WarmupSet view={view} busy={busy} onReview={onReview} />
						</div>
						<div data-testid="workout-main" hidden={selected !== "main"}>
							<MainSet view={view} busy={busy} onStart={onStart} onMarkDone={onMarkDone} takeawayFor={takeawayFor} onSaveDone={onSaveDone} />
						</div>
						<div data-testid="workout-cooldown" hidden={selected !== "cooldown"}>
							<PractiseSet view={view} busy={busy} onPractice={onPractice} />
						</div>
					</div>
				</div>
				<WorkoutRack sets={sets.sets} selected={selected} onSelect={setPicked} className="relative z-10 self-end md:max-xl:mx-auto md:max-xl:max-w-md" />
			</div>
		</section>
	);
}

function ContinueLine({ item }: { item: TodayItem }) {
	const needs = sessionNeeds(item);
	return (
		<Link href={`/chat/${item.id}`} data-testid="today-continue" className="flex min-h-14 items-center gap-3 rounded-2xl border border-border bg-card py-2 pl-2.5 pr-4 transition-colors hover:bg-accent">
			<Equipment kind={item.kind === "practice" ? "dumbbell" : "book"} size={44} />
			<span className="min-w-0 flex-1">
				<span className="block truncate text-base font-medium">{item.section ? sectionName(item.section) : item.title}</span>
				<span className="block truncate text-sm text-muted-foreground" suppressHydrationWarning>
					{needs || timeAgo(item.updatedAt)}
				</span>
			</span>
			<ArrowRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
		</Link>
	);
}

/** The last seven days: a kettlebell for each day studied, a ghost for the rest. */
function WeekBells({ view }: { view: TodayData }) {
	return (
		<ol data-testid="today-week" className="flex justify-between" aria-label="The last seven days">
			{view.week.map((d) => (
				<li key={d.day} className="flex flex-col items-center">
					<Equipment kind={d.studied ? "kettlebell-cobalt" : "kettlebell-ghost"} size={42} float={d.isToday && !d.studied} />
					<span className={cn("text-sm", d.isToday ? "font-bold text-foreground" : "text-muted-foreground")}>{d.letter}</span>
					<span className="sr-only">{d.studied ? `${d.day}, studied` : `${d.day}, no study`}</span>
				</li>
			))}
		</ol>
	);
}

function TrackList({ view }: { view: TodayData }) {
	return (
		<ul className="-mx-2 space-y-0.5">
			{view.courses.map((c) => {
				const pct = c.total === 0 ? 0 : (c.done / c.total) * 100;
				const gear = trackGear(c);
				return (
					<li key={c.id}>
						<Link href={`/tracks/${encodeURIComponent(c.id)}`} className="flex min-h-14 items-center gap-3 rounded-2xl px-2 py-1.5 transition-colors hover:bg-accent">
							<Equipment kind={gear.kind} size={48} />
							<span className="min-w-0 flex-1">
								<span className="flex items-baseline justify-between gap-3">
									<span className="line-clamp-2 text-base font-medium">{c.title}</span>
									<span className="shrink-0 text-sm tabular-nums text-muted-foreground">
										{c.done} of {c.total}
									</span>
								</span>
								<ProgressBar className="mt-1.5" value={pct} color={`var(--rf-track-${gear.color})`} label={`${c.title}, ${c.done} of ${c.total} done`} />
								<span className="mt-1 block truncate text-sm text-muted-foreground">{c.total > 0 && c.done >= c.total ? "Finished" : c.nextTitle ? `Next: ${c.nextTitle}` : "Nothing planned yet"}</span>
							</span>
						</Link>
					</li>
				);
			})}
		</ul>
	);
}

function RecentList({ items }: { items: readonly TodayItem[] }) {
	if (items.length === 0) return <p className="text-base text-muted-foreground">Your earlier sessions will show up here.</p>;
	return (
		<ul className="-mx-2">
			{items.map((s) => (
				<li key={s.id}>
					<Link href={`/chat/${s.id}`} className="flex min-h-12 items-center gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-accent">
						<span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-secondary text-muted-foreground">{s.kind === "practice" ? <Dumbbell className="size-4" /> : <BookOpen className="size-4" />}</span>
						<span className="min-w-0 flex-1">
							<span className="block truncate text-base font-medium">{s.section ? sectionName(s.section) : s.title}</span>
							<span className="block truncate text-sm text-muted-foreground" suppressHydrationWarning>
								{s.kind === "practice" ? "Practice" : "Lesson"}, {timeAgo(s.updatedAt)}
								{s.courseTitle ? `, ${s.courseTitle}` : ""}
							</span>
						</span>
					</Link>
				</li>
			))}
		</ul>
	);
}

const sectionHeading = "text-xl leading-tight";

/** A quiet way into Recall when takeaways are due: no tutor, about two minutes. */
function RecallEntry({ due }: { due: number }) {
	return (
		<Link href="/recall" data-testid="today-recall" className="group flex min-h-12 items-center justify-between gap-4 rounded-2xl border border-border bg-card px-5 py-3.5 transition-colors hover:bg-accent">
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

			<div className="grid gap-x-10 gap-y-9 px-1 md:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)_minmax(0,1fr)]">
				<section aria-label="This week" className="space-y-3">
					<h2 className={sectionHeading}>This week</h2>
					<WeekBells view={view} />
					<p data-testid="today-goal-line" className="pt-1 text-base font-medium">
						{weekSentence({ days: view.streak.lastSevenDays, minutes: view.weekMinutes, goalHours: view.goalMinutes / 60 })}
					</p>
					<ProgressBar size="md" value={goalPct} label="Progress toward your weekly goal" />
					<p data-testid="today-week-line" className="text-base text-muted-foreground">
						{weekLine(view.streak)}
					</p>
					{budget && budget.percentUsed !== null ? <TutoringMeter budget={budget} className="pt-3" /> : null}
				</section>

				<section aria-label="Your tracks" data-testid="today-courses" className="space-y-3">
					<div className="flex items-center justify-between gap-2">
						<h2 className={sectionHeading}>Your tracks</h2>
						<Link href="/tracks" className="-my-2 inline-flex min-h-10 items-center text-base font-medium text-primary hover:underline">
							All tracks
						</Link>
					</div>
					{view.courses.length > 0 ? <TrackList view={view} /> : <p className="text-base text-muted-foreground">None yet. Add one and it shows up here.</p>}
				</section>

				<section aria-label="Recent sessions" data-testid="today-recent" className="space-y-3 md:col-span-2 lg:col-span-1">
					<h2 className={sectionHeading}>{pickUp ? "Pick up where you left off" : "Recent"}</h2>
					<div className="space-y-2">
						{pickUp ? <ContinueLine item={pickUp} /> : null}
						<RecentList items={view.recent} />
					</div>
				</section>
			</div>
		</div>
	);
}
