"use client";

/**
 * THE TRACKS PAGE (Renfy): every track the learner is on, the way to
 * add a new one (the track designer), the ready-made tracks, and the
 * archived ones. Rows, not a card grid: title, progress, what's next.
 */
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PlusIcon } from "lucide-react";
import { TopBar } from "@/components/top-bar";
import { Button } from "@/components/ui/button";
import { readingLeft } from "@/components/course-view";
import type { CourseOrigin, LibraryEntry } from "@/src/core";

/** One row of the courses list (mirrors src/server/courses.ts CourseSummary). */
export interface CourseRow {
	id: string;
	code: string;
	title: string;
	origin: CourseOrigin;
	done: number;
	total: number;
	nextId: string | null;
	nextTitle: string | null;
	minutesLeft: number;
	dueReviews: number;
	lastActive: string | null;
	archived: boolean;
}

function CourseLine({ course, busy, onRestore }: { course: CourseRow; busy: boolean; onRestore?: () => void }) {
	const pct = course.total === 0 ? 0 : (course.done / course.total) * 100;
	const finished = course.total > 0 && course.done === course.total;
	return (
		<li data-testid={`course-row-${course.id}`} className="flex items-center gap-4 px-5 py-4">
			<span className="min-w-0 flex-1">
				<Link href={`/tracks/${encodeURIComponent(course.id)}`} className="block truncate text-[15px] font-semibold hover:text-primary">
					{course.title}
				</Link>
				<span className="mt-0.5 block truncate text-[13px] text-muted-foreground">
					{finished ? "Finished" : course.nextTitle ? `Next: ${course.nextTitle}` : "Nothing planned yet"}
					{course.dueReviews > 0 && `. ${course.dueReviews} ${course.dueReviews === 1 ? "review" : "reviews"} due`}
				</span>
				<span className="mt-2 flex items-center gap-3">
					<span className="h-1.5 flex-1 overflow-hidden rounded-full bg-border" aria-hidden="true">
						<span className="block h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
					</span>
					<span className="shrink-0 text-[12px] tabular-nums text-muted-foreground">
						{course.done} of {course.total}
					</span>
				</span>
			</span>
			{onRestore ? (
				<Button size="sm" variant="secondary" disabled={busy} onClick={onRestore}>
					{busy ? "Bringing back…" : "Bring back"}
				</Button>
			) : (
				<Button asChild size="sm" variant="secondary">
					<Link href={`/tracks/${encodeURIComponent(course.id)}`}>{course.done === 0 ? "Open" : "Continue"}</Link>
				</Button>
			)}
		</li>
	);
}

/** The courses list: pure props in, markup out (the render-test seam). */
export function CoursesBody({
	courses,
	library,
	busyId,
	error,
	onAdd,
	onRestore,
}: {
	courses: readonly CourseRow[];
	library: readonly LibraryEntry[];
	busyId: string | null;
	error: string | null;
	onAdd: (libraryId: string) => void;
	onRestore: (courseId: string) => void;
}) {
	const active = courses.filter((c) => !c.archived);
	const archived = courses.filter((c) => c.archived);
	const minutes = active.reduce((sum, c) => sum + c.minutesLeft, 0);
	return (
		<div className="space-y-8">
			<header className="flex flex-wrap items-end justify-between gap-4">
				<div className="space-y-1">
					<h1 className="font-title text-[34px]">Your tracks</h1>
					<p className="text-sm text-muted-foreground">
						{active.length === 0
							? "Tell Renfy what you want to learn. It finds the best material and plans the track with you."
							: `${active.length} ${active.length === 1 ? "track" : "tracks"}, ${readingLeft(minutes)} of study left.`}
					</p>
				</div>
				<div className="flex flex-wrap items-center gap-2">
					<Button asChild variant="secondary">
						<Link href="/tracks/import">Import a list</Link>
					</Button>
					<Button asChild>
						<Link href="/tracks/new">
							<PlusIcon className="size-4" />
							Add a track
						</Link>
					</Button>
				</div>
			</header>

			{error && <p role="alert" className="text-sm text-destructive">{error}</p>}

			{active.length > 0 ? (
				<ul aria-label="Your tracks" className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
					{active.map((c) => <CourseLine key={c.id} course={c} busy={busyId === c.id} />)}
				</ul>
			) : (
				<div className="rounded-2xl border border-dashed border-border bg-card p-8 text-center">
					<p className="text-base font-semibold">No tracks yet</p>
					<p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
						Say what you want to learn and how much time you have. Renfy looks for the best books, courses and videos, and turns them into a plan.
					</p>
					<Button asChild className="mt-4">
						<Link href="/tracks/new">Design my first track</Link>
					</Button>
				</div>
			)}

			{library.length > 0 && (
				<section aria-label="Ready-made tracks" className="space-y-3">
					<div>
						<h2 className="text-base font-semibold">Ready-made tracks</h2>
						<p className="text-sm text-muted-foreground">Planned already. Add one and start today.</p>
					</div>
					<ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
						{library.map((entry) => (
							<li key={entry.id} data-testid={`library-${entry.id}`} className="flex items-center gap-4 px-5 py-4">
								<span className="min-w-0 flex-1">
									<span className="block text-[15px] font-semibold">{entry.title}</span>
									{entry.summary && <span className="mt-0.5 block text-[13px] text-muted-foreground">{entry.summary}</span>}
									<span className="mt-0.5 block text-[13px] text-muted-foreground">
										{entry.sections} sections, about {entry.hours} {entry.hours === 1 ? "hour" : "hours"}
									</span>
								</span>
								<Button size="sm" variant="secondary" disabled={busyId === `library:${entry.id}`} onClick={() => onAdd(entry.id)}>
									{busyId === `library:${entry.id}` ? "Adding…" : "Add"}
								</Button>
							</li>
						))}
					</ul>
				</section>
			)}

			{archived.length > 0 && (
				<details data-testid="archived-courses" className="group">
					<summary className="cursor-pointer text-sm font-medium text-muted-foreground hover:text-foreground">
						Archived ({archived.length})
					</summary>
					<ul className="mt-3 divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
						{archived.map((c) => <CourseLine key={c.id} course={c} busy={busyId === c.id} onRestore={() => onRestore(c.id)} />)}
					</ul>
				</details>
			)}
		</div>
	);
}

export function CoursesPage({ initial }: { initial: { courses: CourseRow[]; library: LibraryEntry[] } }) {
	const router = useRouter();
	const [courses, setCourses] = useState(initial.courses);
	const [busyId, setBusyId] = useState<string | null>(null);
	const [error, setError] = useState<string | null>(null);

	const add = async (libraryId: string) => {
		setBusyId(`library:${libraryId}`);
		setError(null);
		try {
			const res = await fetch("/api/courses", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ libraryId }) });
			if (!res.ok) throw new Error();
			const { id } = (await res.json()) as { id: string };
			router.push(`/tracks/${encodeURIComponent(id)}`);
		} catch {
			setError("That track wasn’t added. Try again.");
			setBusyId(null);
		}
	};

	const restore = async (courseId: string) => {
		setBusyId(courseId);
		setError(null);
		try {
			const res = await fetch(`/api/courses/${encodeURIComponent(courseId)}`, {
				method: "PATCH",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ archived: false }),
			});
			if (!res.ok) throw new Error();
			setCourses((list) => list.map((c) => (c.id === courseId ? { ...c, archived: false } : c)));
		} catch {
			setError("That track wasn’t brought back. Try again.");
		} finally {
			setBusyId(null);
		}
	};

	return (
		<div className="flex h-dvh flex-col">
			<TopBar>
				<span className="text-sm font-medium text-muted-foreground">Tracks</span>
			</TopBar>
			<main className="min-h-0 flex-1 overflow-y-auto">
				<div className="mx-auto max-w-[48rem] px-6 py-10">
					<CoursesBody courses={courses} library={initial.library} busyId={busyId} error={error} onAdd={(id) => void add(id)} onRestore={(id) => void restore(id)} />
				</div>
			</main>
		</div>
	);
}
