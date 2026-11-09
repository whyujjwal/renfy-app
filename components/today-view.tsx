"use client";

/**
 * TODAY (Renfy blue, learning fork) — the page a learner opens to: the next
 * step with one blue action, what's due for review, the week so far, where
 * they are in the book, and recent sessions.
 */
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BookOpenIcon, DumbbellIcon } from "lucide-react";
import { TopBar } from "@/components/top-bar";
import { Button } from "@/components/ui/button";
import { BookStrip } from "@/components/book-strip";
import { ReviewList, readingLeft, sectionContext, sectionName } from "@/components/course-view";
import { START_FAILURE, startCourseLesson, startCourseReview } from "@/components/course-actions";
import { timeAgo } from "@/components/sidebar";
import { sessionNeeds, type CourseSectionView, type TodayItem, type TodayView } from "@/src/core";

/** The week, said plainly. */
export function weekLine(view: Pick<TodayView, "streak">): string {
	const { current, lastSevenDays, studiedToday } = view.streak;
	const days = `You studied ${lastSevenDays} of the last 7 days.`;
	if (current >= 2) return `${days} That's ${current} days in a row${studiedToday ? "" : ". Study today to keep it going"}.`;
	if (lastSevenDays === 0) return "No study this week yet. One short lesson starts a streak.";
	return days;
}

interface NextStep {
	context: string;
	title: string;
	detail: string;
	session: TodayItem | null;
	section: CourseSectionView | null;
}

/** What to do next: the session in progress, or the next section of the book. */
export function nextStep(view: TodayView): NextStep | null {
	const s = view.continueSession;
	if (s) {
		const detail = sessionNeeds(s) || `You last worked on this ${timeAgo(s.updatedAt)}.`;
		if (s.section) {
			return { context: "Pick up where you left off in Dive into Deep Learning", title: sectionName(s.section), detail, session: s, section: s.section };
		}
		return { context: "Pick up where you left off", title: s.title, detail, session: s, section: null };
	}
	const next = view.course.available ? view.course.next : null;
	if (!next) return null;
	return { context: "Next in Dive into Deep Learning", title: sectionName(next), detail: sectionContext(next), session: null, section: next };
}

function Panel({ className = "", children, ...rest }: React.HTMLAttributes<HTMLElement>) {
	return (
		<section {...rest} className={`rounded-2xl border border-border bg-card p-6 ${className}`}>
			{children}
		</section>
	);
}

function NextCard({
	view,
	busyId,
	onStart,
	onMarkRead,
}: {
	view: TodayView;
	busyId: string | null;
	onStart: (s: CourseSectionView) => void;
	onMarkRead: (s: CourseSectionView) => void;
}) {
	const step = nextStep(view);
	if (!step) {
		return (
			<Panel data-testid="today-next" className="shadow-lh">
				<h2 className="font-title text-[28px]">You’re all caught up</h2>
				<p className="mt-2 text-sm text-muted-foreground">Nothing is waiting. Start a new lesson from the sidebar.</p>
			</Panel>
		);
	}
	return (
		<Panel data-testid="today-next" className="p-7 shadow-lh">
			<p className="text-sm text-muted-foreground">{step.context}</p>
			<h2 className="mt-1.5 line-clamp-2 font-title text-[30px] md:text-[34px]">{step.title}</h2>
			<p className="mt-2 text-[15px] text-muted-foreground" suppressHydrationWarning>{step.detail}</p>
			<div className="mt-6 flex flex-wrap items-center gap-2">
				{step.session ? (
					<Button size="lg" asChild>
						<Link href={`/chat/${step.session.id}`} data-testid="today-continue-open">
							{step.session.kind === "practice" ? "Continue practice" : "Continue lesson"}
						</Link>
					</Button>
				) : step.section ? (
					<Button size="lg" data-testid="today-start-next" disabled={busyId === step.section.id} onClick={() => onStart(step.section!)}>
						{busyId === step.section.id ? "Starting…" : "Start lesson"}
					</Button>
				) : null}
				{step.section && !step.section.done && (
					<Button size="lg" variant="secondary" disabled={busyId === step.section.id} onClick={() => onMarkRead(step.section!)}>
						Mark as read
					</Button>
				)}
			</div>
		</Panel>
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
							<span className="block text-xs text-muted-foreground" suppressHydrationWarning>
								{s.kind === "practice" ? "Practice" : "Lesson"}, {timeAgo(s.updatedAt)}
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
	onMarkRead,
}: {
	view: TodayView;
	busyId: string | null;
	error: string | null;
	onStart: (s: CourseSectionView) => void;
	onReview: (s: CourseSectionView) => void;
	onMarkRead: (s: CourseSectionView) => void;
}) {
	const course = view.course;
	const pct = course.total === 0 ? 0 : (course.done / course.total) * 100;
	return (
		<div className="space-y-6">
			<header>
				<p className="text-sm text-muted-foreground">{view.dateLabel}</p>
				<h1 className="mt-1 font-title text-[34px]">Today</h1>
			</header>

			<NextCard view={view} busyId={busyId} onStart={onStart} onMarkRead={onMarkRead} />
			{error && <p role="alert" className="text-sm text-destructive">{error}</p>}

			<div className="grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
				<Panel aria-label="Due today" data-testid="today-reviews">
					<h2 className="text-base font-semibold">Due today</h2>
					{course.available && course.dueReviews.length > 0 ? (
						<>
							<p className="mt-1 text-sm text-muted-foreground">Short practice on sections you finished, so they stick.</p>
							<div className="mt-4">
								<ReviewList sections={course.dueReviews.slice(0, 5)} today={view.today} busyId={busyId} onReview={onReview} />
							</div>
						</>
					) : (
						<p className="mt-1 text-sm text-muted-foreground">
							No reviews today. Finished sections come back a day, three days and a week later.
						</p>
					)}
				</Panel>

				<Panel aria-label="This week">
					<h2 className="text-base font-semibold">This week</h2>
					<div className="mt-4">
						<WeekDots view={view} />
					</div>
					<p data-testid="today-week-line" className="mt-4 text-sm text-muted-foreground">{weekLine(view)}</p>
				</Panel>
			</div>

			{course.available && (
				<Panel aria-label="The book" data-testid="today-book">
					<div className="flex flex-wrap items-baseline justify-between gap-2">
						<h2 className="text-base font-semibold">Dive into Deep Learning</h2>
						<Link href={`/courses/${encodeURIComponent(course.id)}`} className="text-sm font-medium text-primary hover:underline">Open course</Link>
					</div>
					<p className="mt-1 text-sm text-muted-foreground">
						{course.done} of {course.total} sections read.{" "}
						{course.done < course.total && `${readingLeft(course.minutesLeft).replace(/^a/, "A")} of reading to go.`}
					</p>
					<div className="mt-4 h-2 overflow-hidden rounded-full bg-border" aria-hidden="true">
						<div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
					</div>
					<div className="mt-5">
						<BookStrip chapters={course.chapters} nextId={course.next?.id ?? null} />
					</div>
				</Panel>
			)}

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

	const launch = async (s: CourseSectionView, start: typeof startCourseLesson) => {
		setBusyId(s.id);
		setError(null);
		try {
			router.push(await start(initial.course, s));
		} catch (err) {
			setError(err instanceof Error ? err.message : START_FAILURE);
			setBusyId(null);
		}
	};

	const markRead = async (s: CourseSectionView) => {
		setBusyId(s.id);
		setError(null);
		try {
			const res = await fetch(`/api/courses/${encodeURIComponent(initial.course.id)}`, {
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
						onStart={(s) => void launch(s, startCourseLesson)}
						onReview={(s) => void launch(s, startCourseReview)}
						onMarkRead={(s) => void markRead(s)}
					/>
				</div>
			</main>
		</div>
	);
}
