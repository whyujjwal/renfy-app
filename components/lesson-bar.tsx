"use client";

/**
 * THE LESSON BAR (Renfy mind gym): one quiet row under a session's top bar
 * that closes the loop inside the lesson. It names the track and section the
 * session belongs to, shows where the session sits in today's workout, and
 * lets the learner finish the section (with an optional one-line takeaway)
 * and move to the next step without going back to Today.
 *
 * A session that belongs to no section has no bar.
 *
 * The bar lays itself out by its own width (container queries), not the
 * window's: the sidebar and the plan panel both change how wide it is.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRightIcon, CheckIcon } from "lucide-react";
import { START_FAILURE, startCoursePractice } from "@/components/course-actions";
import { Equipment } from "@/components/gym/equipment-img";
import type { EquipmentKind } from "@/components/gym/palette";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StartError } from "@/components/budget-notice";
import { markJustFinished, setKeyAt } from "@/components/gym/just-finished";
import { trackEquipment } from "@/components/gym/palette";
import { SetCompleteDialog, type SetTakeaway } from "@/components/set-complete";
import {
	lastSevenDays,
	localDay,
	notebookDay,
	parseBudgetRefusal,
	streakSentence,
	TAKEAWAY_MAX,
	type CourseView,
	type LessonFacts,
	type LessonLink,
	type NextSetKind,
	type ProgressView,
	type ReviewVerdict,
	type SetFacts,
	type WeekDay,
} from "@/src/core";

const TICK_FAILURE = "That tick wasn’t saved. Try again.";

/** How a review went: what the helper judged, and the one line it wrote. */
export type ReviewOutcome = { verdict: ReviewVerdict | null; note: string };

const VERDICT_WORD: Record<ReviewVerdict, string> = { got: "Got it.", shaky: "Shaky.", lost: "Lost." };

const quietLink = "shrink-0 text-[13px] font-semibold text-[var(--gym-cobalt-text)] hover:underline";

/** The piece of equipment that stands for this session. */
function gearFor(link: LessonLink): EquipmentKind {
	if (link.role === "review") return "cards";
	if (link.role === "practice") return "dumbbell";
	return link.section.kind === "problem" ? "cube" : "book";
}

/** Today's three sets as small marks, with this session's set picked out. */
function SetMarks({ workout }: { workout: NonNullable<LessonLink["workout"]> }) {
	return (
		<div data-testid="lesson-sets" className="hidden shrink-0 items-center gap-2 @2xl:flex">
			<span className="flex items-center gap-1" aria-hidden="true">
				{workout.states.map((state, i) => (
					<span
						key={i}
						data-mark={i === workout.index ? "this" : state === "done" ? "done" : "todo"}
						className={`h-1.5 rounded-full ${i === workout.index ? "w-5 bg-primary" : state === "done" ? "w-2.5 bg-success" : "w-2.5 bg-secondary ring-1 ring-inset ring-border"}`}
					/>
				))}
			</span>
			<span className="text-[13px] tabular-nums text-muted-foreground">Set {workout.index + 1} of 3</span>
		</div>
	);
}

/** The optional one-line takeaway, asked for in place when a section is finished. */
function TakeawayStep({ busy, onSave, onCancel }: { busy: boolean; onSave: (takeaway: string) => void; onCancel: () => void }) {
	const [text, setText] = useState("");
	return (
		<form
			data-testid="lesson-takeaway"
			className="flex min-w-0 flex-1 flex-wrap items-center gap-1 @md:flex-nowrap @md:gap-1.5"
			onSubmit={(e) => {
				e.preventDefault();
				onSave(text.trim());
			}}
			onKeyDown={(e) => {
				// Escape goes back to the button. It is claimed here so it does not also stop a tutor's turn.
				if (e.key !== "Escape") return;
				e.stopPropagation();
				onCancel();
			}}
		>
			<Input
				className="h-8 min-w-full flex-1 bg-card px-2 text-[13px] md:text-[13px] @md:min-w-0 @md:px-2.5"
				value={text}
				maxLength={TAKEAWAY_MAX}
				autoFocus
				aria-label="Your takeaway (optional)"
				placeholder="One line you want to remember (optional)"
				onChange={(e) => setText(e.target.value)}
			/>
			<Button type="submit" size="sm" disabled={busy}>Save</Button>
			<Button type="button" size="sm" variant="ghost" className="px-2 @md:px-3" disabled={busy} onClick={() => onSave("")}>Skip</Button>
		</form>
	);
}

function NextStep({ link, starting, onNext }: { link: LessonLink; starting: boolean; onNext: () => void }) {
	const next = link.next;
	if (!next) return null;
	if (next.action === "practice") {
		// Practice is nearly always on the section just taught; say so when it is.
		const here = next.courseId === link.track.id && next.sectionId === link.section.id;
		return (
			<Button size="sm" data-testid="lesson-next" className="max-w-[18rem]" title={next.label} disabled={starting} onClick={onNext}>
				{starting ? (
					"Starting…"
				) : here ? (
					"Practise this"
				) : (
					<>
						{/* A narrow bar has room for the word only. */}
						<span className="@2xl:hidden">Practise</span>
						<span className="hidden min-w-0 truncate @2xl:inline">{next.label}</span>
					</>
				)}
				{!starting && <ArrowRightIcon className="size-4" />}
			</Button>
		);
	}
	if (!next.href) return null;
	return (
		<Button asChild size="sm" className="max-w-[16rem]">
			<Link href={next.href} data-testid="lesson-next" title={next.label}>
				{/* A narrow bar has room for the word only. */}
				<span className="@xl:hidden">Next</span>
				<span className="hidden min-w-0 truncate @xl:inline">Next: {next.label}</span>
				<ArrowRightIcon className="size-4" />
			</Link>
		</Button>
	);
}

/** What the finish panel is told about a session: its link, and the numbers the server adds. */
export function factsOf(link: LessonLink, facts: LessonFacts | null, today = localDay(new Date())): SetFacts {
	const states = link.workout?.states;
	return {
		role: link.role,
		problem: link.section.kind === "problem",
		label: link.section.label,
		today: facts?.today ?? today,
		nextReviewOn: facts?.nextReviewOn ?? null,
		minutes: facts?.minutes ?? null,
		checks: facts?.checks ?? 0,
		rightFirst: facts?.rightFirst ?? 0,
		firstEver: facts?.firstEver ?? false,
		workoutDone: !link.next && !!states && states.every((s) => s === "done" || s === "rest"),
	};
}

/** The link as it will read once this set is done, for the moment before the server says so. */
export function justDone(link: LessonLink): LessonLink {
	const w = link.workout;
	return {
		...link,
		section: link.role === "lesson" ? { ...link.section, done: true } : link.section,
		workout: w ? { ...w, states: w.states.map((s, i) => (i === w.index ? "done" : s)) as typeof w.states } : null,
	};
}

const nextKind = (link: LessonLink): NextSetKind | null => (link.next ? (link.next.action === "practice" ? "practise" : "learn") : null);

/** The week and the streak for the panel, from the progress the server counts after the save. */
function weekOf(view: ProgressView): { week: WeekDay[]; streak: string } {
	const studied = new Set<string>([view.today]);
	for (const w of view.calendar.weeks) for (const d of w) if (d.level > 0) studied.add(d.day);
	return { week: lastSevenDays(studied, view.today), streak: streakSentence(view.streak) };
}

/** The bar itself: pure props in, markup out (the render-test seam). Nothing for a null link. */
export function LessonBarView({
	link,
	asking = false,
	busy = false,
	starting = false,
	error = null,
	onFinish = () => {},
	onSave = () => {},
	onCancel = () => {},
	onNext = () => {},
	onFinishSet = () => {},
	reviewResult = null,
	judging = false,
	onFinishReview = () => {},
}: {
	link: LessonLink | null;
	/** The takeaway step is showing. */
	asking?: boolean;
	/** The tick is being saved. */
	busy?: boolean;
	/** The next session is being started. */
	starting?: boolean;
	error?: string | null;
	/** "Finish section" was pressed: ask for the takeaway. */
	onFinish?: () => void;
	/** Save the tick, with the takeaway when there is one. */
	onSave?: (takeaway: string) => void;
	/** Leave the takeaway step without saving. */
	onCancel?: () => void;
	/** Start the next step (practice). */
	onNext?: () => void;
	/** "Finish review" or "Finish practice" was pressed: open the finish panel (nothing is saved). */
	onFinishSet?: () => void;
	/** A review's saved or just-judged result. */
	reviewResult?: ReviewOutcome | null;
	/** The helper is judging a review. */
	judging?: boolean;
	/** "Finish review" was pressed. */
	onFinishReview?: () => void;
}) {
	if (!link) return null;
	const problem = link.section.kind === "problem";
	const lesson = link.role === "lesson";
	const takeaway = lesson && !link.section.done && asking;
	return (
		<div data-testid="lesson-bar" data-role={link.role} className="@container border-b border-border">
			<div className="flex min-h-11 items-center gap-3 px-4 py-1.5">
				{/* In a narrow bar the takeaway step takes the whole row. */}
				<div className={`min-w-0 flex-1 items-center gap-2 ${takeaway ? "hidden @2xl:flex" : "flex"}`}>
					<Equipment kind={gearFor(link)} size={28} />
					{/* One line, clipped: the section gives way first. It shortens down to a
					    few words, and when even that does not fit it wraps out of sight
					    (the session's title above names the section too). */}
					<div className="flex h-5 min-w-0 flex-1 flex-wrap content-start items-center gap-x-2 gap-y-4 overflow-hidden text-[13px] leading-5">
						<Link
							href={`/tracks/${encodeURIComponent(link.track.id)}`}
							data-testid="lesson-track"
							className="min-w-0 max-w-full truncate text-muted-foreground hover:text-foreground hover:underline"
						>
							{link.track.title}
						</Link>
						<span className="flex min-w-0 flex-1 basis-28 items-center gap-2">
							<span className="text-muted-foreground" aria-hidden="true">/</span>
							<span data-testid="lesson-section" className="min-w-0 truncate font-semibold">{link.section.label}</span>
						</span>
					</div>
				</div>

				{link.workout && !takeaway && <SetMarks workout={link.workout} />}

				<div className={`flex min-w-0 items-center justify-end gap-3 ${takeaway ? "flex-1 @2xl:max-w-[30rem] @2xl:flex-[3]" : "shrink-0"}`}>
					{lesson && !link.section.done ? (
						takeaway ? (
							<TakeawayStep busy={busy} onSave={onSave} onCancel={onCancel} />
						) : (
							<Button variant="secondary" size="sm" data-testid="lesson-finish" onClick={onFinish}>
								<CheckIcon className="size-4" />
								{problem ? "Mark as solved" : "Finish section"}
							</Button>
						)
					) : lesson ? (
						<>
							<span data-testid="lesson-done" className="flex shrink-0 items-center gap-1 text-[13px] font-semibold text-success">
								<CheckIcon className="size-4" aria-hidden="true" />
								{/* The tick alone says it in a narrow bar that also holds the next step. */}
								<span className={link.next ? "sr-only @md:not-sr-only" : ""}>{problem ? "Solved" : "Finished"}</span>
							</span>
							{link.next ? (
								<NextStep link={link} starting={starting} onNext={onNext} />
							) : (
								<Link href="/" data-testid="lesson-back" className={quietLink}>Back to today</Link>
							)}
						</>
					) : (
						<>
							{link.role === "review" ? (
								reviewResult ? (
									<span data-testid="lesson-review-result" className="min-w-0 truncate text-[13px] text-muted-foreground">
										{reviewResult.verdict ? `${VERDICT_WORD[reviewResult.verdict]} ${reviewResult.note}` : reviewResult.note}
									</span>
								) : judging ? (
									<span data-testid="lesson-judging" className="shrink-0 text-[13px] text-muted-foreground">Checking how it went…</span>
								) : (
									<Button variant="secondary" size="sm" data-testid="lesson-finish-review" onClick={onFinishReview}>
										<CheckIcon className="size-4" />
										Finish review
									</Button>
								)
							) : (
								<Button variant="secondary" size="sm" data-testid="lesson-finish-set" onClick={onFinishSet}>
									<CheckIcon className="size-4" />
									Finish practice
								</Button>
							)}
							{/* Beside a next step the way back waits for a wide bar: Today is in the sidebar too. */}
							<Link href="/" data-testid="lesson-back" className={`${quietLink} ${link.next ? "hidden @4xl:inline" : ""}`}>Back to today</Link>
							<NextStep link={link} starting={starting} onNext={onNext} />
						</>
					)}
				</div>
			</div>
			{error && <StartError className="px-4 pb-2 text-right text-sm text-destructive" message={error} />}
		</div>
	);
}

/** The bar for one session. Nothing shows while it loads, or for a session of no section. */
export function LessonBar({ chatId }: { chatId: string }) {
	const router = useRouter();
	const [link, setLink] = useState<LessonLink | null>(null);
	const [asking, setAsking] = useState(false);
	const [busy, setBusy] = useState(false);
	const [starting, setStarting] = useState(false);
	const [error, setError] = useState<string | null>(null);
	/** The finish panel, once a set is saved: what was written, and the week as the server counts it. */
	const [panel, setPanel] = useState<{ takeaway?: SetTakeaway; facts: SetFacts; link: LessonLink; week: WeekDay[] | null; streak: string | null; ready: boolean } | null>(null);
	/** A review's result (saved, or just judged) and whether the helper is judging now. */
	const [reviewResult, setReviewResult] = useState<ReviewOutcome | null>(null);
	const [judging, setJudging] = useState(false);
	/** Counts panel openings, so a slow answer for an earlier opening is ignored. */
	const opening = useRef(0);

	const load = useCallback(
		async (signal?: AbortSignal, withFacts = false): Promise<{ link: LessonLink | null; facts: LessonFacts | null }> => {
			try {
				// The numbers for the finish panel cost a read of the whole session, so only the panel asks for them.
				const res = await fetch(`/api/chats/${encodeURIComponent(chatId)}/lesson${withFacts ? "?facts=1" : ""}`, { cache: "no-store", signal });
				if (!res.ok) return { link: null, facts: null };
				const body = (await res.json()) as { link?: LessonLink | null; facts?: LessonFacts | null };
				setLink(body.link ?? null);
				return { link: body.link ?? null, facts: body.facts ?? null };
			} catch {
				// The bar is an extra: the session works without it.
				return { link: null, facts: null };
			}
		},
		[chatId],
	);

	useEffect(() => {
		const abort = new AbortController();
		void load(abort.signal);
		return () => abort.abort();
	}, [load]);

	if (!link) return null;

	// The finish panel opens at once with what is known (the piece, the title, the sentence about the section,
	// the takeaway). The numbers and the week arrive when their requests finish and fade in; if they fail the
	// panel simply stays without them. Nothing here saves anything: the tick and the takeaway were saved before.
	const openPanel = (takeaway = "", from: LessonLink = link) => {
		const mine = ++opening.current;
		const known = justDone(from);
		const written: SetTakeaway | undefined = takeaway
			? { text: takeaway, source: known.section.label, trackTitle: known.track.title, gear: trackEquipment(known.track), day: notebookDay(new Date().toISOString()) }
			: undefined;
		setPanel({ takeaway: written, facts: factsOf(known, null), link: known, week: null, streak: null, ready: false });
		void (async () => {
			const [fresh, counted] = await Promise.all([
				load(undefined, true),
				fetch("/api/progress", { cache: "no-store" })
					.then((r) => (r.ok ? (r.json() as Promise<ProgressView>) : null))
					.catch(() => null),
			]);
			if (opening.current !== mine) return;
			const now = fresh.link ?? known;
			setPanel((p) => (p ? { ...p, facts: factsOf(now, fresh.facts, counted?.today), link: now, ...(counted ? weekOf(counted) : { week: null, streak: null }), ready: true } : p));
		})();
	};

	// Save or Skip ticks the section (as Today does), then the finish panel opens.
	const save = async (takeaway: string) => {
		setBusy(true);
		setError(null);
		try {
			const res = await fetch(`/api/courses/${encodeURIComponent(link.track.id)}`, {
				method: "PUT",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ sectionId: link.section.id, done: true, ...(takeaway ? { takeaway } : {}) }),
			});
			if (!res.ok) throw new Error();
			const saved = { ...link, section: { ...link.section, done: true } };
			setAsking(false);
			setLink(saved);
			// Saved: the bar is not busy any more, and the panel does not wait for anything else.
			setBusy(false);
			openPanel(takeaway, saved);
		} catch {
			setError(TICK_FAILURE);
		} finally {
			setBusy(false);
		}
	};

	// Finish review: the helper judges how it went, the bar shows it, and the finish panel opens as it always did.
	const finishReview = async () => {
		setJudging(true);
		setError(null);
		try {
			const res = await fetch(`/api/courses/${encodeURIComponent(link.track.id)}/reviews`, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ sectionId: link.section.id, chatId }),
			});
			if (!res.ok) throw new Error();
			const body = (await res.json()) as { verdict?: ReviewVerdict | null; note?: string };
			setReviewResult({ verdict: body.verdict ?? null, note: typeof body.note === "string" ? body.note : "" });
			setJudging(false);
			openPanel();
		} catch {
			setError("Couldn’t check how it went. Try again.");
			setJudging(false);
		}
	};

	const practise = async () => {
		const next = link.next;
		if (!next || next.action !== "practice") return;
		setStarting(true);
		setError(null);
		try {
			const res = await fetch(`/api/courses/${encodeURIComponent(next.courseId)}`, { cache: "no-store" });
			const course = res.ok ? ((await res.json()) as CourseView) : null;
			const section = course?.chapters.flatMap((c) => c.sections).find((s) => s.id === next.sectionId);
			if (!course || !section) throw new Error();
			router.push(await startCoursePractice(course, section));
		} catch (err) {
			setError(err instanceof Error && parseBudgetRefusal(err.message) ? err.message : START_FAILURE);
			setStarting(false);
		}
	};

	// Leaving the panel. Only the way to Today leaves the flag for the rack there; the next set's own page does not.
	const goNext = async () => {
		const at = panel?.link ?? link;
		if (at.next?.action === "practice") return practise();
		if (at.next?.href) return router.push(at.next.href);
		markJustFinished(setKeyAt(at.workout?.index ?? -1));
		router.push("/");
	};

	return (
		<>
		<LessonBarView
			link={link}
			asking={asking}
			busy={busy}
			starting={starting}
			error={error}
			onFinish={() => {
				setError(null);
				setAsking(true);
			}}
			onSave={(takeaway) => void save(takeaway)}
			onCancel={() => {
				setError(null);
				setAsking(false);
			}}
			onNext={() => void practise()}
			onFinishSet={() => openPanel()}
			reviewResult={reviewResult ?? link.reviewResult ?? null}
			judging={judging}
			onFinishReview={() => void finishReview()}
		/>
		{panel && (
			<SetCompleteDialog
				facts={panel.facts}
				takeaway={panel.takeaway}
				week={panel.week}
				streak={panel.streak}
				next={nextKind(panel.link)}
				busy={starting}
				ready={panel.ready}
				error={error}
				onMain={() => void goNext()}
				onClose={() => setPanel(null)}
			/>
		)}
		</>
	);
}
