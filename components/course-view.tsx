"use client";

/**
 * A COURSE PAGE (Renfy): any course inside the app — the D2L book on this
 * Mac, a ready-made course, or one the course designer planned. Its title
 * and progress, the next step with one blue action, finished sections due
 * for review, the materials it draws on, then every unit as a card with its
 * sections, ticks and lessons, and the course's own options. Ticks are the
 * learner's call; nothing ticks itself.
 */
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckIcon, ExternalLinkIcon } from "lucide-react";
import { TopBar } from "@/components/top-bar";
import { Button } from "@/components/ui/button";
import { BookStrip } from "@/components/book-strip";
import { START_FAILURE, startCourseLesson, startCourseReview } from "@/components/course-actions";
import { Input } from "@/components/ui/input";
import { relativeDay, sectionLabel, TAKEAWAY_MAX, type CourseSectionView, type CourseView } from "@/src/core";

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

/** Where a section sits in the book or course, plus its time, as a sentence. */
export function sectionContext(s: Pick<CourseSectionView, "chapter" | "chapterTitle" | "isIntro" | "minutes">, isBook = true): string {
	const unit = isBook ? "chapter" : "unit";
	const where = s.chapter === 0
		? "Front matter, before chapter 1."
		: s.isIntro
			? `The opening of ${unit} ${s.chapter}.`
			: `Part of ${unit} ${s.chapter}, ${s.chapterTitle}.`;
	return `${where} About ${s.minutes} ${s.minutes === 1 ? "minute" : "minutes"}${isBook ? " of reading" : ""}.`;
}

/** "Mathematics for Machine Learning by Deisenroth, Chapter 2" — where a section's material is. */
export function sectionSource(view: Pick<CourseView, "materials">, s: Pick<CourseSectionView, "materialId" | "where">): string {
	const m = view.materials.find((x) => x.id === s.materialId) ?? (view.materials.length === 1 ? view.materials[0] : undefined);
	const name = m ? `${m.title}${m.author ? ` by ${m.author}` : ""}` : "";
	return [s.where, name].filter(Boolean).join(", in ");
}

function hostOf(url: string): string {
	try {
		return new URL(url).host.replace(/^www\./, "");
	} catch {
		return "";
	}
}

const KIND_LABEL: Record<string, string> = {
	book: "Book", course: "Course", video: "Videos", article: "Article", docs: "Documentation", paper: "Paper", exercises: "Exercises", other: "Material",
};

/** The review line: "Due 3 days ago. Review 1 of 6." */
export function reviewLine(s: CourseSectionView, today: string): string {
	const r = s.review;
	if (!r) return "";
	const when = r.dueOn ? `Due ${relativeDay(r.dueOn, today)}. ` : "";
	return `${when}Review ${r.completed + 1} of ${r.total}.`;
}

/** A track whose sections are mostly problems to solve reads as a practice track. */
export function isPracticeTrack(view: Pick<CourseView, "chapters">): boolean {
	const sections = view.chapters.flatMap((c) => c.sections);
	return sections.length > 0 && sections.filter((s) => s.kind === "problem").length * 2 > sections.length;
}

function DoneBox({ section, busy, onToggle }: { section: CourseSectionView; busy: boolean; onToggle: () => void }) {
	const problem = section.kind === "problem";
	return (
		<button
			type="button"
			role="checkbox"
			aria-checked={section.done}
			aria-label={`${sectionLabel(section)}: ${problem ? (section.done ? "solved" : "not solved yet") : section.done ? "read" : "not read yet"}`}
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

const DIFFICULTY_LABEL = { easy: "Easy", medium: "Medium", hard: "Hard" } as const;

function DifficultyChip({ section }: { section: Pick<CourseSectionView, "id" | "difficulty"> }) {
	if (!section.difficulty) return null;
	return (
		<span data-testid={`difficulty-${section.id}`} className="shrink-0 rounded-full bg-secondary px-2 py-0.5 text-[12px] font-medium text-secondary-foreground">
			{DIFFICULTY_LABEL[section.difficulty]}
		</span>
	);
}

/** The optional one-line takeaway, asked for right where a section was finished. */
export function TakeawayField({
	initial,
	busy,
	onSave,
	onCancel,
}: {
	initial: string;
	busy: boolean;
	onSave: (takeaway: string) => void;
	onCancel: () => void;
}) {
	const [text, setText] = useState(initial);
	const changed = text.trim() !== initial.trim();
	return (
		<form
			className="space-y-2 py-2"
			onSubmit={(e) => {
				e.preventDefault();
				if (changed && !busy) onSave(text.trim());
			}}
		>
			<label htmlFor="takeaway" className="block text-sm">
				<span className="font-medium">Your takeaway (optional).</span> <span className="text-muted-foreground">One line you want to remember.</span>
			</label>
			<div className="flex flex-wrap items-center gap-2">
				<Input
					id="takeaway"
					data-testid="takeaway-input"
					autoFocus
					value={text}
					maxLength={TAKEAWAY_MAX}
					onChange={(e) => setText(e.target.value)}
					className="h-9 min-w-0 flex-1"
				/>
				<Button type="submit" size="sm" disabled={busy || !changed}>{busy ? "Saving…" : "Save"}</Button>
				<Button type="button" size="sm" variant="ghost" disabled={busy} onClick={onCancel}>{initial ? "Cancel" : "Skip"}</Button>
			</div>
		</form>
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

/** What the course's own options can change. */
export type CourseEdit = { title?: string; archived?: boolean };

function MaterialsPanel({ view }: { view: CourseView }) {
	return (
		<section aria-label="Materials" className="rounded-2xl border border-border bg-card p-6">
			<h2 className="text-base font-semibold">Materials</h2>
			<p className="mt-1 text-sm text-muted-foreground">What this track draws on. Lessons open these for you.</p>
			<ul className="mt-4 divide-y divide-border">
				{view.materials.map((m) => (
					<li key={m.id} data-testid={`material-${m.id}`} className="py-3 first:pt-0 last:pb-0">
						<div className="flex items-start gap-3">
							<span className="min-w-0 flex-1">
								<a href={m.url} target="_blank" rel="noreferrer" className="text-sm font-medium hover:text-primary hover:underline">
									{m.title}
								</a>
								<span className="block text-[13px] text-muted-foreground">
									{[KIND_LABEL[m.kind] ?? "Material", m.author, m.free ? "free" : "may cost money"].filter(Boolean).join(", ")}
								</span>
								{m.why && <span className="mt-1 block text-[13px] text-muted-foreground">{m.why}</span>}
							</span>
							<a href={m.url} target="_blank" rel="noreferrer" aria-label={`Open ${m.title}`} className="mt-0.5 shrink-0 text-muted-foreground/60 hover:text-primary">
								<ExternalLinkIcon className="size-3.5" />
							</a>
						</div>
					</li>
				))}
			</ul>
		</section>
	);
}

function CourseOptions({ view, busy, onEdit, onDelete }: { view: CourseView; busy: boolean; onEdit: (change: CourseEdit) => void; onDelete: () => void }) {
	const [renaming, setRenaming] = useState(false);
	const [title, setTitle] = useState(view.title);
	const isD2LBook = view.origin === "book";
	return (
		<section aria-label="Track options" className="rounded-2xl border border-border bg-card p-6">
			<h2 className="text-base font-semibold">This track</h2>
			{renaming ? (
				<form
					className="mt-4 flex flex-wrap items-center gap-2"
					onSubmit={(e) => {
						e.preventDefault();
						if (title.trim()) onEdit({ title: title.trim() });
						setRenaming(false);
					}}
				>
					<label className="sr-only" htmlFor="course-title">Track name</label>
					<input
						id="course-title"
						value={title}
						maxLength={120}
						onChange={(e) => setTitle(e.target.value)}
						className="h-9 min-w-0 flex-1 rounded-lg border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
					/>
					<Button type="submit" size="sm" disabled={busy || !title.trim()}>Save name</Button>
					<Button type="button" size="sm" variant="ghost" onClick={() => setRenaming(false)}>Cancel</Button>
				</form>
			) : (
				<div className="mt-4 flex flex-wrap items-center gap-2">
					{view.origin === "designed" && (
						<Button asChild size="sm" variant="secondary">
							<Link href={`/tracks/new?revise=${encodeURIComponent(view.id)}`}>Change the plan</Link>
						</Button>
					)}
					{!isD2LBook && (
						<Button size="sm" variant="secondary" disabled={busy} onClick={() => setRenaming(true)}>Rename</Button>
					)}
					<Button size="sm" variant="secondary" disabled={busy} onClick={() => onEdit({ archived: !view.archived })}>
						{view.archived ? "Bring back" : "Archive"}
					</Button>
					{!isD2LBook && (
						<Button size="sm" variant="ghost" className="text-destructive hover:text-destructive" disabled={busy} onClick={onDelete}>
							Delete track
						</Button>
					)}
				</div>
			)}
			<p className="mt-3 text-[13px] text-muted-foreground">
				{isD2LBook
					? "Archiving hides the book from Today and your tracks. Your ticks and lessons stay."
					: "Archiving hides the track from Today. Deleting removes its plan and ticks; your lessons stay in the sidebar."}
			</p>
		</section>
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
	onEdit,
	onDelete,
	takeawayId = null,
	onTakeaway = () => {},
	onTakeawayEdit = () => {},
}: {
	view: CourseView;
	today: string;
	busyId: string | null;
	error: string | null;
	onToggle: (s: CourseSectionView) => void;
	onStart: (s: CourseSectionView) => void;
	onOpen: (s: CourseSectionView) => void;
	onReview: (s: CourseSectionView) => void;
	onEdit: (change: CourseEdit) => void;
	onDelete: () => void;
	/** The section whose takeaway field is open (just finished, or being edited). */
	takeawayId?: string | null;
	onTakeaway?: (s: CourseSectionView, takeaway: string) => void;
	/** Open a section's takeaway field, or close it with null. */
	onTakeawayEdit?: (s: CourseSectionView | null) => void;
}) {
	if (!view.available) {
		return (
			<div data-testid="course-unavailable" className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">
				<p className="text-base font-semibold text-foreground">The book’s contents aren’t available</p>
				<p className="mt-1">{view.error}</p>
			</div>
		);
	}
	const isBook = view.origin !== "designed" && view.origin !== "imported";
	const practice = isPracticeTrack(view);
	const next = view.next;
	const nextIsProblem = next?.kind === "problem";
	const nextChapter = next?.chapter;
	const pct = view.total === 0 ? 0 : (view.done / view.total) * 100;
	const subtitle = view.origin === "book" ? COURSE_AUTHORS : view.summary;
	const doneWord = isBook ? "read" : "done";
	const progressLine = practice ? `${view.done} of ${view.total} problems solved` : `${view.done} of ${view.total} sections ${doneWord}`;
	const nextHeading = isBook ? "Next in the book" : practice ? "Next problem" : "Next in your track";
	return (
		<div className="space-y-6">
			<header className="space-y-1">
				<h1 className="font-title text-[34px]">{view.title}</h1>
				{subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}
				{view.archived && <p className="text-sm font-medium text-muted-foreground">Archived</p>}
			</header>

			<section aria-label="Progress" className="rounded-2xl border border-border bg-card p-6">
				<div className="flex items-baseline justify-between gap-4">
					<p data-testid="course-progress" className="text-sm font-medium">
						{progressLine}
					</p>
					<p className="text-sm text-muted-foreground">
						{view.done === view.total
							? practice ? "Every problem solved" : `Every section ${doneWord}`
							: `${readingLeft(view.minutesLeft).replace(/^a/, "A")} ${isBook ? "of reading" : "of study"} to go`}
					</p>
				</div>
				<div className="mt-3 h-2 overflow-hidden rounded-full bg-border" aria-hidden="true">
					<div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
				</div>
				<div className="mt-5">
					<BookStrip chapters={view.chapters} nextId={next?.id ?? null} />
				</div>
			</section>

			<section data-testid="course-next" aria-label={nextHeading} className="rounded-2xl border border-border bg-card p-6 shadow-lh">
				{next ? (
					<>
						<p className="text-sm text-muted-foreground">{nextHeading}</p>
						<h2 className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 font-title text-[26px]">
							{sectionName(next)}
							{nextIsProblem && next.difficulty && (
								<span className="rounded-full bg-secondary px-2.5 py-0.5 font-sans text-[13px] font-medium text-secondary-foreground">{DIFFICULTY_LABEL[next.difficulty]}</span>
							)}
						</h2>
						<p className="mt-2 text-sm text-muted-foreground">
							{sectionContext(next, isBook)}
							{next.sessions.length > 0 ? (nextIsProblem ? " You have a session open on it." : " You have a lesson open on it.") : ""}
						</p>
						{!isBook && sectionSource(view, next) && (
							<p className="mt-1 text-sm text-muted-foreground">From {sectionSource(view, next)}.</p>
						)}
						{next.objectives && next.objectives.length > 0 && (
							<ul className="mt-3 list-disc space-y-1 pl-5 text-sm">
								{next.objectives.map((o) => <li key={o}>{o}</li>)}
							</ul>
						)}
						<div className="mt-5 flex flex-wrap items-center gap-2">
							{next.sessions.length > 0 ? (
								<Button data-testid="course-continue" onClick={() => onOpen(next)}>
									{nextIsProblem ? "Continue" : "Continue lesson"}
								</Button>
							) : (
								<Button data-testid="course-start" disabled={busyId === next.id} onClick={() => onStart(next)}>
									{busyId === next.id ? "Starting…" : nextIsProblem ? "Solve with the tutor" : "Start lesson"}
								</Button>
							)}
							{next.sessions.length > 0 && (
								<Button variant="secondary" disabled={busyId === next.id} onClick={() => onStart(next)}>
									{busyId === next.id ? "Starting…" : nextIsProblem ? "Start a new session" : "Start a new lesson"}
								</Button>
							)}
							{nextIsProblem && next.url && (
								<Button asChild variant="secondary">
									<a href={next.url} target="_blank" rel="noreferrer">
										Open problem <ExternalLinkIcon className="size-3.5" aria-hidden="true" />
									</a>
								</Button>
							)}
							<Button variant="ghost" disabled={busyId === next.id} onClick={() => onToggle(next)}>
								{nextIsProblem ? "Mark as solved" : isBook ? "Mark as read" : "Mark as done"}
							</Button>
						</div>
					</>
				) : (
					<h2 className="font-title text-[26px]">{isBook ? "You’ve read the whole book." : practice ? "You’ve solved every problem." : "You’ve finished the track."}</h2>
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

			{view.materials.length > 0 && <MaterialsPanel view={view} />}

			<section aria-label={isBook ? "Chapters" : "Units"} className="space-y-3 pt-2">
				<h2 className="text-base font-semibold">{isBook ? "Chapters" : "Units"}</h2>
				{view.chapters.map((ch) => (
					<details key={ch.chapter} open={ch.chapter === nextChapter || ch.sections.some((x) => x.id === takeawayId)} className="group overflow-hidden rounded-2xl border border-border bg-card">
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
								const problem = s.kind === "problem";
								return (
									<li key={s.id} data-testid={`course-section-${s.id}`} className={`-mx-2 rounded-lg px-2 py-2 ${isNext ? "bg-accent" : ""}`}>
									<div className="flex items-center gap-3">
										<DoneBox section={s} busy={busyId === s.id} onToggle={() => onToggle(s)} />
										<span className="w-9 shrink-0 text-[13px] tabular-nums text-muted-foreground">{s.chapter === 0 ? "" : s.id}</span>
										<span className={`min-w-0 flex-1 truncate text-sm ${s.done ? "text-muted-foreground" : isNext ? "font-medium text-accent-foreground" : ""}`}>
											{s.isIntro ? "Introduction" : s.title}
										</span>
										{problem && <DifficultyChip section={s} />}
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
													{busyId === s.id ? "Starting…" : problem ? "Solve" : "Start"}
												</Button>
											)}
										</span>
										{s.url && problem ? (
											<a
												href={s.url}
												target="_blank"
												rel="noreferrer"
												aria-label={`Open problem: ${s.title}${hostOf(s.url) ? ` on ${hostOf(s.url)}` : ""}`}
												className="flex shrink-0 items-center gap-1 text-[13px] text-muted-foreground transition-colors hover:text-primary"
											>
												Open problem <ExternalLinkIcon className="size-3.5" aria-hidden="true" />
											</a>
										) : s.url ? (
											<a
												href={s.url}
												target="_blank"
												rel="noreferrer"
												aria-label={`${sectionLabel(s)}: open the material${hostOf(s.url) ? ` on ${hostOf(s.url)}` : ""}`}
												className="shrink-0 text-muted-foreground/60 transition-colors hover:text-primary"
											>
												<ExternalLinkIcon className="size-3.5" />
											</a>
										) : (
											<span className="size-3.5 shrink-0" aria-hidden="true" />
										)}
									</div>
									{takeawayId === s.id ? (
										<div className="pl-8">
											<TakeawayField
												key={s.id}
												initial={s.takeaway ?? ""}
												busy={busyId === s.id}
												onSave={(text) => onTakeaway(s, text)}
												onCancel={() => onTakeawayEdit(null)}
											/>
										</div>
									) : s.takeaway ? (
										<p className="flex items-baseline gap-2 pl-8 pt-1 text-[13px] text-muted-foreground">
											<span data-testid={`takeaway-${s.id}`} className="min-w-0 flex-1 italic">“{s.takeaway}”</span>
											<button
												type="button"
												data-testid={`edit-takeaway-${s.id}`}
												aria-label={`Edit the takeaway for ${sectionLabel(s)}`}
												className="shrink-0 rounded text-[13px] text-muted-foreground underline-offset-2 hover:text-primary hover:underline"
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
					</details>
				))}
			</section>

			<CourseOptions view={view} busy={busyId === "course"} onEdit={onEdit} onDelete={onDelete} />
		</div>
	);
}

export function CoursePage({ initial, today }: { initial: CourseView; today: string }) {
	const router = useRouter();
	const [view, setView] = useState(initial);
	const [busyId, setBusyId] = useState<string | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [takeawayId, setTakeawayId] = useState<string | null>(null);
	const api = `/api/courses/${encodeURIComponent(view.id)}`;

	const toggle = async (s: CourseSectionView) => {
		setBusyId(s.id);
		setError(null);
		try {
			const res = await fetch(api, {
				method: "PUT",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ sectionId: s.id, done: !s.done }),
			});
			if (!res.ok) throw new Error();
			setView((await res.json()) as CourseView);
			// Ticking something done is the moment to ask for a takeaway; unticking closes it.
			setTakeawayId(s.done ? null : s.id);
		} catch {
			setError("That tick wasn’t saved. Try again.");
		} finally {
			setBusyId(null);
		}
	};

	const saveTakeaway = async (s: CourseSectionView, takeaway: string) => {
		setBusyId(s.id);
		setError(null);
		try {
			const res = await fetch(api, {
				method: "PUT",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ sectionId: s.id, takeaway }),
			});
			if (!res.ok) throw new Error();
			setView((await res.json()) as CourseView);
			setTakeawayId(null);
		} catch {
			setError("That takeaway wasn’t saved. Try again.");
		} finally {
			setBusyId(null);
		}
	};

	const launch = async (s: CourseSectionView, start: typeof startCourseLesson) => {
		setBusyId(s.id);
		setError(null);
		try {
			router.push(await start(view, s));
		} catch (err) {
			setError(err instanceof Error ? err.message : START_FAILURE);
			setBusyId(null);
		}
	};

	const open = (s: CourseSectionView) => {
		const latest = s.sessions[0];
		if (latest) router.push(`/chat/${latest.id}`);
	};

	const edit = async (change: CourseEdit) => {
		setBusyId("course");
		setError(null);
		try {
			const res = await fetch(api, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(change) });
			if (!res.ok) throw new Error();
			if (change.archived === true) {
				router.push("/tracks");
				return;
			}
			setView((v) => ({
				...v,
				...(change.title ? { title: change.title } : {}),
				...(change.archived === false ? { archived: false } : {}),
			}));
			router.refresh();
		} catch {
			setError("That change wasn’t saved. Try again.");
		} finally {
			setBusyId(null);
		}
	};

	const remove = async () => {
		if (!window.confirm(`Delete “${view.title}” and its ticks? Your lessons stay in the sidebar.`)) return;
		setBusyId("course");
		try {
			const res = await fetch(api, { method: "DELETE" });
			if (!res.ok) throw new Error();
			router.push("/tracks");
		} catch {
			setError("The track wasn’t deleted. Try again.");
			setBusyId(null);
		}
	};

	const host = view.url ? hostOf(view.url) : "";
	return (
		<div className="flex h-dvh flex-col">
			<TopBar>
				<Link href="/tracks" className="text-sm font-medium text-muted-foreground hover:text-foreground">Tracks</Link>
				<span className="text-sm text-muted-foreground/60" aria-hidden="true">/</span>
				<span className="min-w-0 truncate text-sm font-medium">{view.title}</span>
				{host && (
					<a
						href={view.url}
						target="_blank"
						rel="noreferrer"
						className="ml-auto flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[13px] text-muted-foreground hover:bg-accent hover:text-accent-foreground"
					>
						Open {host} <ExternalLinkIcon className="size-3.5" />
					</a>
				)}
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
						onEdit={(change) => void edit(change)}
						onDelete={() => void remove()}
						takeawayId={takeawayId}
						onTakeaway={(s, text) => void saveTakeaway(s, text)}
						onTakeawayEdit={(s) => setTakeawayId(s?.id ?? null)}
					/>
				</div>
			</main>
		</div>
	);
}
