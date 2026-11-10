/**
 * THE CHAPTER STRIP (Renfy mind gym): the whole track as one line of marks,
 * one per section, grouped by chapter like the edge of a tabbed textbook.
 * Finished sections take the track's colour, the next one stands taller in
 * ink, the rest wait. Chapter numbers sit under their groups so the strip
 * doubles as a map.
 *
 * A long track (a book) is thin upright marks: one row that fills a wide
 * page; on a narrower one the marks keep a fixed size and the chapters wrap
 * onto more rows, so it never scrolls sideways. A short track is one row of
 * low, wide segments at any width.
 */
import type { CSSProperties } from "react";
import { gymVar, type GymColor } from "@/components/gym/palette";
import type { CourseChapterView } from "@/src/core";

/** Up to this many sections, the marks are wide enough to read as one segmented bar. */
const SPARSE_MAX = 40;

export function BookStrip({
	chapters,
	nextId,
	color = "cobalt",
	label,
}: {
	chapters: readonly CourseChapterView[];
	nextId: string | null;
	/** The track's colour, for the finished marks. */
	color?: GymColor;
	/** What the strip says to a screen reader ("13 of 189 sections read"). */
	label?: string;
}) {
	const total = chapters.reduce((n, ch) => n + ch.total, 0);
	const done = chapters.reduce((n, ch) => n + ch.done, 0);
	// A short track is one row of low, wide segments at any width. A long one is
	// thin upright marks: one row on a wide page, wrapped rows on a narrow one.
	const sparse = total <= SPARSE_MAX;
	return (
		<div
			role="img"
			aria-label={label ?? `${done} of ${total} sections read`}
			data-testid="book-strip"
			className={sparse ? "flex w-full items-start gap-x-2.5" : "flex w-full flex-wrap items-start gap-x-2 gap-y-3 xl:flex-nowrap xl:gap-x-1.5"}
		>
			{chapters.map((ch) => {
				const current = ch.sections.some((s) => s.id === nextId);
				return (
					<div
						key={ch.chapter}
						data-chapter={ch.chapter}
						className={sparse ? "flex min-w-0 flex-[var(--n)_1_0px] flex-col gap-1.5" : "flex flex-col gap-1.5 xl:min-w-0 xl:flex-[var(--n)_1_0px]"}
						style={{ "--n": ch.total } as CSSProperties}
						title={`${ch.chapter === 0 ? ch.title : `${ch.chapter}. ${ch.title}`}: ${ch.done} of ${ch.total}`}
					>
						<div className={sparse ? "flex h-4 items-center gap-[3px]" : "flex h-7 items-end gap-[2px] xl:gap-px"}>
							{ch.sections.map((s) => {
								const state = s.id === nextId ? "next" : s.done ? "done" : "todo";
								const shape = sparse
									? `min-w-0 flex-1 rounded-full ${state === "next" ? "h-3" : "h-2"}`
									: `w-1 rounded-[2px] xl:w-auto xl:min-w-0 xl:flex-1 ${state === "next" ? "h-7" : "h-4"}`;
								return (
									<span
										key={s.id}
										data-state={state}
										className={`${shape} ${state === "next" ? "bg-foreground" : state === "todo" ? "bg-input" : ""}`}
										style={state === "done" ? { background: gymVar(color) } : undefined}
									/>
								);
							})}
						</div>
						<span className={`text-[11px] leading-none tabular-nums ${current ? "font-bold text-foreground" : "text-muted-foreground"}`}>
							{ch.chapter === 0 ? "\u00a0" : ch.chapter}
						</span>
					</div>
				);
			})}
		</div>
	);
}
