"use client";

/**
 * TODAY (Renfy mind gym) — the page a learner opens to. The day's workout is
 * a rack of equipment: flashcards to warm up, the book (or the cube, on a
 * problem track) for the main set, a dumbbell for practice. The set to do now
 * is picked up already; choosing another piece shows that set instead. Below
 * the rack: the week in kettlebells, the tracks, and what to pick up again.
 *
 * All three sets are always in the page (the two not selected are hidden), so
 * nothing loads when a learner switches between them.
 */
import { useState } from "react";
import { StartError, TutoringMeter } from "@/components/budget-notice";
import { useBudget } from "@/components/use-budget";
import type { PublicBudget } from "@/src/core";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRightIcon, BookOpenIcon, DumbbellIcon, ExternalLinkIcon, PlusIcon } from "lucide-react";
import { TopBar } from "@/components/top-bar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LogDialog } from "@/components/log-dialog";
import { Equipment } from "@/components/gym/equipment-img";
import { gymVar, trackEquipment } from "@/components/gym/palette";
import { WorkoutRack } from "@/components/gym/workout-rack";
import { readingLeft, sectionName } from "@/components/course-view";
import { SureAsk } from "@/components/sure-ask";
import { START_FAILURE, startCourseLesson, startCoursePractice, startCourseReview, type CourseRef } from "@/components/course-actions";
import { timeAgo } from "@/components/sidebar";
import { useEffect } from "react";
import { WelcomeFlow } from "@/components/welcome/welcome-flow";
import {
	defaultSet,
	greetingLine,
	recallLine,
	sessionNeeds,
	streakSentence,
	TAKEAWAY_MAX,
	todaySets,
	weekSentence,
	type CourseSectionView,
	sectionLabel,
	type Sure,
	type Difficulty,
	type SetKey,
	type TodayItem,
	type TodaySets,
	type TodayView,
	type WelcomeData,
} from "@/src/core";

/** The week, said plainly. */
export function weekLine(view: Pick<TodayView, "streak">): string {
	const { current, lastSevenDays, studiedToday } = view.streak;
	const days = `You studied ${lastSevenDays} of the last 7 days.`;
	if (current >= 2) return `${days} That's ${current} days in a row${studiedToday ? "" : ". Study today to keep it going"}.`;
	if (lastSevenDays === 0) return "No study this week yet. One short workout starts a streak.";
	return days;
}

/** "About 45 minutes today." */
export function workoutLine(view: Pick<TodayView, "workout">): string {
	const m = view.workout.minutes;
	if (m === 0) return "Nothing planned yet.";
	return `${readingLeft(m).replace(/^a/, "A")} today.`;
}

const DIFFICULTY_LABEL: Record<Difficulty, string> = { easy: "Easy", medium: "Medium", hard: "Hard" };

function DifficultyChip({ difficulty }: { difficulty: Difficulty | undefined }) {
	if (!difficulty) return null;
	return <span className="rounded-full border border-border bg-card px-2 py-0.5 text-xs font-semibold text-foreground">{DIFFICULTY_LABEL[difficulty]}</span>;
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
			<label className="block text-sm font-semibold">
				Your takeaway (optional)
				<Input className="mt-1.5 h-10 bg-card font-normal" value={text} maxLength={TAKEAWAY_MAX} autoFocus placeholder="One line you want to remember" onChange={(e) => setText(e.target.value)} />
			</label>
			<div className="flex gap-2">
				<Button type="submit" disabled={busy}>Save</Button>
				<Button type="button" variant="ghost" disabled={busy} onClick={onSkip}>Skip</Button>
			</div>
		</form>
	);
}

type SectionAction = (courseId: string, s: CourseSectionView) => void;
type SaveDone = (courseId: string, s: CourseSectionView, takeaway: string) => void;

/** "Set 2 of 3 · Learn": the sets are a real sequence, so they are counted. */
function SetChip({ n, label }: { n: number; label: string }) {
	return (
		<span className="inline-flex items-center gap-2 rounded-full border border-stage-line bg-card px-3 py-1 text-[13px] font-semibold text-[var(--gym-cobalt-text)]">
			<span className="size-1.5 rounded-full bg-primary" aria-hidden="true" />
			Set {n} of 3 · {label}
		</span>
	);
}

const setTitle = "font-display mt-3 text-[28px] font-bold leading-[1.1] sm:text-[32px]";
const setText = "mt-2 max-w-[26rem] text-[15px] text-muted-foreground";

function WarmupSet({ view, busy, onReview }: { view: TodayView; busy: (s: CourseSectionView) => boolean; onReview: SectionAction }) {
	const { warmup, courses } = view.workout;
	if (warmup.items.length === 0) {
		return (
			<>
				<SetChip n={1} label="Warm up" />
				<h2 className={setTitle}>{warmup.done ? "Warm-up done" : view.study.reviews ? "Nothing to review today" : "Reviews are off"}</h2>
				<p className={setText}>
					{!view.study.reviews
						? "You can turn them on in Settings, under Study."
						: warmup.done
							? "Done for today."
							: "Finished sections come back after a day, three days, a week and later."}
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
			<ul className="mt-4 max-w-[26rem] space-y-2">
				{warmup.items.map(({ courseId, section }, i) => (
					<li key={`${courseId}:${section.id}`} className="flex items-center gap-3 rounded-2xl border border-stage-line bg-card py-2 pl-4 pr-2">
						<span className="min-w-0 flex-1">
							<span className="block truncate text-sm font-semibold">Review {sectionName(section)}</span>
							<span className="block truncate text-[13px] text-muted-foreground">{courses[courseId]?.title}</span>
						</span>
						<Button size="sm" variant={i === 0 ? "default" : "secondary"} disabled={busy(section)} onClick={() => onReview(courseId, section)}>
							{busy(section) ? "Starting…" : "Start review"}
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
	view: TodayView;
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
				<p className={setText}>You’ve finished every track you’re on. Add another when you’re ready.</p>
				<Button asChild size="lg" className="mt-5">
					<Link href="/tracks/new">
						<PlusIcon className="size-4" />
						Add a track
					</Link>
				</Button>
			</>
		);
	}
	const problem = main.kind === "problem";
	const isBook = view.workout.courses[main.courseId]?.origin !== "designed";
	const open = main.section.sessions[0];
	return (
		<>
			<SetChip n={2} label={problem ? "Solve" : "Learn"} />
			<h2 className={setTitle}>{problem ? main.section.title : sectionName(main.section)}</h2>
			<p className={`${setText} flex flex-wrap items-center gap-x-2 gap-y-1`}>
				{problem && <DifficultyChip difficulty={main.section.difficulty} />}
				<span>
					{main.courseTitle}. About {main.minutes} {main.minutes === 1 ? "minute" : "minutes"}.
					{main.finishedToday && ` You finished “${main.finishedToday}” today, so this one is a bonus.`}
					{open && !main.finishedToday && (problem ? " You have a session open on it." : " You have a lesson open on it.")}
				</span>
			</p>
			{takeawayFor === main.section.id ? (
				<TakeawayField busy={busy(main.section)} onSave={(t) => onSaveDone(main.courseId, main.section, t)} onSkip={() => onSaveDone(main.courseId, main.section, "")} />
			) : (
				<div className="mt-5 flex flex-wrap items-center gap-x-1.5 gap-y-2">
					{open ? (
						<Button asChild size="xl">
							<Link href={`/chat/${open.id}`} data-testid="today-continue-main">
								{problem ? "Continue" : "Continue lesson"}
								<ArrowRightIcon className="size-4" />
							</Link>
						</Button>
					) : (
						<Button size="xl" data-testid="today-start-main" disabled={busy(main.section)} onClick={() => onStart(main.courseId, main.section)}>
							{busy(main.section) ? "Starting…" : problem ? "Solve with the tutor" : "Start lesson"}
							{!busy(main.section) && <ArrowRightIcon className="size-4" />}
						</Button>
					)}
					{problem && main.section.url && (
						<Button asChild size="xl" variant="ghost">
							<a href={main.section.url} target="_blank" rel="noopener noreferrer">
								Open problem
								<ExternalLinkIcon className="size-3.5" />
							</a>
						</Button>
					)}
					<Button size="xl" variant="ghost" className="text-foreground" disabled={busy(main.section)} onClick={() => onMarkDone(main.courseId, main.section)}>
						{problem ? "Mark as solved" : isBook ? "Mark as read" : "Mark as done"}
					</Button>
				</div>
			)}
			{problem && main.more.length > 0 && (
				<div className="mt-5 max-w-[26rem]">
					<p className="text-sm text-muted-foreground">Then, if you have time:</p>
					<ul className="mt-2 space-y-1.5">
						{main.more.map((p) => (
							<li key={p.id} className="flex items-center gap-2 text-sm">
								{p.url ? (
									<a href={p.url} target="_blank" rel="noopener noreferrer" className="min-w-0 truncate font-semibold hover:text-primary hover:underline">{p.title}</a>
								) : (
									<span className="min-w-0 truncate font-semibold">{p.title}</span>
								)}
								<DifficultyChip difficulty={p.difficulty} />
							</li>
						))}
					</ul>
				</div>
			)}
		</>
	);
}

function PractiseSet({ view, busy, onPractice }: { view: TodayView; busy: (s: CourseSectionView) => boolean; onPractice: SectionAction }) {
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
				{busy(cool.section) ? "Starting…" : cool.done ? "Practise again" : "Start practice"}
				{!busy(cool.section) && <ArrowRightIcon className="size-4" />}
			</Button>
		</>
	);
}

function LogButton({ onLog }: { onLog: () => void }) {
	return (
		<Button variant="secondary" onClick={onLog} data-testid="today-log" className="absolute right-4 top-4 z-20 sm:right-6 sm:top-6">
			<PlusIcon className="size-4" />
			Log learning
		</Button>
	);
}

/** The small line above the title: the date, with a greeting by name once the page is in the browser (so a server's clock never decides morning or evening). */
function DateLine({ view, welcome }: { view: TodayView; welcome?: WelcomeData }) {
	const [hour, setHour] = useState<number | null>(null);
	const [account, setAccount] = useState("");
	useEffect(() => {
		setHour(new Date().getHours());
	}, []);
	const saved = welcome?.name ?? "";
	// Hosted Renfy: the account's name stands in until a name is saved.
	useEffect(() => {
		if (saved || !welcome?.hosted) return;
		let live = true;
		fetch("/hosting-api/me")
			.then((r) => (r.ok ? r.json() : null))
			.then((me: { name?: string } | null) => {
				if (live && me?.name) setAccount(me.name.trim());
			})
			.catch(() => {});
		return () => {
			live = false;
		};
	}, [saved, welcome?.hosted]);
	const name = saved || account;
	return (
		<p data-testid="today-date" className="text-sm font-medium text-muted-foreground">
			{hour === null ? view.dateLabel : greetingLine(name, hour, view.dateLabel)}
		</p>
	);
}

/** The stage a new learner sees: no rack yet, an invitation instead. */
function FirstTrackStage({ view, welcome, onLog }: { view: TodayView; welcome?: WelcomeData; onLog: () => void }) {
	return (
		<section data-testid="today-workout" className="rf-stage rf-lanes">
			<div className="relative grid items-center gap-8 p-7 sm:p-10 lg:grid-cols-[minmax(0,27rem)_minmax(0,1fr)] lg:p-12">
				<div className="relative z-10">
					<DateLine view={view} welcome={welcome} />
					<h1 className="font-display mt-2 pr-36 text-[40px] font-bold leading-[1.02] sm:text-[46px] xl:pr-0">Your daily workout</h1>
					<p className="mt-3 text-base text-muted-foreground">
						Add a track to get your first workout. Renfy finds the material, plans the track, and gives you a short session each day.
					</p>
					<div className="mt-7 flex flex-wrap items-center gap-2">
						<Button asChild size="xl">
							<Link href="/tracks/new">
								<PlusIcon className="size-4" />
								Add a track
							</Link>
						</Button>
						<Button asChild size="xl" variant="ghost">
							<Link href="/tracks/import">Import a list</Link>
						</Button>
					</div>
				</div>
				<div className="relative z-10 flex items-end justify-center gap-1 sm:gap-4" aria-hidden="true">
					<Equipment kind="cards" size={150} className="h-auto w-[26%] max-w-[150px]" />
					<Equipment kind="book" size={220} className="rf-float h-auto w-[40%] max-w-[220px]" />
					<Equipment kind="dumbbell" size={150} className="h-auto w-[26%] max-w-[150px]" />
				</div>
			</div>
			<LogButton onLog={onLog} />
		</section>
	);
}

function WorkoutStage({
	view,
	sets,
	busyId,
	onStart,
	onReview,
	onPractice,
	onMarkDone,
	takeawayFor,
	onSaveDone,
	onLog,
	welcome,
}: {
	view: TodayView;
	sets: TodaySets;
	busyId: string | null;
	onStart: SectionAction;
	onReview: SectionAction;
	onPractice: SectionAction;
	onMarkDone: SectionAction;
	takeawayFor: string | null;
	onSaveDone: SaveDone;
	onLog: () => void;
	welcome?: WelcomeData;
}) {
	const [picked, setPicked] = useState<SetKey | null>(null);
	// A takeaway being written belongs to the main set, whatever was picked.
	const asking = takeawayFor !== null && view.workout.main?.section.id === takeawayFor;
	const selected: SetKey | null = asking ? "main" : picked ?? defaultSet(sets);
	const busy = (s: CourseSectionView) => busyId === s.id;
	return (
		<section data-testid="today-workout" className="rf-stage rf-lanes">
			<div className="relative grid gap-x-4 gap-y-6 p-6 sm:p-8 lg:p-10 xl:grid-cols-[minmax(0,25rem)_minmax(0,1fr)] xl:pr-6">
				<div className="relative z-10 flex min-w-0 flex-col">
					<DateLine view={view} welcome={welcome} />
					<h1 className="font-display mt-2 pr-36 text-[40px] font-bold leading-[1.02] sm:text-[46px] xl:pr-0">Today’s workout</h1>
					<p data-testid="today-workout-line" className="mt-2.5 text-base text-muted-foreground">
						{sets.allDone ? `Done for today. ${streakSentence(view.streak)}` : workoutLine(view)}
					</p>
					<div className="mt-8 xl:mt-auto xl:pt-8">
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
				<WorkoutRack sets={sets.sets} selected={selected} onSelect={setPicked} className="relative z-10 self-end md:max-xl:max-w-md" />
			</div>
			<LogButton onLog={onLog} />
		</section>
	);
}

function ContinueLine({ item }: { item: TodayItem }) {
	const needs = sessionNeeds(item);
	return (
		<Link
			href={`/chat/${item.id}`}
			data-testid="today-continue"
			className="flex items-center gap-3 rounded-2xl border border-border bg-card py-2.5 pl-2.5 pr-4 transition-colors hover:bg-accent"
		>
			<Equipment kind={item.kind === "practice" ? "dumbbell" : "book"} size={52} />
			<span className="min-w-0 flex-1">
				<span className="block truncate text-sm font-semibold">{item.section ? sectionName(item.section) : item.title}</span>
				<span className="block truncate text-[13px] text-muted-foreground" suppressHydrationWarning>
					{needs || timeAgo(item.updatedAt)}
				</span>
			</span>
			<ArrowRightIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
		</Link>
	);
}

/** The last seven days: a kettlebell for each day studied, a ghost for the rest. */
function WeekBells({ view }: { view: TodayView }) {
	return (
		<div data-testid="today-week" className="-mx-1 flex justify-between" aria-label="The last seven days">
			{view.week.map((d) => (
				<span key={d.day} className="flex flex-col items-center" title={d.studied ? `${d.day}: studied` : d.day}>
					<Equipment kind="kettlebell" color="cobalt" ghost={!d.studied} size={46} className={d.isToday && !d.studied ? "rf-float" : ""} />
					<span className={`text-xs ${d.isToday ? "font-bold text-foreground" : "text-muted-foreground"}`}>{d.letter}</span>
					<span className="sr-only">{d.studied ? "studied" : "no study"}</span>
				</span>
			))}
		</div>
	);
}

function CourseList({ view }: { view: TodayView }) {
	return (
		<ul className="-mx-2 space-y-0.5">
			{view.courses.map((c) => {
				const pct = c.total === 0 ? 0 : (c.done / c.total) * 100;
				const gear = trackEquipment(c);
				return (
					<li key={c.id}>
						<Link href={`/tracks/${encodeURIComponent(c.id)}`} className="flex items-center gap-3 rounded-2xl px-2 py-1.5 transition-colors hover:bg-accent">
							<Equipment kind={gear.kind} color={gear.color} size={54} />
							<span className="min-w-0 flex-1">
								<span className="flex items-baseline justify-between gap-3">
									<span className="line-clamp-2 text-sm font-semibold">{c.title}</span>
									<span className="shrink-0 text-[12.5px] tabular-nums text-muted-foreground">{c.done} of {c.total}</span>
								</span>
								<span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-secondary" aria-hidden="true">
									<span className="block h-full rounded-full" style={{ width: `${pct}%`, background: gymVar(gear.color) }} />
								</span>
								<span className="mt-1 block truncate text-[12.5px] text-muted-foreground">
									{c.total > 0 && c.done >= c.total ? "Finished" : c.nextTitle ? `Next: ${c.nextTitle}` : "Nothing planned yet"}
								</span>
							</span>
						</Link>
					</li>
				);
			})}
		</ul>
	);
}

function RecentList({ items }: { items: readonly TodayItem[] }) {
	if (items.length === 0) return <p className="text-sm text-muted-foreground">Your earlier sessions will show up here.</p>;
	return (
		<ul className="-mx-2">
			{items.map((s) => (
				<li key={s.id}>
					<Link href={`/chat/${s.id}`} className="flex items-center gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-accent">
						<span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-secondary text-muted-foreground">
							{s.kind === "practice" ? <DumbbellIcon className="size-4" /> : <BookOpenIcon className="size-4" />}
						</span>
						<span className="min-w-0 flex-1">
							<span className="block truncate text-sm font-medium">{s.section ? sectionName(s.section) : s.title}</span>
							<span className="block truncate text-xs text-muted-foreground" suppressHydrationWarning>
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

const sectionTitle = "font-display text-[19px] font-bold leading-tight";

/** A quiet way into Recall when takeaways are due: no tutor, about two minutes. */
function RecallEntry({ due }: { due: number }) {
	return (
		<Link
			href="/recall"
			data-testid="today-recall"
			className="group mx-1 flex items-center justify-between gap-4 rounded-xl border border-border bg-card px-5 py-3.5 outline-none transition-colors hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 max-md:min-h-12"
		>
			<span className="min-w-0 text-[15px]">{recallLine(due)}</span>
			<span className="inline-flex shrink-0 items-center gap-1.5 text-[13.5px] font-semibold text-[var(--gym-cobalt-text)] group-hover:underline">
				Recall
				<ArrowRightIcon className="size-4" aria-hidden="true" />
			</span>
		</Link>
	);
}

/** The page body: pure props in, markup out (the render-test seam). */
export function TodayBody({
	view,
	busyId,
	error,
	onStart,
	onReview,
	onPractice,
	onMarkDone,
	takeawayFor = null,
	onSaveDone = () => {},
	onLog = () => {},
	welcome,
	budget = null,
}: {
	view: TodayView;
	/** Hosted only: this month's tutoring. */
	budget?: PublicBudget | null;
	busyId: string | null;
	error: string | null;
	onStart: SectionAction;
	onReview: SectionAction;
	onPractice: SectionAction;
	onMarkDone: SectionAction;
	/** The section whose "done" is waiting for an optional takeaway. */
	takeawayFor?: string | null;
	onSaveDone?: SaveDone;
	onLog?: () => void;
	/** The learner's name, whether hosted, and the ready-made shelf: the greeting and the welcome use them. */
	welcome?: WelcomeData;
}) {
	const sets = todaySets(view);
	const mainSessionId = view.workout.main?.section.sessions[0]?.id;
	const pickUp = view.continueSession && view.continueSession.id !== mainSessionId ? view.continueSession : null;
	const goalPct = view.goalMinutes === 0 ? 0 : Math.min(100, (view.weekMinutes / view.goalMinutes) * 100);
	return (
		<div className="rf-page space-y-9">
			{sets.sets.length === 0 ? (
				welcome ? <WelcomeFlow data={welcome} skipHello /> : <FirstTrackStage view={view} onLog={onLog} />
			) : (
				<WorkoutStage
					view={view}
					sets={sets}
					busyId={busyId}
					onStart={onStart}
					onReview={onReview}
					onPractice={onPractice}
					onMarkDone={onMarkDone}
					takeawayFor={takeawayFor}
					onSaveDone={onSaveDone}
					onLog={onLog}
					welcome={welcome}
				/>
			)}
			{error && <StartError message={error} />}
			{view.recallDue ? <RecallEntry due={view.recallDue} /> : null}

			<div className="grid gap-x-10 gap-y-9 px-1 md:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)_minmax(0,1fr)]">
				<section aria-label="This week">
					<h2 className={sectionTitle}>This week</h2>
					<div className="mt-3">
						<WeekBells view={view} />
					</div>
					<p data-testid="today-goal-line" className="mt-4 text-sm font-medium">{weekSentence({ days: view.streak.lastSevenDays, minutes: view.weekMinutes, goalHours: view.goalMinutes / 60 })}</p>
					<span data-testid="today-goal-bar" className="mt-2 block h-2 overflow-hidden rounded-full bg-secondary" aria-hidden="true">
						<span className="block h-full rounded-full bg-primary" style={{ width: `${goalPct}%` }} />
					</span>
					<p data-testid="today-week-line" className="mt-3 text-[13.5px] text-muted-foreground">{weekLine(view)}</p>
					<TutoringMeter budget={budget} />
				</section>

				<section aria-label="Your tracks" data-testid="today-courses">
					<div className="flex items-baseline justify-between gap-2">
						<h2 className={sectionTitle}>Your tracks</h2>
						<Link href="/tracks" className="max-md:-mx-2 max-md:inline-flex max-md:min-h-10 max-md:items-center max-md:px-2 text-[13px] font-semibold text-[var(--gym-cobalt-text)] hover:underline">All tracks</Link>
					</div>
					<div className="mt-3">
						{view.courses.length > 0 ? <CourseList view={view} /> : <p className="text-sm text-muted-foreground">None yet. Add one and it shows up here.</p>}
					</div>
				</section>

				<section aria-label="Recent sessions" data-testid="today-recent" className="md:col-span-2 lg:col-span-1">
					<h2 className={sectionTitle}>{pickUp ? "Pick up where you left off" : "Recent"}</h2>
					<div className="mt-3 space-y-2">
						{pickUp && <ContinueLine item={pickUp} />}
						<RecentList items={view.recent} />
					</div>
				</section>
			</div>
		</div>
	);
}

export function TodayPage({ initial, welcome }: { initial: TodayView; welcome?: WelcomeData }) {
	const router = useRouter();
	const budget = useBudget();
	const [busyId, setBusyId] = useState<string | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [takeawayFor, setTakeawayFor] = useState<string | null>(null);
	const [logOpen, setLogOpen] = useState(false);

	/** A review waits here while the learner says how sure they are. */
	const [sureFor, setSureFor] = useState<{ courseId: string; section: CourseSectionView } | null>(null);

	const launch = async (courseId: string, s: CourseSectionView, start: (course: CourseRef, s: CourseSectionView) => Promise<string>) => {
		const course = initial.workout.courses[courseId];
		if (!course) return;
		setBusyId(s.id);
		setError(null);
		try {
			router.push(await start(course, s));
		} catch (err) {
			setError(err instanceof Error ? err.message : START_FAILURE);
			setBusyId(null);
		}
	};

	// Marking done first asks for an optional takeaway; Save or Skip then ticks it.
	const saveDone = async (courseId: string, s: CourseSectionView, takeaway: string) => {
		setBusyId(s.id);
		setError(null);
		try {
			const res = await fetch(`/api/courses/${encodeURIComponent(courseId)}`, {
				method: "PUT",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ sectionId: s.id, done: true, ...(takeaway ? { takeaway } : {}) }),
			});
			if (!res.ok) throw new Error();
			setTakeawayFor(null);
			router.refresh();
		} catch {
			setError("That tick wasn’t saved. Try again.");
		} finally {
			setBusyId(null);
		}
	};

	return (
		<div className="flex h-dvh flex-col">
			<TopBar>
				<span className="text-sm font-semibold">Today</span>
			</TopBar>
			<main className="min-h-0 flex-1 overflow-y-auto">
				<div className="mx-auto max-w-[72rem] px-4 pb-12 sm:px-6">
					<TodayBody
						view={initial}
						budget={budget}
						busyId={busyId}
						error={error}
						onStart={(courseId, s) => void launch(courseId, s, startCourseLesson)}
						onReview={(courseId, s) => setSureFor({ courseId, section: s })}
						onPractice={(courseId, s) => void launch(courseId, s, startCoursePractice)}
						onMarkDone={(_courseId, s) => setTakeawayFor(s.id)}
						takeawayFor={takeawayFor}
						onSaveDone={(courseId, s, takeaway) => void saveDone(courseId, s, takeaway)}
						onLog={() => setLogOpen(true)}
						welcome={welcome}
					/>
				</div>
			</main>
			{sureFor && (
				<SureAsk
					title={sectionLabel(sureFor.section)}
					onCancel={() => setSureFor(null)}
					onPick={(sure) => {
						const ask = sureFor;
						setSureFor(null);
						void launch(ask.courseId, ask.section, (c, s) => startCourseReview(c, s, fetch, sure));
					}}
				/>
			)}
			<LogDialog open={logOpen} onClose={() => setLogOpen(false)} onSaved={() => router.refresh()} />
		</div>
	);
}
