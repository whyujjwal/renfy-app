"use client";

/**
 * THE D2L COURSE PAGE (personal "learning" branch): "Dive into Deep
 * Learning" inside the app. One look answers "how far am I, and what's
 * next?": a progress line, the Up next card with a one-click lesson, and
 * every chapter with its sections, ticks and lessons. Ticks are the
 * learner's call; nothing is ticked automatically.
 */
import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckIcon, ExternalLinkIcon, PlayIcon } from "lucide-react";
import { TopBar } from "@/components/top-bar";
import { Button } from "@/components/ui/button";
import { clearOpeningPrompt, stashOpeningPrompt } from "@/components/opening-prompt";
import { lessonPrompt, lessonTitle, sectionLabel, type CourseSectionView, type CourseView } from "@/src/core";

const START_FAILURE = "Couldn’t start the lesson. Try again.";

/**
 * Start a Teach session for one section: create it under its short course
 * title, hand the full lesson prompt to the chat page as its opening
 * message, and remember the session on the section. Returns the chat URL.
 */
export async function startCourseLesson(section: CourseSectionView, fetchLike: typeof fetch = fetch): Promise<string> {
	const res = await fetchLike("/api/chats", {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({ title: lessonTitle(section) }),
	});
	if (!res.ok) throw new Error(START_FAILURE);
	const { id } = (await res.json()) as { id?: unknown };
	if (typeof id !== "string" || !/^[A-Za-z0-9_-]+$/.test(id)) throw new Error(START_FAILURE);
	if (!stashOpeningPrompt(id, lessonPrompt(section))) {
		clearOpeningPrompt(id);
		throw new Error(START_FAILURE);
	}
	// The title already ties the session to its section; saving the id too
	// keeps the tie if the session is renamed later. Best effort.
	await fetchLike("/api/course", {
		method: "PUT",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({ sectionId: section.id, chatId: id }),
	}).catch(() => undefined);
	return `/chat/${id}`;
}

function DoneBox({ section, busy, onToggle }: { section: CourseSectionView; busy: boolean; onToggle: () => void }) {
	return (
		<button
			type="button"
			role="checkbox"
			aria-checked={section.done}
			aria-label={`${sectionLabel(section)}: ${section.done ? "done" : "not done"}`}
			disabled={busy}
			onClick={onToggle}
			className={`flex size-5 shrink-0 items-center justify-center rounded border transition-colors disabled:opacity-50 ${
				section.done
					? "border-primary bg-primary text-primary-foreground"
					: "border-muted-foreground/40 hover:border-foreground"
			}`}
		>
			{section.done && <CheckIcon className="size-3.5" />}
		</button>
	);
}

/** The course body: pure props in, markup out (the render-test seam). */
export function CourseBody({
	view,
	busyId,
	error,
	onToggle,
	onStart,
	onOpen,
}: {
	view: CourseView;
	busyId: string | null;
	error: string | null;
	onToggle: (s: CourseSectionView) => void;
	onStart: (s: CourseSectionView) => void;
	onOpen: (s: CourseSectionView) => void;
}) {
	if (!view.available) {
		return (
			<div data-testid="course-unavailable" className="space-y-2 font-ui text-sm text-muted-foreground">
				<p>The course isn’t available.</p>
				<p className="text-xs">{view.error}</p>
			</div>
		);
	}
	const pct = view.total === 0 ? 0 : Math.round((view.done / view.total) * 100);
	const next = view.next;
	const nextChapter = next?.chapter;
	return (
		<div className="space-y-8">
			<section aria-label="Progress" className="space-y-2">
				<p data-testid="course-progress" className="font-ui text-sm text-muted-foreground">
					{view.done} of {view.total} sections done
				</p>
				<div className="h-1.5 w-full overflow-hidden rounded-full bg-muted" aria-hidden="true">
					<div className="h-full rounded-full bg-primary transition-all" style={{ width: `${pct}%` }} />
				</div>
			</section>

			<section data-testid="course-next" aria-label="Up next" className="rounded-lg border border-border p-5">
				<p className="font-ui text-xs uppercase tracking-widest text-muted-foreground/70">Up next</p>
				{next ? (
					<>
						<h2 className="mt-2 font-title text-2xl tracking-tight">{sectionLabel(next)}</h2>
						<p className="mt-1 font-ui text-xs text-muted-foreground">
							{next.chapter === 0 ? "Front matter" : `Chapter ${next.chapter} · ${next.chapterTitle}`} · about {next.minutes} min of reading
						</p>
						<div className="mt-4 flex flex-wrap items-center gap-2">
							{next.sessions.length > 0 ? (
								<Button data-testid="course-continue" onClick={() => onOpen(next)}>
									<PlayIcon /> Continue lesson
								</Button>
							) : (
								<Button data-testid="course-start" disabled={busyId === next.id} onClick={() => onStart(next)}>
									<PlayIcon /> {busyId === next.id ? "Starting…" : "Start lesson"}
								</Button>
							)}
							{next.sessions.length > 0 && (
								<Button variant="outline" disabled={busyId === next.id} onClick={() => onStart(next)}>
									{busyId === next.id ? "Starting…" : "New lesson"}
								</Button>
							)}
							<Button variant="ghost" disabled={busyId === next.id} onClick={() => onToggle(next)}>
								<CheckIcon /> Mark done
							</Button>
						</div>
					</>
				) : (
					<p className="mt-2 font-title text-2xl tracking-tight">You’ve finished the book.</p>
				)}
				{error && <p role="alert" className="mt-3 font-ui text-xs text-destructive">{error}</p>}
			</section>

			<section aria-label="Chapters" className="space-y-2">
				{view.chapters.map((ch) => (
					<details
						key={ch.chapter}
						open={ch.chapter === nextChapter}
						className="group rounded-lg border border-border"
					>
						<summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 hover:bg-accent/40">
							<span className="font-ui text-xs text-muted-foreground/70 transition-transform group-open:rotate-90">›</span>
							<span className="flex-1 font-prose text-base">
								{ch.chapter === 0 ? ch.title : `${ch.chapter}. ${ch.title}`}
							</span>
							<span className="font-ui text-xs text-muted-foreground">
								{ch.done}/{ch.total}
							</span>
						</summary>
						<ul className="border-t border-border">
							{ch.sections.map((s) => (
								<li
									key={s.id}
									data-testid={`course-section-${s.id}`}
									className="flex items-center gap-3 px-4 py-2 hover:bg-accent/30"
								>
									<DoneBox section={s} busy={busyId === s.id} onToggle={() => onToggle(s)} />
									<span className="w-10 shrink-0 font-ui text-xs text-muted-foreground">{s.chapter === 0 ? "" : s.id}</span>
									<span className={`min-w-0 flex-1 truncate font-prose text-sm ${s.done ? "text-muted-foreground" : ""}`}>
										{s.isIntro ? "Introduction" : s.title}
									</span>
									<span className="hidden shrink-0 font-ui text-xs text-muted-foreground/70 sm:inline">{s.minutes} min</span>
									{s.sessions.length > 0 ? (
										<Button variant="ghost" size="xs" onClick={() => onOpen(s)} title={s.sessions[0]?.title}>
											Open{s.sessions.length > 1 ? ` (${s.sessions.length})` : ""}
										</Button>
									) : (
										<Button variant="ghost" size="xs" disabled={busyId === s.id} onClick={() => onStart(s)}>
											{busyId === s.id ? "Starting…" : "Start"}
										</Button>
									)}
									<a
										href={s.url}
										target="_blank"
										rel="noreferrer"
										aria-label={`${sectionLabel(s)} on d2l.ai`}
										className="shrink-0 text-muted-foreground/60 hover:text-foreground"
									>
										<ExternalLinkIcon className="size-3.5" />
									</a>
								</li>
							))}
						</ul>
					</details>
				))}
			</section>
		</div>
	);
}

export function CoursePage({ initial }: { initial: CourseView }) {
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
			setError("Couldn’t save that tick. Try again.");
		} finally {
			setBusyId(null);
		}
	};

	const start = async (s: CourseSectionView) => {
		setBusyId(s.id);
		setError(null);
		try {
			router.push(await startCourseLesson(s));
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
				<h1 className="min-w-0 truncate font-title text-3xl tracking-tight">{view.title}</h1>
				<a
					href={view.url}
					target="_blank"
					rel="noreferrer"
					className="lh-no-drag ml-auto flex shrink-0 items-center gap-1 rounded-md px-2 py-1 font-ui text-xs text-muted-foreground hover:bg-accent hover:text-foreground"
				>
					d2l.ai <ExternalLinkIcon className="size-3" />
				</a>
			</TopBar>
			<main className="min-h-0 flex-1 overflow-y-auto">
				<div className="mx-auto max-w-3xl px-6 py-8">
					<CourseBody view={view} busyId={busyId} error={error} onToggle={toggle} onStart={start} onOpen={open} />
				</div>
			</main>
		</div>
	);
}
