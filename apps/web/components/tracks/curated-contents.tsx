"use client";

/**
 * What is inside a curated track, before the learner adds it: the material it is built on, and its
 * chapters with their sections. Shared by the track's page (/tracks/curated/<id>) and the welcome
 * picker's dialog. Props in, markup out; CuratedPreview fetches for the dialog.
 */
import { useId, useState } from "react";
import { ChevronRight, ExternalLink } from "lucide-react";
import { useEndpoint } from "@renfy/client/react";
import { MATERIAL_KIND_WORDS, type LibraryChapterView, type LibraryEntry, type LibraryMaterialView, type LibraryTrackView } from "@renfy/core/course-library";
import { entryScale, entryShelfLine } from "@renfy/core/track-shelf";
import { Button, Chip, buttonClass } from "@/components/ui";
import { cn } from "@/lib/cn";
import { hostOf, minutesText, safeUrl } from "./track-utils";

const DIFFICULTY = { easy: "Easy", medium: "Medium", hard: "Hard" } as const;
const sectionTitle = "font-display text-xl font-medium leading-tight tracking-[-0.015em]";
const panel = "overflow-hidden rounded-[14px] border border-border bg-card";
const REL = "noopener noreferrer";

const capital = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const count = (n: number, unit: "section" | "problem") => `${n} ${unit}${n === 1 ? "" : "s"}`;

/** "Book, Marijn Haverbeke, free": what a material is, who wrote it, and whether it costs money. */
export function materialLine(m: Pick<LibraryMaterialView, "kind" | "author" | "free">): string {
	return [capital(MATERIAL_KIND_WORDS[m.kind] ?? "material"), m.author, m.free ? "free" : "may cost money"].filter(Boolean).join(", ");
}

/** Level and shelf, the size, and what to know first, as lines: the welcome picker's dialog. */
export function CuratedFacts({ entry, className }: { entry: LibraryEntry; className?: string }) {
	const shelf = entryShelfLine(entry);
	return (
		<span className={cn("block text-base", className)}>
			<span className="flex flex-wrap gap-x-4 gap-y-1">
				{shelf ? <span className="font-medium text-primary">{shelf}</span> : null}
				<span>{entryScale(entry)}</span>
			</span>
			{entry.prerequisites ? <span className="mt-1 block">Know first: {entry.prerequisites}</span> : null}
		</span>
	);
}

/** Every material the track is built on, in one hairline list, each opening in a new tab. */
function Materials({ view, level }: { view: LibraryTrackView; level: 2 | 3 }) {
	const H = `h${level}` as "h2" | "h3";
	return (
		<section aria-label="Built on">
			<H className={sectionTitle}>Built on</H>
			<ul className={cn(panel, "mt-3 divide-y divide-border")}>
				{view.materials.map((m) => {
					const href = safeUrl(m.url);
					const inner = (
						<>
							<span className="min-w-0 flex-1">
								<span className="block text-base font-medium">{m.title}</span>
								<span className="block text-sm text-muted-foreground">{materialLine(m)}</span>
								{m.why ? <span className="mt-0.5 block text-sm text-muted-foreground">{m.why}</span> : null}
							</span>
							{href ? <ExternalLink className="mt-1.5 size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" /> : null}
						</>
					);
					return (
						<li key={m.id}>
							{href ? (
								<a href={href} target="_blank" rel={REL} className="flex items-start gap-3 px-4 py-3 outline-offset-[-2px] transition-colors hover:bg-accent">
									{inner}
								</a>
							) : (
								<div className="flex items-start gap-3 px-4 py-3">{inner}</div>
							)}
						</li>
					);
				})}
			</ul>
		</section>
	);
}

/** One chapter: a header row that opens and closes it, and its sections under it in the same panel. */
function Chapter({ chapter: ch, unit, startOpen }: { chapter: LibraryChapterView; unit: "section" | "problem"; startOpen: boolean }) {
	const [open, setOpen] = useState(startOpen);
	const listId = useId();
	const numbered = ch.chapter !== 0;
	return (
		<li>
			<button
				type="button"
				aria-expanded={open}
				aria-controls={listId}
				onClick={() => setOpen((o) => !o)}
				className="flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left outline-offset-[-2px] transition-colors hover:bg-accent"
			>
				<span className="flex size-8 shrink-0 items-center justify-center rounded-[9px] bg-secondary font-mono text-xs tabular-nums">{numbered ? ch.chapter : "-"}</span>
				<span className="min-w-0 flex-1 font-display text-base font-medium leading-snug tracking-[-0.01em]">{ch.title}</span>
				<span className="shrink-0 text-right font-mono text-xs tabular-nums text-muted-foreground">{count(ch.sections.length, unit)}</span>
				<ChevronRight className={cn("size-4 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none", open && "rotate-90")} aria-hidden="true" />
			</button>
			{open ? (
				<ul id={listId} className="divide-y divide-border border-t border-border">
					{ch.sections.map((s) => {
						const problem = s.kind === "problem";
						const href = safeUrl(s.url);
						const host = href ? hostOf(href) : "";
						const name = s.isIntro ? "Introduction" : s.title;
						return (
							<li key={s.id} className="flex items-center gap-2 py-2 pl-4 pr-2 sm:pl-[60px]">
								<span className="min-w-0 flex-1 py-0.5">
									<span className="block text-base leading-snug">
										{numbered ? <span className="mr-2 font-mono text-xs tabular-nums text-muted-foreground">{s.id}</span> : null}
										{name}
									</span>
									<span className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-muted-foreground">
										<span className="font-mono text-xs tabular-nums">{minutesText(s.minutes)}</span>
										{s.where ? <span>{s.where}</span> : null}
										{problem && s.difficulty ? <Chip className="px-2 py-0 text-[12px]">{DIFFICULTY[s.difficulty]}</Chip> : null}
									</span>
								</span>
								{href ? (
									<a
										href={href}
										target="_blank"
										rel={REL}
										aria-label={`Open ${problem ? "problem" : "material"}: ${name}${host ? ` on ${host}` : ""}`}
										className={buttonClass("ghost", "sm", "shrink-0 text-muted-foreground hover:text-foreground")}
									>
										Open
										<ExternalLink aria-hidden="true" />
									</a>
								) : null}
							</li>
						);
					})}
				</ul>
			) : null}
		</li>
	);
}

/**
 * "Built on" and "What you will study". `level` is the heading level of the two parts. The track's
 * page names a lone source in its facts, so it leaves out `materials` there.
 */
export function CuratedContents({ view, level = 2, materials = true }: { view: LibraryTrackView; level?: 2 | 3; materials?: boolean }) {
	const H = `h${level}` as "h2" | "h3";
	return (
		<div className="space-y-9">
			{materials && view.materials.length > 0 ? <Materials view={view} level={level} /> : null}
			<section aria-label="What you will study">
				<H className={sectionTitle}>What you will study</H>
				<p className="mt-1 text-sm text-muted-foreground">Links open the material in a new tab.</p>
				<ol className={cn(panel, "mt-3 divide-y divide-border")}>
					{view.chapters.map((ch, i) => (
						<Chapter key={ch.chapter} chapter={ch} unit={view.entry.unit} startOpen={i === 0} />
					))}
				</ol>
			</section>
		</div>
	);
}

/** The contents of one curated track, fetched, for the welcome picker's dialog. */
export function CuratedPreview({ id }: { id: string }) {
	const track = useEndpoint("libraryTrack", { params: { id } });
	if (track.isPending) {
		return (
			<p role="status" className="text-base text-muted-foreground">
				Loading what is in it
			</p>
		);
	}
	if (track.isError || !track.data) {
		const gone = (track.error as { status?: number } | null)?.status === 404;
		return gone ? (
			<p className="text-base text-muted-foreground">That track was not found.</p>
		) : (
			<div className="space-y-3">
				<p className="text-base text-muted-foreground">The contents did not load. Check your connection and try once more.</p>
				<Button variant="secondary" onClick={() => void track.refetch()}>
					Try again
				</Button>
			</div>
		);
	}
	return (
		<div className="space-y-6">
			<CuratedFacts entry={track.data.entry} />
			<CuratedContents view={track.data} level={3} />
		</div>
	);
}
