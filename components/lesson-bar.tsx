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
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRightIcon, CheckIcon } from "lucide-react";
import { START_FAILURE, startCoursePractice } from "@/components/course-actions";
import { Equipment } from "@/components/gym/equipment-img";
import type { EquipmentKind } from "@/components/gym/palette";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StartError } from "@/components/budget-notice";
import { parseBudgetRefusal, TAKEAWAY_MAX, type CourseView, type LessonLink } from "@/src/core";

const TICK_FAILURE = "That tick wasn’t saved. Try again.";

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

	const load = useCallback(
		async (signal?: AbortSignal) => {
			try {
				const res = await fetch(`/api/chats/${encodeURIComponent(chatId)}/lesson`, { cache: "no-store", signal });
				if (!res.ok) return;
				const body = (await res.json()) as { link?: LessonLink | null };
				setLink(body.link ?? null);
			} catch {
				// The bar is an extra: the session works without it.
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

	// Save or Skip ticks the section (as Today does), then the bar offers the next step.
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
			setAsking(false);
			setLink({ ...link, section: { ...link.section, done: true } });
			await load();
		} catch {
			setError(TICK_FAILURE);
		} finally {
			setBusy(false);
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

	return (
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
		/>
	);
}
