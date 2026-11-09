/**
 * THE BOOK STRIP (Renfy): the whole book as one line of marks, one per
 * section, grouped by chapter like the edge of a tabbed textbook. Read
 * sections are blue, the next one stands taller in ink, the rest wait.
 * Chapter numbers sit under their groups so the strip doubles as a map.
 */
import type { CourseChapterView } from "@/src/core";

export function BookStrip({ chapters, nextId }: { chapters: readonly CourseChapterView[]; nextId: string | null }) {
	const total = chapters.reduce((n, ch) => n + ch.total, 0);
	const done = chapters.reduce((n, ch) => n + ch.done, 0);
	return (
		<div
			role="img"
			aria-label={`${done} of ${total} sections read`}
			data-testid="book-strip"
			className="flex w-full items-start gap-[5px]"
		>
			{chapters.map((ch) => (
				<div
					key={ch.chapter}
					className="flex min-w-[18px] flex-col gap-1.5"
					style={{ flexGrow: ch.total, flexBasis: 0 }}
					title={`${ch.chapter === 0 ? ch.title : `Chapter ${ch.chapter}, ${ch.title}`}: ${ch.done} of ${ch.total} read`}
				>
					<div className="flex h-7 items-end gap-px">
						{ch.sections.map((s) => (
							<span
								key={s.id}
								className={
									s.id === nextId
										? "h-7 flex-1 rounded-[2px] bg-foreground/70"
										: s.done
											? "h-4 flex-1 rounded-[2px] bg-primary"
											: "h-4 flex-1 rounded-[2px] bg-border"
								}
							/>
						))}
					</div>
					<span className="text-[11px] leading-none tabular-nums text-muted-foreground">{ch.chapter === 0 ? "" : ch.chapter}</span>
				</div>
			))}
		</div>
	);
}
