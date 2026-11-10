"use client";

/**
 * A TRACK'S PAGE (Renfy mind gym): any track inside the app, whether the D2L
 * book on this Mac, a ready-made track, an imported list, or one the track
 * designer planned. A stage with the track's own object, its progress in
 * words and the next section with one blue action; the chapter strip; then
 * the chapters as plain sections with their rows, beside what is due for
 * review, the materials it draws on and the track's own options. Ticks are
 * the learner's call; nothing ticks itself.
 */
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
	ArrowRightIcon,
	BookOpenIcon,
	CheckIcon,
	ChevronRightIcon,
	DumbbellIcon,
	ExternalLinkIcon,
	FileTextIcon,
	GraduationCapIcon,
	LinkIcon,
	PlayIcon,
	type LucideIcon,
} from "lucide-react";
import { TopBar } from "@/components/top-bar";
import { Button } from "@/components/ui/button";
import { BookStrip } from "@/components/book-strip";
import { Equipment } from "@/components/gym/equipment-img";
import { gymVar, trackEquipment, type GymColor } from "@/components/gym/palette";
import { SureAsk } from "@/components/sure-ask";
import { START_FAILURE, startCourseLesson, startCourseReview } from "@/components/course-actions";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { StartError } from "@/components/budget-notice";
import { relativeDay, sectionLabel, TAKEAWAY_MAX, type CourseChapterView, type CourseSectionView, type CourseView } from "@/src/core";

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

const sectionTitle = "font-display text-[19px] font-bold leading-tight";

/** The check drawn on a filled tick: white on the deeper colours, ink on the lighter ones. */
const CHECK_INK: Record<GymColor, string> = {
	cobalt: "text-primary-foreground",
	violet: "text-primary-foreground",
	coral: "text-foreground dark:text-background",
	mint: "text-foreground dark:text-background",
	sun: "text-foreground dark:text-background",
};

function DoneBox({ section, color, busy, onToggle }: { section: CourseSectionView; color: GymColor; busy: boolean; onToggle: () => void }) {
	const problem = section.kind === "problem";
	return (
		<button
			type="button"
			role="checkbox"
			aria-checked={section.done}
			aria-label={`${sectionLabel(section)}: ${problem ? (section.done ? "solved" : "not solved yet") : section.done ? "read" : "not read yet"}`}
			disabled={busy}
			onClick={onToggle}
			className="group/tick flex size-8 max-md:size-10 shrink-0 items-center justify-center rounded-full disabled:opacity-50"
		>
			<span
				className={cn(
					"flex size-[22px] items-center justify-center rounded-full border-2 transition-colors",
					section.done ? CHECK_INK[color] : "border-muted-foreground/40 bg-card group-hover/tick:border-foreground",
				)}
				style={section.done ? { background: gymVar(color), borderColor: gymVar(color) } : undefined}
			>
				{section.done && <CheckIcon className="size-3.5" strokeWidth={3.5} />}
			</span>
		</button>
	);
}

const DIFFICULTY_LABEL = { easy: "Easy", medium: "Medium", hard: "Hard" } as const;
const chip = "shrink-0 rounded-full border border-border bg-card px-2 py-0.5 text-xs font-semibold text-foreground";

function DifficultyChip({ section }: { section: Pick<CourseSectionView, "id" | "difficulty"> }) {
	if (!section.difficulty) return null;
	return (
		<span data-testid={`difficulty-${section.id}`} className={chip}>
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
				<span className="font-semibold">Your takeaway (optional).</span> <span className="text-muted-foreground">One line you want to remember.</span>
			</label>
			<div className="flex flex-wrap items-center gap-2">
				<Input
					id="takeaway"
					data-testid="takeaway-input"
					autoFocus
					value={text}
					maxLength={TAKEAWAY_MAX}
					onChange={(e) => setText(e.target.value)}
					className="h-9 min-w-28 flex-1 bg-card"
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
		<ul className="space-y-2">
			{sections.map((s) => (
				<li key={s.id} data-testid={`review-${s.id}`} className="flex items-center gap-3 rounded-2xl border border-border bg-card py-2 pl-4 pr-2">
					<span className="min-w-0 flex-1">
						<span className="line-clamp-2 text-sm font-semibold leading-snug">Review {sectionLabel(s)}</span>
						<span className="mt-0.5 block text-[13px] text-muted-foreground" suppressHydrationWarning>{reviewLine(s, today)}</span>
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

const KIND_ICON: Record<string, LucideIcon> = {
	book: BookOpenIcon, course: GraduationCapIcon, video: PlayIcon, article: FileTextIcon, docs: FileTextIcon, paper: FileTextIcon, exercises: DumbbellIcon,
};

function MaterialsPanel({ view }: { view: CourseView }) {
	return (
		<section aria-label="Materials">
			<h2 className={sectionTitle}>Materials</h2>
			<p className="mt-1 text-sm text-muted-foreground">What this track draws on. Lessons open these for you.</p>
			<ul className="-mx-2 mt-2 space-y-0.5">
				{view.materials.map((m) => {
					const Icon = KIND_ICON[m.kind] ?? LinkIcon;
					return (
						<li key={m.id} data-testid={`material-${m.id}`}>
							<a href={m.url} target="_blank" rel="noreferrer" className="flex items-start gap-3 rounded-2xl px-2 py-2 transition-colors hover:bg-accent">
								<span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-secondary text-muted-foreground">
									<Icon className="size-4" aria-hidden="true" />
								</span>
								<span className="min-w-0 flex-1">
									<span className="block text-sm font-semibold">{m.title}</span>
									<span className="block text-[13px] text-muted-foreground">
										{[KIND_LABEL[m.kind] ?? "Material", m.author, m.free ? "free" : "may cost money"].filter(Boolean).join(", ")}
									</span>
									{m.why && <span className="mt-0.5 block text-[13px] text-muted-foreground">{m.why}</span>}
								</span>
								<ExternalLinkIcon className="mt-1.5 size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
							</a>
						</li>
					);
				})}
			</ul>
		</section>
	);
}

function CourseOptions({ view, busy, onEdit, onDelete }: { view: CourseView; busy: boolean; onEdit: (change: CourseEdit) => void; onDelete: () => void }) {
	const [renaming, setRenaming] = useState(false);
	const [title, setTitle] = useState(view.title);
	const isD2LBook = view.origin === "book";
	return (
		<section aria-label="Track options">
			<h2 className={sectionTitle}>This track</h2>
			{renaming ? (
				<form
					className="mt-3 flex flex-wrap items-center gap-2"
					onSubmit={(e) => {
						e.preventDefault();
						if (title.trim()) onEdit({ title: title.trim() });
						setRenaming(false);
					}}
				>
					<label className="sr-only" htmlFor="course-title">Track name</label>
					<Input id="course-title" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} className="h-9 min-w-40 flex-1 bg-card" />
					<Button type="submit" size="sm" disabled={busy || !title.trim()}>Save name</Button>
					<Button type="button" size="sm" variant="ghost" onClick={() => setRenaming(false)}>Cancel</Button>
				</form>
			) : (
				<div className="mt-3 flex flex-wrap items-center gap-2">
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

/** One chapter: a header row that opens and closes it, and its sections in one card. */
function Chapter({
	chapter: ch,
	color,
	open,
	nextId,
	busyId,
	takeawayId,
	onToggle,
	onStart,
	onOpen,
	onReview,
	onTakeaway,
	onTakeawayEdit,
}: {
	chapter: CourseChapterView;
	color: GymColor;
	open: boolean;
	nextId: string | null;
	busyId: string | null;
	/** The section whose takeaway field is open under its row. */
	takeawayId: string | null;
	onToggle: (s: CourseSectionView) => void;
	onStart: (s: CourseSectionView) => void;
	onOpen: (s: CourseSectionView) => void;
	onReview: (s: CourseSectionView) => void;
	onTakeaway: (s: CourseSectionView, takeaway: string) => void;
	onTakeawayEdit: (s: CourseSectionView | null) => void;
}) {
	const numbered = ch.chapter !== 0;
	// The open-link column is only kept when some section here has a link.
	const linked = ch.sections.some((s) => s.url);
	return (
		<details data-testid={`course-chapter-${ch.chapter}`} open={open} className="group">
			{/* tabIndex: a summary takes focus anyway; naming it lets the page's focus ring show on it. */}
			<summary tabIndex={0} className="flex cursor-pointer list-none items-center gap-3 rounded-2xl px-2 py-2 transition-colors hover:bg-accent [&::-webkit-details-marker]:hidden">
				<span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-secondary text-[13px] font-bold tabular-nums text-secondary-foreground">
					{numbered ? ch.chapter : "–"}
				</span>
				<span className="font-display min-w-0 flex-1 text-[17px] font-bold leading-tight">{ch.title}</span>
				<span className="hidden h-1.5 w-24 shrink-0 overflow-hidden rounded-full bg-secondary sm:block" aria-hidden="true">
					<span className="block h-full rounded-full" style={{ width: `${ch.total === 0 ? 0 : (ch.done / ch.total) * 100}%`, background: gymVar(color) }} />
				</span>
				<span className="w-16 shrink-0 text-right text-[13px] tabular-nums text-muted-foreground">
					{ch.done} of {ch.total}
				</span>
				<ChevronRightIcon className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90" aria-hidden="true" />
			</summary>
			<ul className="mx-2 mb-3 mt-1.5 space-y-0.5 rounded-2xl border border-border bg-card p-1.5">
				{ch.sections.map((s) => {
					const isNext = s.id === nextId;
					const problem = s.kind === "problem";
					const busy = busyId === s.id;
					const due = s.done && s.review?.due;
					const host = s.url ? hostOf(s.url) : "";
					return (
						<li key={s.id} data-testid={`course-section-${s.id}`} className={cn("rounded-xl px-1.5 py-1", isNext && "bg-accent")}>
							<div className="flex items-center gap-2">
								<DoneBox section={s} color={color} busy={busy} onToggle={() => onToggle(s)} />
								{numbered && <span className="hidden w-9 shrink-0 text-[13px] tabular-nums text-muted-foreground sm:inline">{s.id}</span>}
								<span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 py-1">
									<span className={cn("min-w-0 text-[14px] leading-snug", s.done ? "text-muted-foreground" : isNext ? "font-semibold" : "font-medium")}>
										{/* On a phone the number sits before the title instead of in its own column. */}
										{numbered && <span className="mr-1.5 text-[13px] font-normal tabular-nums text-muted-foreground sm:hidden">{s.id}</span>}
										{s.isIntro ? "Introduction" : s.title}
									</span>
									{problem && <DifficultyChip section={s} />}
								</span>
								<span className={cn("hidden shrink-0 text-[13px] tabular-nums sm:inline", due ? "font-semibold text-[var(--gym-cobalt-text)]" : "text-muted-foreground")}>
									{due ? "Review due" : `${s.minutes} min`}
								</span>
								<span className="flex shrink-0 justify-end sm:w-[5.75rem]">
									{due ? (
										<Button variant="ghost" size="sm" disabled={busy} onClick={() => onReview(s)}>
											{busy ? "Starting…" : "Review"}
										</Button>
									) : s.sessions.length > 0 ? (
										<Button variant={isNext ? "secondary" : "ghost"} size="sm" onClick={() => onOpen(s)} title={s.sessions[0]?.title}>
											Continue
										</Button>
									) : s.done ? null : (
										<Button variant={isNext ? "secondary" : "ghost"} size="sm" disabled={busy} onClick={() => onStart(s)}>
											{busy ? "Starting…" : problem ? "Solve" : "Start"}
										</Button>
									)}
								</span>
								{s.url ? (
									<a
										href={s.url}
										target="_blank"
										rel="noreferrer"
										aria-label={problem ? `Open problem: ${s.title}${host ? ` on ${host}` : ""}` : `${sectionLabel(s)}: open the material${host ? ` on ${host}` : ""}`}
										title={problem ? `Open problem${host ? ` on ${host}` : ""}` : `Open the material${host ? ` on ${host}` : ""}`}
										className="flex size-8 max-md:size-10 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
									>
										<ExternalLinkIcon className="size-4" aria-hidden="true" />
									</a>
								) : linked ? (
									<span className="size-8 max-md:size-10 shrink-0" aria-hidden="true" />
								) : null}
							</div>
							{takeawayId === s.id ? (
								<div className="pb-1 pl-10 pr-2">
									<TakeawayField
										key={s.id}
										initial={s.takeaway ?? ""}
										busy={busy}
										onSave={(text) => onTakeaway(s, text)}
										onCancel={() => onTakeawayEdit(null)}
									/>
								</div>
							) : s.takeaway ? (
								<p className="flex items-baseline gap-3 pb-1.5 pl-10 pr-2.5 text-[13px] text-muted-foreground">
									<span data-testid={`takeaway-${s.id}`} className="min-w-0 flex-1 italic">“{s.takeaway}”</span>
									<button
										type="button"
										data-testid={`edit-takeaway-${s.id}`}
										aria-label={`Edit the takeaway for ${sectionLabel(s)}`}
										className="shrink-0 rounded max-md:-my-2.5 max-md:min-h-10 max-md:px-2 text-[13px] font-semibold text-muted-foreground underline-offset-2 hover:text-[var(--gym-cobalt-text)] hover:underline"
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
	takeawayInStage = false,
	onTakeaway = () => {},
	onTakeawayEdit = () => {},
}: {
	view: CourseView;
	today: string;
	busyId: string | null;
	error: string | null;
	/** Tick or untick a section. `from` is "stage" when the stage's own button asked. */
	onToggle: (s: CourseSectionView, from?: "stage") => void;
	onStart: (s: CourseSectionView) => void;
	onOpen: (s: CourseSectionView) => void;
	onReview: (s: CourseSectionView) => void;
	onEdit: (change: CourseEdit) => void;
	onDelete: () => void;
	/** The section whose takeaway field is open (just finished, or being edited). */
	takeawayId?: string | null;
	/** True when that section was finished from the stage: the field opens there, in place. */
	takeawayInStage?: boolean;
	onTakeaway?: (s: CourseSectionView, takeaway: string) => void;
	/** Open a section's takeaway field, or close it with null. */
	onTakeawayEdit?: (s: CourseSectionView | null) => void;
}) {
	if (!view.available) {
		return (
			<section data-testid="course-unavailable" className="rf-stage">
				<div className="relative p-6 sm:p-8 lg:p-10">
					<h1 className="font-display text-[28px] font-bold leading-[1.1] sm:text-[32px]">The book’s contents aren’t available</h1>
					<p className="mt-3 max-w-[40rem] text-base text-muted-foreground">{view.error}</p>
				</div>
			</section>
		);
	}
	const isBook = view.origin !== "designed" && view.origin !== "imported";
	const practice = isPracticeTrack(view);
	const gear = trackEquipment({ id: view.id, unit: practice ? "problem" : "section" });
	const next = view.next;
	const nextIsProblem = next?.kind === "problem";
	const nextChapter = next?.chapter;
	const authors = view.origin === "book" ? COURSE_AUTHORS : "";
	const about = view.origin === "book" ? "" : view.summary ?? "";
	const doneWord = isBook ? "read" : "done";
	const progressLine = practice ? `${view.done} of ${view.total} problems solved` : `${view.done} of ${view.total} sections ${doneWord}`;
	const toGo = view.done === view.total
		? practice ? "Every problem solved" : `Every section ${doneWord}`
		: `${readingLeft(view.minutesLeft).replace(/^a/, "A")} ${isBook ? "of reading" : "of study"} to go`;
	const nextHeading = isBook ? "Next in the book" : practice ? "Next problem" : "Next in your track";
	// A section just finished from the stage: its takeaway is asked for there, before the next one shows.
	const asked = takeawayInStage && takeawayId ? view.chapters.flatMap((c) => c.sections).find((s) => s.id === takeawayId) ?? null : null;
	const rowTakeawayId = asked ? null : takeawayId;
	const hasAside = view.dueReviews.length > 0 || about !== "" || view.materials.length > 0;
	return (
		<div className="space-y-9">
			<section className="rf-stage rf-lanes">
				<div className="relative grid gap-x-8 gap-y-4 p-6 sm:p-8 lg:grid-cols-[minmax(0,1fr)_auto] lg:p-10">
					<div className="relative z-10 min-w-0">
						{(authors || view.archived) && (
							<p className="mb-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm font-medium text-muted-foreground">
								{authors && <span>{authors}</span>}
								{view.archived && <span className={chip}>Archived</span>}
							</p>
						)}
						<h1 className="font-display text-[40px] font-bold leading-[1.02] sm:text-[46px]">{view.title}</h1>
						<p className="mt-3 text-base text-muted-foreground">
							<span data-testid="course-progress">{progressLine}</span>. {toGo}.
						</p>

						<div data-testid="course-next" className="mt-8">
							{asked ? (
								<>
									<p className="flex items-center gap-1.5 text-sm font-semibold text-success">
										<CheckIcon className="size-4" strokeWidth={3} aria-hidden="true" />
										{asked.kind === "problem" ? "Marked as solved" : isBook ? "Marked as read" : "Marked as done"}
									</p>
									<h2 className="font-display mt-1 text-[26px] font-bold leading-[1.15]">{sectionName(asked)}</h2>
									<div className="mt-2 max-w-[34rem]">
										<TakeawayField
											key={asked.id}
											initial={asked.takeaway ?? ""}
											busy={busyId === asked.id}
											onSave={(text) => onTakeaway(asked, text)}
											onCancel={() => onTakeawayEdit(null)}
										/>
									</div>
								</>
							) : next ? (
								<>
									<p className="text-sm font-medium text-muted-foreground">{nextHeading}</p>
									<h2 className="font-display mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[26px] font-bold leading-[1.15]">
										{sectionName(next)}
										{nextIsProblem && next.difficulty && (
											<span className="rounded-full border border-stage-line bg-card px-2.5 py-0.5 font-sans text-[13px] font-semibold tracking-normal">{DIFFICULTY_LABEL[next.difficulty]}</span>
										)}
									</h2>
									<p className="mt-2 max-w-[40rem] text-[15px] text-muted-foreground">
										{sectionContext(next, isBook)}
										{next.sessions.length > 0 ? (nextIsProblem ? " You have a session open on it." : " You have a lesson open on it.") : ""}
									</p>
									{!isBook && sectionSource(view, next) && (
										<p className="mt-1 max-w-[40rem] text-[15px] text-muted-foreground">From {sectionSource(view, next)}.</p>
									)}
									{next.objectives && next.objectives.length > 0 && (
										<ul className="mt-3 max-w-[40rem] list-disc space-y-1 pl-5 text-[14px]">
											{next.objectives.map((o) => <li key={o}>{o}</li>)}
										</ul>
									)}
									<div className="mt-5 flex flex-wrap items-center gap-x-1.5 gap-y-2">
										{next.sessions.length > 0 ? (
											<Button size="xl" data-testid="course-continue" onClick={() => onOpen(next)}>
												{nextIsProblem ? "Continue" : "Continue lesson"}
												<ArrowRightIcon className="size-4" aria-hidden="true" />
											</Button>
										) : (
											<Button size="xl" data-testid="course-start" disabled={busyId === next.id} onClick={() => onStart(next)}>
												{busyId === next.id ? "Starting…" : nextIsProblem ? "Solve with the tutor" : "Start lesson"}
												{busyId !== next.id && <ArrowRightIcon className="size-4" aria-hidden="true" />}
											</Button>
										)}
										{next.sessions.length > 0 && (
											<Button size="xl" variant="ghost" className="px-4 sm:px-6" disabled={busyId === next.id} onClick={() => onStart(next)}>
												{busyId === next.id ? "Starting…" : nextIsProblem ? "Start a new session" : "Start a new lesson"}
											</Button>
										)}
										{nextIsProblem && next.url && (
											<Button asChild size="xl" variant="ghost" className="px-4 has-[>svg]:px-4 sm:px-6 sm:has-[>svg]:px-5">
												<a href={next.url} target="_blank" rel="noreferrer">
													Open problem
													<ExternalLinkIcon className="size-3.5" aria-hidden="true" />
												</a>
											</Button>
										)}
										<Button size="xl" variant="ghost" className="px-4 text-foreground sm:px-6" disabled={busyId === next.id} onClick={() => onToggle(next, "stage")}>
											{nextIsProblem ? "Mark as solved" : isBook ? "Mark as read" : "Mark as done"}
										</Button>
									</div>
								</>
							) : (
								<h2 className="font-display text-[26px] font-bold leading-[1.15]">{isBook ? "You’ve read the whole book." : practice ? "You’ve solved every problem." : "You’ve finished the track."}</h2>
							)}
							{error && <StartError className="mt-4 text-sm text-destructive" message={error} />}
						</div>
					</div>
					<div className="relative z-10 order-first lg:order-none lg:self-end" aria-hidden="true">
						<Equipment kind={gear.kind} color={gear.color} size={200} className="rf-float -ml-2 h-auto w-24 sm:w-28 lg:ml-0 lg:w-[200px]" />
					</div>
				</div>
			</section>

			<section aria-label={isBook ? "The whole book" : "The whole track"} className="px-1">
				<BookStrip chapters={view.chapters} nextId={next?.id ?? null} color={gear.color} label={progressLine} />
			</section>

			<div className="grid gap-x-10 gap-y-9 px-1 xl:grid-cols-[minmax(0,1fr)_22rem] xl:grid-rows-[auto_1fr]">
				{hasAside && (
					<div className="space-y-9 xl:col-start-2 xl:row-start-1">
						{view.dueReviews.length > 0 && (
							<section aria-label="Due for review">
								<div className="flex items-center gap-2">
									<Equipment kind="cards" size={44} className="-my-3 -ml-1" />
									<h2 className={sectionTitle}>Due for review</h2>
								</div>
								<p className="mt-1.5 text-sm text-muted-foreground">
									A short practice session brings a finished section back before it fades.
								</p>
								<div className="mt-3">
									<ReviewList sections={view.dueReviews} today={today} busyId={busyId} onReview={onReview} />
								</div>
							</section>
						)}

						{about && (
							<section aria-label="About this track">
								<h2 className={sectionTitle}>About this track</h2>
								<p className="mt-1.5 text-[14px] leading-relaxed text-muted-foreground">{about}</p>
							</section>
						)}

						{view.materials.length > 0 && <MaterialsPanel view={view} />}
					</div>
				)}

				<section aria-label={isBook ? "Chapters" : "Units"} className="xl:col-start-1 xl:row-span-2 xl:row-start-1">
					<h2 className={sectionTitle}>{isBook ? "Chapters" : "Units"}</h2>
					<div className="-mx-2 mt-2 space-y-0.5">
						{view.chapters.map((ch) => (
							<Chapter
								key={ch.chapter}
								chapter={ch}
								color={gear.color}
								open={ch.chapter === nextChapter || ch.sections.some((x) => x.id === rowTakeawayId)}
								nextId={next?.id ?? null}
								busyId={busyId}
								takeawayId={rowTakeawayId}
								onToggle={onToggle}
								onStart={onStart}
								onOpen={onOpen}
								onReview={onReview}
								onTakeaway={onTakeaway}
								onTakeawayEdit={onTakeawayEdit}
							/>
						))}
					</div>
				</section>

				<div className={cn("xl:col-start-2", hasAside ? "xl:row-start-2" : "xl:row-start-1")}>
					<CourseOptions view={view} busy={busyId === "course"} onEdit={onEdit} onDelete={onDelete} />
				</div>
			</div>
		</div>
	);
}

export function CoursePage({ initial, today }: { initial: CourseView; today: string }) {
	const router = useRouter();
	const [view, setView] = useState(initial);
	const [busyId, setBusyId] = useState<string | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [takeawayId, setTakeawayId] = useState<string | null>(null);
	// Where the takeaway field opens: on the stage when its button finished the section, else under the row.
	const [takeawayInStage, setTakeawayInStage] = useState(false);
	const api = `/api/courses/${encodeURIComponent(view.id)}`;

	const toggle = async (s: CourseSectionView, from?: "stage") => {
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
			setTakeawayInStage(from === "stage" && !s.done);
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

	/** A review waits here while the learner says how sure they are. */
	const [sureFor, setSureFor] = useState<CourseSectionView | null>(null);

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
				<Link href="/tracks" className="max-md:-mx-2 max-md:inline-flex max-md:min-h-10 max-md:items-center max-md:px-2 text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground">Tracks</Link>
				<span className="text-sm text-muted-foreground" aria-hidden="true">/</span>
				<span className="min-w-0 truncate text-sm font-semibold">{view.title}</span>
				{host && (
					<Button asChild size="sm" variant="ghost" className="ml-auto text-muted-foreground">
						<a href={view.url} target="_blank" rel="noreferrer">
							Open {host}
							<ExternalLinkIcon className="size-3.5" aria-hidden="true" />
						</a>
					</Button>
				)}
			</TopBar>
			<main className="min-h-0 flex-1 overflow-y-auto">
				<div className="rf-page mx-auto max-w-[72rem] px-4 pb-12 sm:px-6">
					<CourseBody
						view={view}
						today={today}
						busyId={busyId}
						error={error}
						onToggle={toggle}
						onStart={(s) => void launch(s, startCourseLesson)}
						onOpen={open}
						onReview={(s) => setSureFor(s)}
						onEdit={(change) => void edit(change)}
						onDelete={() => void remove()}
						takeawayId={takeawayId}
						takeawayInStage={takeawayInStage}
						onTakeaway={(s, text) => void saveTakeaway(s, text)}
						onTakeawayEdit={(s) => {
							setTakeawayId(s?.id ?? null);
							setTakeawayInStage(false);
						}}
					/>
				</div>
			</main>
			{sureFor && (
				<SureAsk
					title={sectionLabel(sureFor)}
					onCancel={() => setSureFor(null)}
					onPick={(sure) => {
						const s = sureFor;
						setSureFor(null);
						void launch(s, (c, sec) => startCourseReview(c, sec, fetch, sure));
					}}
				/>
			)}
		</div>
	);
}
