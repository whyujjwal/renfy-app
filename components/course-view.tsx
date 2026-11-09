"use client";

/**
 * THE D2L COURSE PAGE (personal "learning" branch, Renfy blue): "Dive into
 * Deep Learning" inside the app. The book's title and progress, the next
 * step with one blue action, finished sections due for review, then every
 * chapter as a card with its sections, ticks and lessons. Ticks are the
 * learner's call; nothing ticks itself.
 */
import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckIcon, ExternalLinkIcon } from "lucide-react";
import { TopBar } from "@/components/top-bar";
import { Button } from "@/components/ui/button";
import { BookStrip } from "@/components/book-strip";
import { START_FAILURE, startCourseLesson, startCourseReview } from "@/components/course-actions";
import { relativeDay, sectionLabel, type CourseSectionView, type CourseView } from "@/src/core";

export const COURSE_AUTHORS = "Aston Zhang, Zachary C. Lipton, Mu Li and Alexander J. Smola";

/** "about 30 hours" / "about 35 minutes" of reading. */
export function readingLeft(minutes: number): string {
	if (minutes < 60) return `about ${minutes} ${minutes === 1 ? "minute" : "minutes"}`;
	const hours = Math.round(minutes / 60);
	return `about ${hours} ${hours === 1 ? "hour" : "hours"}`;
}

/** A section's name in a sentence: "Chapter 1, Introduction" or "2.1 Data Manipulation". */
export function sectionName(s: Pick<CourseSectionView, "id" | "chapter" | "title" | "isIntro">): string {
	if (s.chapter === 0) return s.title;
	return s.isIntro ? `Chapter ${s.chapter}, ${s.title}` : `${s.id} ${s.title}`;
}

/** Where a section sits in the book, plus its reading time, as a sentence. */
export function sectionContext(s: Pick<CourseSectionView, "chapter" | "chapterTitle" | "isIntro" | "minutes">): string {
	const where = s.chapter === 0
		? "Front matter, before chapter 1."
		: s.isIntro
			? `The opening of chapter ${s.chapter}.`
			: `Part of chapter ${s.chapter}, ${s.chapterTitle}.`;
	return `${where} About ${s.minutes} ${s.minutes === 1 ? "minute" : "minutes"} of reading.`;
}

/** The review line: "Due 3 days ago. Review 1 of 6." */
export function reviewLine(s: CourseSectionView, today: string): string {
	const r = s.review;
	if (!r) return "";
	const when = r.dueOn ? `Due ${relativeDay(r.dueOn, today)}. ` : "";
	return `${when}Review ${r.completed + 1} of ${r.total}.`;
}

function DoneBox({ section, busy, onToggle }: { section: CourseSectionView; busy: boolean; onToggle: () => void }) {
	return (
		<button
			type="button"
			role="checkbox"
			aria-checked={section.done}
			aria-label={`${sectionLabel(section)}: ${section.done ? "read" : "not read yet"}`}
			disabled={busy}
			onClick={onToggle}
			className={`flex size-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors disabled:opacity-50 ${
				section.done ? "border-primary bg-primary text-primary-foreground" : "border-input hover:border-primary"
			}`}
		>
			{section.done && <CheckIcon className="size-3" strokeWidth={3} />}
		</button>
	);
}

/** Finished sections due for review, most overdue first. */
export function ReviewList({
	sections,
	today,
	busyId,
	onReview,
}: {
	sections: readonly CourseSectionView[];
	today: string;
	busyId: string | null;
	onReview: (s: CourseSectionView) => void;
}) {
	return (
		<ul className="divide-y divide-border">
			{sections.map((s) => (
				<li key={s.id} data-testid={`review-${s.id}`} className="flex items-center gap-4 py-3 first:pt-0 last:pb-0">
					<span className="min-w-0 flex-1">
						<span className="block truncate text-sm font-medium">Review {sectionLabel(s)}</span>
						<span className="block text-[13px] text-muted-foreground" suppressHydrationWarning>{reviewLine(s, today)}</span>
					</span>
					<Button size="sm" variant="secondary" disabled={busyId === s.id} onClick={() => onReview(s)}>
						{busyId === s.id ? "Starting…" : "Start review"}
					</Button>
				</li>
			))}
		</ul>
	);
}

/** The course body: pure props in, markup out (the render-test seam). */
export function CourseBody({
	view,
	today,
	busyId,
	error,
	onToggle,
	onStart,
	onOpen,
	onReview,
}: {
	view: CourseView;
	today: string;
	busyId: string | null;
	error: string | null;
	onToggle: (s: CourseSectionView) => void;
	onStart: (s: CourseSectionView) => void;
	onOpen: (s: CourseSectionView) => void;
	onReview: (s: CourseSectionView) => void;
}) {
	if (!view.available) {
		return (
			<div data-testid="course-unavailable" className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">
				<p className="text-base font-semibold text-foreground">The book’s contents aren’t available</p>
				<p className="mt-1">{view.error}</p>
			</div>
		);
	}
	const next = view.next;
	const nextChapter = next?.chapter;
	const pct = view.total === 0 ? 0 : (view.done / view.total) * 100;
	return (
		<div className="space-y-6">
			<header className="space-y-1">
				<h1 className="font-title text-[34px]">{view.title}</h1>
				<p className="text-sm text-muted-foreground">{COURSE_AUTHORS}</p>
			</header>

			<section aria-label="Progress" className="rounded-2xl border border-border bg-card p-6">
				<div className="flex items-baseline justify-between gap-4">
					<p data-testid="course-progress" className="text-sm font-medium">
						{view.done} of {view.total} sections read
					</p>
					<p className="text-sm text-muted-foreground">
						{view.done === view.total ? "Every section read" : `${readingLeft(view.minutesLeft).replace(/^a/, "A")} of reading to go`}
					</p>
				</div>
				<div className="mt-3 h-2 overflow-hidden rounded-full bg-border" aria-hidden="true">
					<div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
				</div>
				<div className="mt-5">
					<BookStrip chapters={view.chapters} nextId={next?.id ?? null} />
				</div>
			</section>

			<section data-testid="course-next" aria-label="Next in the book" className="rounded-2xl border border-border bg-card p-6 shadow-lh">
				{next ? (
					<>
						<p className="text-sm text-muted-foreground">Next in the book</p>
						<h2 className="mt-1 font-title text-[26px]">{sectionName(next)}</h2>
						<p className="mt-2 text-sm text-muted-foreground">
							{sectionContext(next)}
							{next.sessions.length > 0 ? " You have a lesson open on it." : ""}
						</p>
						<div className="mt-5 flex flex-wrap items-center gap-2">
							{next.sessions.length > 0 ? (
								<Button data-testid="course-continue" onClick={() => onOpen(next)}>
									Continue lesson
								</Button>
							) : (
								<Button data-testid="course-start" disabled={busyId === next.id} onClick={() => onStart(next)}>
									{busyId === next.id ? "Starting…" : "Start lesson"}
								</Button>
							)}
							{next.sessions.length > 0 && (
								<Button variant="secondary" disabled={busyId === next.id} onClick={() => onStart(next)}>
									{busyId === next.id ? "Starting…" : "Start a new lesson"}
								</Button>
							)}
							<Button variant="ghost" disabled={busyId === next.id} onClick={() => onToggle(next)}>
								Mark as read
							</Button>
						</div>
					</>
				) : (
					<h2 className="font-title text-[26px]">You’ve read the whole book.</h2>
				)}
				{error && <p role="alert" className="mt-4 text-sm text-destructive">{error}</p>}
			</section>

			{view.dueReviews.length > 0 && (
				<section aria-label="Due for review" className="rounded-2xl border border-border bg-card p-6">
					<h2 className="text-base font-semibold">Due for review</h2>
					<p className="mt-1 text-sm text-muted-foreground">
						A short practice session brings a finished section back before it fades.
					</p>
					<div className="mt-4">
						<ReviewList sections={view.dueReviews} today={today} busyId={busyId} onReview={onReview} />
					</div>
				</section>
			)}

			<section aria-label="Chapters" className="space-y-3 pt-2">
				<h2 className="text-base font-semibold">Chapters</h2>
				{view.chapters.map((ch) => (
					<details key={ch.chapter} open={ch.chapter === nextChapter} className="group overflow-hidden rounded-2xl border border-border bg-card">
						<summary className="flex cursor-pointer list-none items-center gap-4 px-5 py-4 transition-colors hover:bg-accent/50 [&::-webkit-details-marker]:hidden">
							<span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-secondary text-sm font-semibold tabular-nums text-secondary-foreground">
								{ch.chapter === 0 ? "–" : ch.chapter}
							</span>
							<span className="min-w-0 flex-1">
								<span className="block truncate text-[15px] font-semibold">{ch.title}</span>
								<span className="mt-2 block h-1.5 w-full overflow-hidden rounded-full bg-border" aria-hidden="true">
									<span className="block h-full rounded-full bg-primary" style={{ width: `${ch.total === 0 ? 0 : (ch.done / ch.total) * 100}%` }} />
								</span>
							</span>
							<span className="shrink-0 text-[13px] tabular-nums text-muted-foreground">
								{ch.done} of {ch.total}
							</span>
						</summary>
						<ul className="border-t border-border px-5 py-2">
							{ch.sections.map((s) => {
								const isNext = s.id === next?.id;
								return (
									<li
										key={s.id}
										data-testid={`course-section-${s.id}`}
										className={`-mx-2 flex items-center gap-3 rounded-lg px-2 py-2 ${isNext ? "bg-accent" : ""}`}
									>
										<DoneBox section={s} busy={busyId === s.id} onToggle={() => onToggle(s)} />
										<span className="w-9 shrink-0 text-[13px] tabular-nums text-muted-foreground">{s.chapter === 0 ? "" : s.id}</span>
										<span className={`min-w-0 flex-1 truncate text-sm ${s.done ? "text-muted-foreground" : isNext ? "font-medium text-accent-foreground" : ""}`}>
											{s.isIntro ? "Introduction" : s.title}
										</span>
										{s.review?.due && (
											<span className="shrink-0 rounded-full bg-brand-soft px-2 py-0.5 text-[12px] font-medium text-primary">Review due</span>
										)}
										<span className="hidden shrink-0 text-[13px] tabular-nums text-muted-foreground sm:inline">{s.minutes} min</span>
										<span className="flex w-20 shrink-0 justify-end">
											{s.done && s.review?.due ? (
												<Button variant="ghost" size="xs" disabled={busyId === s.id} onClick={() => onReview(s)}>
													{busyId === s.id ? "Starting…" : "Review"}
												</Button>
											) : s.sessions.length > 0 ? (
												<Button variant="ghost" size="xs" onClick={() => onOpen(s)} title={s.sessions[0]?.title}>
													Continue
												</Button>
											) : s.done ? null : (
												<Button variant="ghost" size="xs" disabled={busyId === s.id} onClick={() => onStart(s)}>
													{busyId === s.id ? "Starting…" : "Start"}
												</Button>
											)}
										</span>
										<a
											href={s.url}
											target="_blank"
											rel="noreferrer"
											aria-label={`${sectionLabel(s)} on d2l.ai`}
											className="shrink-0 text-muted-foreground/60 transition-colors hover:text-primary"
										>
											<ExternalLinkIcon className="size-3.5" />
										</a>
									</li>
								);
							})}
						</ul>
					</details>
				))}
			</section>
		</div>
	);
}

export function CoursePage({ initial, today }: { initial: CourseView; today: string }) {
	const router = useRouter();
	const [view, setView] = useState(initial);
	const [busyId, setBusyId] = useState<string | null>(null);
	const [error, setError] = useState<string | null>(null);

	const toggle = async (s: CourseSectionView) => {
		setBusyId(s.id);
		setError(null);
		try {
			const res = await fetch("/api/course", {
				method: "PUT",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ sectionId: s.id, done: !s.done }),
			});
			if (!res.ok) throw new Error();
			setView((await res.json()) as CourseView);
		} catch {
			setError("That tick wasn’t saved. Try again.");
		} finally {
			setBusyId(null);
		}
	};

	const launch = async (s: CourseSectionView, start: typeof startCourseLesson) => {
		setBusyId(s.id);
		setError(null);
		try {
			router.push(await start(s));
		} catch (err) {
			setError(err instanceof Error ? err.message : START_FAILURE);
			setBusyId(null);
		}
	};

	const open = (s: CourseSectionView) => {
		const latest = s.sessions[0];
		if (latest) router.push(`/chat/${latest.id}`);
	};

	return (
		<div className="flex h-dvh flex-col">
			<TopBar>
				<span className="text-sm font-medium text-muted-foreground">D2L course</span>
				<a
					href={view.url}
					target="_blank"
					rel="noreferrer"
					className="ml-auto flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[13px] text-muted-foreground hover:bg-accent hover:text-accent-foreground"
				>
					Read it on d2l.ai <ExternalLinkIcon className="size-3.5" />
				</a>
			</TopBar>
			<main className="min-h-0 flex-1 overflow-y-auto">
				<div className="mx-auto max-w-[48rem] px-6 py-10">
					<CourseBody
						view={view}
						today={today}
						busyId={busyId}
						error={error}
						onToggle={toggle}
						onStart={(s) => void launch(s, startCourseLesson)}
						onOpen={open}
						onReview={(s) => void launch(s, startCourseReview)}
					/>
				</div>
			</main>
		</div>
	);
}
