"use client";

/**
 * TODAY (Renfy) — the page a learner opens to: the day's workout across
 * every course (warm up with reviews, learn the next section, practise), the
 * session they were in the middle of, their courses, the week so far, and
 * recent sessions. The three workout steps are a real sequence, so they are
 * numbered; a step done today shows a tick instead of its number.
 */
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BookOpenIcon, CheckIcon, DumbbellIcon, PlusIcon } from "lucide-react";
import { TopBar } from "@/components/top-bar";
import { Button } from "@/components/ui/button";
import { readingLeft, sectionName } from "@/components/course-view";
import { START_FAILURE, startCourseLesson, startCoursePractice, startCourseReview } from "@/components/course-actions";
import { timeAgo } from "@/components/sidebar";
import { sessionNeeds, type CourseSectionView, type TodayItem, type TodayView } from "@/src/core";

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

function Panel({ className = "", children, ...rest }: React.HTMLAttributes<HTMLElement>) {
	return (
		<section {...rest} className={`rounded-2xl border border-border bg-card p-6 ${className}`}>
			{children}
		</section>
	);
}

/** One numbered step of the workout; a tick replaces the number once done today. */
function Step({ n, done, title, children, testid }: { n: number; done: boolean; title: string; children: React.ReactNode; testid: string }) {
	return (
		<li data-testid={testid} className="flex gap-4 py-5 first:pt-0 last:pb-0">
			<span
				aria-label={done ? `Step ${n}, done today` : `Step ${n}`}
				className={`flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold tabular-nums ${
					done ? "bg-primary text-primary-foreground" : "bg-secondary text-secondary-foreground"
				}`}
			>
				{done ? <CheckIcon className="size-4" strokeWidth={3} /> : n}
			</span>
			<div className="min-w-0 flex-1">
				<h3 className="text-[15px] font-semibold">{title}</h3>
				{children}
			</div>
		</li>
	);
}

type SectionAction = (courseId: string, s: CourseSectionView) => void;

function WorkoutPanel({
	view,
	busyId,
	onStart,
	onReview,
	onPractice,
	onMarkDone,
}: {
	view: TodayView;
	busyId: string | null;
	onStart: SectionAction;
	onReview: SectionAction;
	onPractice: SectionAction;
	onMarkDone: SectionAction;
}) {
	const { workout } = view;
	if (view.courses.length === 0) {
		return (
			<Panel data-testid="today-workout" className="p-7 shadow-lh">
				<h2 className="font-title text-[28px]">Your daily workout</h2>
				<p className="mt-2 text-[15px] text-muted-foreground">
					Add a course to get your first workout. Renfy finds the material, plans the course, and gives you a short session each day.
				</p>
				<Button asChild size="lg" className="mt-6">
					<Link href="/courses/new">
						<PlusIcon className="size-4" />
						Add a course
					</Link>
				</Button>
			</Panel>
		);
	}
	const busy = (s: CourseSectionView) => busyId === s.id;
	const main = workout.main;
	const cool = workout.cooldown;
	const isBook = (courseId: string) => workout.courses[courseId]?.origin !== "designed";
	return (
		<Panel data-testid="today-workout" className="p-7 shadow-lh">
			<div className="flex flex-wrap items-baseline justify-between gap-2">
				<h2 className="font-title text-[28px]">Your workout</h2>
				<p className="text-sm text-muted-foreground">{workoutLine(view)}</p>
			</div>
			<ol className="mt-6 divide-y divide-border">
				<Step n={1} done={workout.warmup.done && workout.warmup.items.length === 0} title="Warm up: recall" testid="workout-warmup">
					{workout.warmup.items.length > 0 ? (
						<>
							<p className="mt-1 text-sm text-muted-foreground">
								Bring back what you finished before it fades.
								{workout.warmup.more > 0 && ` ${workout.warmup.more} more can wait for another day.`}
							</p>
							<ul className="mt-3 space-y-2">
								{workout.warmup.items.map(({ courseId, section }) => (
									<li key={`${courseId}:${section.id}`} className="flex items-center gap-3">
										<span className="min-w-0 flex-1">
											<span className="block truncate text-sm font-medium">Review {sectionName(section)}</span>
											<span className="block truncate text-[13px] text-muted-foreground">{workout.courses[courseId]?.title}</span>
										</span>
										<Button size="sm" variant="secondary" disabled={busy(section)} onClick={() => onReview(courseId, section)}>
											{busy(section) ? "Starting…" : "Start review"}
										</Button>
									</li>
								))}
							</ul>
						</>
					) : (
						<p className="mt-1 text-sm text-muted-foreground">
							{!view.study.reviews
								? "Reviews are off. You can turn them on in Settings, under Study."
								: workout.warmup.done
									? "Done for today."
									: "Nothing to review today. Finished sections come back after a day, three days, a week and later."}
						</p>
					)}
				</Step>

				<Step n={2} done={main?.done ?? false} title={main ? `Learn: ${sectionName(main.section)}` : "Learn something new"} testid="workout-main">
					{main ? (
						<>
							<p className="mt-1 text-sm text-muted-foreground">
								{main.courseTitle}. About {main.minutes} {main.minutes === 1 ? "minute" : "minutes"}.
								{main.finishedToday && ` You finished “${main.finishedToday}” today, so this one is a bonus.`}
								{main.section.sessions.length > 0 && !main.finishedToday && " You have a lesson open on it."}
							</p>
							<div className="mt-3 flex flex-wrap gap-2">
								{main.section.sessions[0] ? (
									<Button asChild size="sm">
										<Link href={`/chat/${main.section.sessions[0].id}`} data-testid="today-continue-main">Continue lesson</Link>
									</Button>
								) : (
									<Button size="sm" data-testid="today-start-main" disabled={busy(main.section)} onClick={() => onStart(main.courseId, main.section)}>
										{busy(main.section) ? "Starting…" : "Start lesson"}
									</Button>
								)}
								<Button size="sm" variant="ghost" disabled={busy(main.section)} onClick={() => onMarkDone(main.courseId, main.section)}>
									{isBook(main.courseId) ? "Mark as read" : "Mark as done"}
								</Button>
							</div>
						</>
					) : (
						<p className="mt-1 text-sm text-muted-foreground">You’ve finished every course you’re taking. Add another when you’re ready.</p>
					)}
				</Step>

				<Step n={3} done={cool?.done ?? false} title="Practise" testid="workout-cooldown">
					{cool ? (
						<>
							<p className="mt-1 text-sm text-muted-foreground">
								Three problems on {sectionName(cool.section)}, about {cool.minutes} minutes. Thinking it through is what makes it stick.
							</p>
							<div className="mt-3">
								<Button size="sm" variant="secondary" disabled={busy(cool.section)} onClick={() => onPractice(cool.courseId, cool.section)}>
									{busy(cool.section) ? "Starting…" : cool.done ? "Practise again" : "Start practice"}
								</Button>
							</div>
						</>
					) : (
						<p className="mt-1 text-sm text-muted-foreground">After your first lesson, Renfy gives you problems on it here.</p>
					)}
				</Step>
			</ol>
		</Panel>
	);
}

function ContinueLine({ item }: { item: TodayItem }) {
	const needs = sessionNeeds(item);
	return (
		<Link
			href={`/chat/${item.id}`}
			data-testid="today-continue"
			className="flex items-center gap-3 rounded-2xl border border-border bg-card px-5 py-4 transition-colors hover:bg-accent"
		>
			<span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-secondary text-secondary-foreground">
				{item.kind === "practice" ? <DumbbellIcon className="size-4" /> : <BookOpenIcon className="size-4" />}
			</span>
			<span className="min-w-0 flex-1">
				<span className="block text-[13px] text-muted-foreground">Pick up where you left off</span>
				<span className="block truncate text-sm font-medium">{item.section ? sectionName(item.section) : item.title}</span>
			</span>
			<span className="hidden shrink-0 text-[13px] text-muted-foreground sm:inline" suppressHydrationWarning>
				{needs || timeAgo(item.updatedAt)}
			</span>
		</Link>
	);
}

function WeekDots({ view }: { view: TodayView }) {
	return (
		<div data-testid="today-week" className="flex justify-between" aria-label="The last seven days">
			{view.week.map((d) => (
				<span key={d.day} className="flex flex-col items-center gap-1.5">
					<span
						title={d.studied ? `${d.day}: studied` : d.day}
						className={`size-8 rounded-full ${d.studied ? "bg-primary" : "bg-border"} ${d.isToday ? "ring-2 ring-primary/40 ring-offset-2 ring-offset-card" : ""}`}
					/>
					<span className={`text-xs ${d.isToday ? "font-semibold text-foreground" : "text-muted-foreground"}`}>{d.letter}</span>
				</span>
			))}
		</div>
	);
}

function CourseList({ view }: { view: TodayView }) {
	return (
		<ul className="-mx-2">
			{view.courses.map((c) => {
				const pct = c.total === 0 ? 0 : (c.done / c.total) * 100;
				return (
					<li key={c.id}>
						<Link href={`/courses/${encodeURIComponent(c.id)}`} className="block rounded-lg px-2 py-2 transition-colors hover:bg-accent">
							<span className="flex items-baseline justify-between gap-3">
								<span className="truncate text-sm font-medium">{c.title}</span>
								<span className="shrink-0 text-[12px] tabular-nums text-muted-foreground">{c.done} of {c.total}</span>
							</span>
							<span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-border" aria-hidden="true">
								<span className="block h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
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
					<Link href={`/chat/${s.id}`} className="flex items-center gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-accent">
						<span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-secondary text-secondary-foreground">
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

/** The page body: pure props in, markup out (the render-test seam). */
export function TodayBody({
	view,
	busyId,
	error,
	onStart,
	onReview,
	onPractice,
	onMarkDone,
}: {
	view: TodayView;
	busyId: string | null;
	error: string | null;
	onStart: SectionAction;
	onReview: SectionAction;
	onPractice: SectionAction;
	onMarkDone: SectionAction;
}) {
	const mainSessionId = view.workout.main?.section.sessions[0]?.id;
	const pickUp = view.continueSession && view.continueSession.id !== mainSessionId ? view.continueSession : null;
	return (
		<div className="space-y-6">
			<header>
				<p className="text-sm text-muted-foreground">{view.dateLabel}</p>
				<h1 className="mt-1 font-title text-[34px]">Today</h1>
			</header>

			{pickUp && <ContinueLine item={pickUp} />}

			<WorkoutPanel view={view} busyId={busyId} onStart={onStart} onReview={onReview} onPractice={onPractice} onMarkDone={onMarkDone} />
			{error && <p role="alert" className="text-sm text-destructive">{error}</p>}

			<div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
				<Panel aria-label="Your courses" data-testid="today-courses">
					<div className="flex items-baseline justify-between gap-2">
						<h2 className="text-base font-semibold">Your courses</h2>
						<Link href="/courses" className="text-sm font-medium text-primary hover:underline">All courses</Link>
					</div>
					<div className="mt-3">
						{view.courses.length > 0 ? (
							<CourseList view={view} />
						) : (
							<p className="text-sm text-muted-foreground">None yet. Add one and it shows up here.</p>
						)}
					</div>
				</Panel>

				<Panel aria-label="This week">
					<h2 className="text-base font-semibold">This week</h2>
					<div className="mt-4">
						<WeekDots view={view} />
					</div>
					<p data-testid="today-week-line" className="mt-4 text-sm text-muted-foreground">{weekLine(view)}</p>
				</Panel>
			</div>

			<Panel aria-label="Recent sessions" data-testid="today-recent">
				<h2 className="text-base font-semibold">Recent</h2>
				<div className="mt-3">
					<RecentList items={view.recent} />
				</div>
			</Panel>
		</div>
	);
}

export function TodayPage({ initial }: { initial: TodayView }) {
	const router = useRouter();
	const [busyId, setBusyId] = useState<string | null>(null);
	const [error, setError] = useState<string | null>(null);

	const launch = async (courseId: string, s: CourseSectionView, start: typeof startCourseLesson) => {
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

	const markDone = async (courseId: string, s: CourseSectionView) => {
		setBusyId(s.id);
		setError(null);
		try {
			const res = await fetch(`/api/courses/${encodeURIComponent(courseId)}`, {
				method: "PUT",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ sectionId: s.id, done: true }),
			});
			if (!res.ok) throw new Error();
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
				<span className="text-sm font-medium text-muted-foreground">Today</span>
			</TopBar>
			<main className="min-h-0 flex-1 overflow-y-auto">
				<div className="mx-auto max-w-[56rem] px-6 py-10 md:px-10">
					<TodayBody
						view={initial}
						busyId={busyId}
						error={error}
						onStart={(courseId, s) => void launch(courseId, s, startCourseLesson)}
						onReview={(courseId, s) => void launch(courseId, s, startCourseReview)}
						onPractice={(courseId, s) => void launch(courseId, s, startCoursePractice)}
						onMarkDone={(courseId, s) => void markDone(courseId, s)}
					/>
				</div>
			</main>
		</div>
	);
}
