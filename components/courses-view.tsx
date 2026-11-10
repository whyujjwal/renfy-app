"use client";

/**
 * THE TRACKS PAGE (Renfy mind gym): the shelf. A stage with the learner's own
 * track objects standing together and the way to add another, then one tile
 * per track (its object, progress, what's next), the ready-made tracks, and
 * the archived ones.
 */
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRightIcon, PlusIcon } from "lucide-react";
import { TopBar } from "@/components/top-bar";
import { Button } from "@/components/ui/button";
import { Equipment } from "@/components/gym/equipment-img";
import { gymVar, trackEquipment, type EquipmentKind, type GymColor } from "@/components/gym/palette";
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
	/** "problem" for a practice track: its object is the cube. */
	unit?: "section" | "problem";
}

const sectionTitle = "font-display text-[19px] font-bold leading-tight";
const tile = "flex h-full flex-col rounded-2xl border border-border bg-card p-5";
const tileTitle = "font-display mt-3 line-clamp-2 text-[19px] font-bold leading-[1.2]";

type Gear = { kind: EquipmentKind; color: GymColor };

/** Up to three objects standing together: the first is the largest (in the middle when there are three). */
function StageObjects({ gear }: { gear: readonly Gear[] }) {
	const [first, second, third] = gear;
	if (!first) return null;
	const left = third ? second : undefined;
	const right = third ?? second;
	// Below the text on a phone (sized to the row); beside it from lg up (fixed sizes, so the text keeps its room).
	const small = "h-auto w-[27%] max-w-[132px] lg:w-[88px] xl:w-[132px]";
	return (
		<div className="relative z-10 flex items-end justify-center lg:justify-end xl:pr-4" aria-hidden="true">
			{left && <Equipment kind={left.kind} color={left.color} size={132} className={`${small} -mr-[3%] lg:-mr-2`} />}
			<Equipment kind={first.kind} color={first.color} size={200} className="rf-float relative z-10 h-auto w-[40%] max-w-[200px] lg:w-[132px] xl:w-[200px]" />
			{right && <Equipment kind={right.kind} color={right.color} size={132} className={`${small} -ml-[3%] lg:-ml-2`} />}
		</div>
	);
}

/** What a tile says under its bar: the count, reviews due, and what's next. */
function TileProgress({ course, color }: { course: CourseRow; color: GymColor }) {
	const pct = course.total === 0 ? 0 : (course.done / course.total) * 100;
	const finished = course.total > 0 && course.done === course.total;
	return (
		<span className="mt-auto block pt-5">
			<span className="block h-1.5 overflow-hidden rounded-full bg-secondary" aria-hidden="true">
				<span className="block h-full rounded-full" style={{ width: `${pct}%`, background: gymVar(color) }} />
			</span>
			<span className="mt-2 flex items-baseline justify-between gap-3 text-[12.5px] text-muted-foreground">
				<span className="shrink-0 tabular-nums">
					{course.done} of {course.total}
				</span>
				{course.dueReviews > 0 && (
					<span className="truncate">
						{course.dueReviews} {course.dueReviews === 1 ? "review" : "reviews"} due
					</span>
				)}
			</span>
			<span className="mt-1.5 block truncate text-[13.5px] font-medium">
				{finished ? "Finished" : course.nextTitle ? `Next: ${course.nextTitle}` : "Nothing planned yet"}
			</span>
		</span>
	);
}

/** One track on the shelf. The whole tile opens the track; an archived one offers Bring back instead. */
function CourseTile({ course, busy, onRestore }: { course: CourseRow; busy: boolean; onRestore?: () => void }) {
	const gear = trackEquipment(course);
	const href = `/tracks/${encodeURIComponent(course.id)}`;
	if (onRestore) {
		return (
			<li data-testid={`course-row-${course.id}`} className={tile}>
				<Equipment kind={gear.kind} color={gear.color} size={88} className="-ml-2 opacity-70" />
				<Link href={href} className={`${tileTitle} hover:underline`}>
					{course.title}
				</Link>
				<TileProgress course={course} color={gear.color} />
				<Button size="sm" variant="secondary" className="mt-4 self-start" disabled={busy} onClick={onRestore}>
					{busy ? "Bringing back…" : "Bring back"}
				</Button>
			</li>
		);
	}
	return (
		<li data-testid={`course-row-${course.id}`}>
			<Link href={href} className={`${tile} transition-colors hover:bg-accent`}>
				<Equipment kind={gear.kind} color={gear.color} size={88} className="-ml-2" />
				<span className={tileTitle}>{course.title}</span>
				<TileProgress course={course} color={gear.color} />
			</Link>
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
	// With no tracks yet the stage shows what a track can be: a book to read, a cube to solve.
	const gear: Gear[] = active.length > 0 ? active.slice(0, 3).map((c) => trackEquipment(c)) : [{ kind: "bookClosed", color: "cobalt" }, { kind: "cube", color: "cobalt" }];
	return (
		<div className="space-y-9">
			<section className="rf-stage rf-lanes">
				<div className="relative grid items-center gap-x-8 gap-y-6 p-6 sm:p-8 lg:grid-cols-[minmax(0,1fr)_auto] lg:p-10">
					<div className="relative z-10">
						<h1 className="font-display text-[40px] font-bold leading-[1.02] sm:text-[46px]">Your tracks</h1>
						<p className="mt-3 max-w-[26rem] text-base text-muted-foreground">
							{active.length === 0
								? "No tracks yet. Tell Renfy what you want to learn. It finds the best material and plans the track with you."
								: `${active.length} ${active.length === 1 ? "track" : "tracks"}, ${readingLeft(minutes)} of study left.`}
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
					<StageObjects gear={gear} />
				</div>
			</section>

			{error && <p role="alert" className="px-1 text-sm text-destructive">{error}</p>}

			{active.length > 0 && (
				<ul aria-label="Your tracks" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
					{active.map((c) => <CourseTile key={c.id} course={c} busy={busyId === c.id} />)}
				</ul>
			)}

			{library.length > 0 && (
				<section aria-label="Ready-made tracks">
					<div className="px-1">
						<h2 className={sectionTitle}>Ready-made tracks</h2>
						<p className="mt-1 text-sm text-muted-foreground">Planned already. Add one and start today.</p>
					</div>
					<ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
						{library.map((entry) => {
							const g = trackEquipment({ id: entry.id });
							const adding = busyId === `library:${entry.id}`;
							return (
								<li key={entry.id} data-testid={`library-${entry.id}`} className={tile}>
									<Equipment kind={g.kind} color={g.color} size={88} className="-ml-2" />
									<span className={tileTitle}>{entry.title}</span>
									{entry.summary && <span className="mt-1.5 line-clamp-3 text-[13.5px] text-muted-foreground">{entry.summary}</span>}
									<span className="mt-auto flex items-center justify-between gap-3 pt-5">
										<span className="text-[12.5px] text-muted-foreground">
											{entry.sections} sections, about {entry.hours} {entry.hours === 1 ? "hour" : "hours"}
										</span>
										<Button size="sm" variant="secondary" disabled={adding} onClick={() => onAdd(entry.id)}>
											{adding ? "Adding…" : "Add"}
										</Button>
									</span>
								</li>
							);
						})}
					</ul>
				</section>
			)}

			{archived.length > 0 && (
				<details data-testid="archived-courses" className="group">
					<summary tabIndex={0} className="flex w-fit cursor-pointer list-none items-center gap-1.5 rounded-lg px-1 text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground [&::-webkit-details-marker]:hidden">
						<ChevronRightIcon className="size-4 transition-transform group-open:rotate-90" aria-hidden="true" />
						Archived ({archived.length})
					</summary>
					<ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
						{archived.map((c) => <CourseTile key={c.id} course={c} busy={busyId === c.id} onRestore={() => onRestore(c.id)} />)}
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
				<span className="text-sm font-semibold">Tracks</span>
			</TopBar>
			<main className="min-h-0 flex-1 overflow-y-auto">
				<div className="rf-page mx-auto max-w-[72rem] px-4 pb-12 sm:px-6">
					<CoursesBody courses={courses} library={initial.library} busyId={busyId} error={error} onAdd={(id) => void add(id)} onRestore={(id) => void restore(id)} />
				</div>
			</main>
		</div>
	);
}
