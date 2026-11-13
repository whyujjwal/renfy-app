"use client";

import { ArrowLeft, ArrowRight } from "lucide-react";
import { useState, type Ref } from "react";
import type { BudgetNotice } from "@renfy/core/budget";
import type { LibraryEntry } from "@renfy/core/course-library";
import { levelGroups, entryShelfLine, type ShelfFilter } from "@renfy/core/track-shelf";
import { TRACK_COLOR_NAMES, type TrackColorName } from "@renfy/tokens";
import { ShelfFilters } from "@/components/tracks/shelf-filters";
import { cn } from "@/lib/cn";
import { Button, Dialog, Equipment, Input, TrackCover } from "@/components/ui";
import { CuratedPreview } from "@/components/tracks/curated-contents";
import { StartError } from "@/components/today/start-error";
import { LEARNER_NAME_MAX, shelfSizeParts, welcomeTitle } from "./words";

/** Two steps: a name, then a first track. Finishing adds the track and lands on Tracks. */
export type WelcomeStep = 1 | 2;
const STEPS = 2;

/** The colour of the n-th card on the shelf. */
export function shelfColor(index: number): TrackColorName {
	return TRACK_COLOR_NAMES[index % TRACK_COLOR_NAMES.length]!;
}

/** "Step 1 of 2" with a mark per step: a place in a short path, not a number to look at. */
function StepMarks({ step }: { step: WelcomeStep }) {
	return (
		<div data-testid="welcome-steps" role="img" aria-label={`Step ${step} of ${STEPS}`} className="flex items-center gap-1.5">
			{([1, 2] as const).map((n) => (
				<span key={n} className={cn("h-1.5 w-8 rounded-full", n <= step ? "bg-primary" : "bg-border")} />
			))}
		</div>
	);
}

/** The picture beside the words: it pictures the step and follows what the learner has chosen. */
function Piece({ step, picked }: { step: WelcomeStep; picked: LibraryEntry | null }) {
	if (step === 1) {
		// One open book: learning something, not a row of daily sets.
		return (
			<span data-testid="welcome-book" className="block">
				<Equipment kind="book" size={164} className="max-sm:!size-32" />
			</span>
		);
	}
	if (!picked) {
		return (
			<div data-testid="welcome-books" className="flex items-end gap-1 sm:gap-2">
				{(["cobalt", "coral", "mint"] as const).map((c) => (
					<Equipment key={c} kind={`book-closed-${c}`} size={100} className="max-sm:!size-14" />
				))}
			</div>
		);
	}
	// The chosen track stands as its cover, a paperback on its end.
	return (
		<span data-testid="welcome-picked-cover" className="block">
			<TrackCover id={picked.id} variant="thumb" size={{ w: 114, h: 150 }} className="rounded-[8px] max-sm:!h-20 max-sm:!w-[61px] max-sm:rounded-[5px]" />
		</span>
	);
}

/** One curated track on the shelf: what it is, how hard, and what a learner needs first. The card is a choice; "See what is in it" is its own control beside it. */
function ShelfCard({ entry, selected, onSelect, onPreview }: { entry: LibraryEntry; selected: boolean; onSelect: () => void; onPreview: () => void }) {
	const size = shelfSizeParts(entry);
	return (
		<div className={cn("flex h-full w-full flex-col rounded-[14px] border transition-colors", selected ? "border-primary bg-brand-soft ring-2 ring-primary/30" : "border-border bg-card")}>
			<button
				type="button"
				aria-pressed={selected}
				data-testid={`shelf-${entry.id}`}
				onClick={onSelect}
				className={cn("flex min-h-24 w-full flex-1 items-start gap-3 rounded-t-[14px] p-3.5 pb-2 text-left transition-colors", !selected && "hover:bg-accent")}
			>
				<TrackCover id={entry.id} variant="thumb" className="shrink-0" />
				<span className="min-w-0 flex-1">
					<span className="block text-base font-medium leading-snug">{entry.title}</span>
					{entryShelfLine(entry) ? <span className="mt-0.5 block text-sm font-medium text-primary">{entryShelfLine(entry)}</span> : null}
					{entry.summary ? <span className="mt-0.5 line-clamp-3 text-sm text-muted-foreground">{entry.summary}</span> : null}
					{entry.prerequisites ? <span className="mt-1 block text-sm text-muted-foreground">Know first: {entry.prerequisites}</span> : null}
					<span className="mt-1 block text-sm text-muted-foreground">
						{size.count}, <span className="whitespace-nowrap">{size.time}</span>
					</span>
				</span>
			</button>
			<div className="px-2.5 pb-2">
				<Button size="sm" variant="ghost" aria-label={`See what is in ${entry.title}`} onClick={onPreview}>
					See what is in it
				</Button>
			</div>
		</div>
	);
}

export interface WelcomePanelProps {
	step: WelcomeStep;
	name: string;
	onName: (name: string) => void;
	shelf: readonly LibraryEntry[];
	shelfFailed?: boolean;
	onRetryShelf?: () => void;
	pickedId: string | null;
	onPick: (id: string) => void;
	busy: boolean;
	error: string | null;
	errorNotice?: BudgetNotice | null;
	canGoBack: boolean;
	onBack: () => void;
	onNext: () => void;
	/** Add the picked track and go to Tracks. */
	onFinish: () => void;
	titleRef?: Ref<HTMLHeadingElement>;
}

/** The welcome: one panel, two steps. Pure props in, markup out. */
export function WelcomePanel(p: WelcomePanelProps) {
	const { step, shelf } = p;
	const picked = shelf.find((e) => e.id === p.pickedId) ?? null;
	const [filter, setFilter] = useState<ShelfFilter>({});
	const [seeing, setSeeing] = useState<string | null>(null);
	const seen = shelf.find((e) => e.id === seeing) ?? null;
	const groups = levelGroups(shelf, filter);
	const title = step === 1 ? welcomeTitle(p.name) : "Pick your first track";
	const back = p.canGoBack ? (
		<Button size="xl" variant="ghost" disabled={p.busy} onClick={p.onBack}>
			<ArrowLeft />
			Back
		</Button>
	) : null;
	const lead = (
		<div className="min-w-0 max-w-[34rem]">
			<StepMarks step={step} />
			<h1 ref={p.titleRef} tabIndex={-1} data-testid="welcome-title" className="mt-5 text-[34px] leading-[1.04] outline-none sm:text-[46px]">
				{title}
			</h1>
			<p className="mt-3 max-w-[30rem] text-lg text-muted-foreground">
				{step === 1
					? "Pick something to learn. A patient tutor teaches it section by section, and you practise it until it is yours."
					: "Start with one. You can add more, or plan your own, on Tracks."}
			</p>
		</div>
	);
	return (
		<section data-testid="welcome" className="flex min-h-[calc(100dvh-9rem)] flex-col">
			<div className="relative z-10 flex flex-1 flex-col p-5 sm:p-8 lg:p-12">
				{step === 2 ? (
					<>
						<div className="flex flex-col-reverse items-start gap-4 sm:flex-row sm:items-end sm:justify-between">
							{lead}
							<div className="flex shrink-0 items-end">
								<Piece step={step} picked={picked} />
							</div>
						</div>
						<div className="mt-8">
							{p.shelfFailed ? (
								<div className="space-y-3">
									<p className="text-base text-muted-foreground">The tracks did not load. Check your connection and try again.</p>
									<Button size="lg" variant="secondary" onClick={p.onRetryShelf}>
										Try again
									</Button>
								</div>
							) : shelf.length > 0 ? (
								<div className="space-y-6">
									<ShelfFilters entries={shelf} value={filter} onChange={setFilter} />
									<div data-testid="welcome-shelf" aria-label="Curated tracks" role="group" className="space-y-6">
										{groups.map((g) => (
											<section key={g.level ?? "more"} aria-label={g.label}>
												{groups.length > 1 || g.level ? <h2 className="mb-3 text-lg font-bold">{g.label}</h2> : null}
												<ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
													{g.entries.map((e) => (
														<li key={e.id} className="min-w-0">
															<ShelfCard entry={e} selected={e.id === p.pickedId} onSelect={() => p.onPick(e.id)} onPreview={() => setSeeing(e.id)} />
														</li>
													))}
												</ul>
											</section>
										))}
										{groups.length === 0 ? <p className="text-base text-muted-foreground">No tracks match. Choose All subjects or All levels to see more.</p> : null}
									</div>
								</div>
							) : (
								<p className="text-base text-muted-foreground">Loading the curated tracks.</p>
							)}
							{picked ? (
								<p className="mt-6 text-base text-muted-foreground">
									Your first track: <span className="font-medium text-foreground">{picked.title}</span>.
								</p>
							) : null}
							{p.error || p.errorNotice ? (
								<div className="mt-4">
									<StartError message={p.error ?? ""} notice={p.errorNotice} />
								</div>
							) : null}
							<div className="mt-6 flex flex-wrap items-center gap-2">
								<Button size="xl" data-testid="welcome-finish" disabled={p.busy || !picked} onClick={p.onFinish}>
									{p.busy ? "Setting up" : "Add it to my tracks"}
									{p.busy ? null : <ArrowRight />}
								</Button>
								{back}
							</div>
						</div>
					</>
				) : (
					<div className="grid flex-1 items-center gap-6 xl:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
						<div className="order-2 xl:order-1">
							{lead}
							<form
								className="mt-8 max-w-[26rem] space-y-5"
								onSubmit={(e) => {
									e.preventDefault();
									p.onNext();
								}}
							>
								<label className="block text-base font-medium">
									What should I call you? <span className="font-normal text-muted-foreground">(optional)</span>
									<Input data-testid="welcome-name" className="mt-1.5 h-12 font-normal" value={p.name} maxLength={LEARNER_NAME_MAX} autoComplete="given-name" placeholder="Your first name" onChange={(e) => p.onName(e.target.value)} />
								</label>
								<Button type="submit" size="xl" data-testid="welcome-continue">
									Continue
									<ArrowRight />
								</Button>
							</form>
						</div>
						<div className="order-1 flex h-36 items-end justify-center sm:h-60 xl:order-2 xl:h-full xl:min-h-[20rem] xl:pb-[8%]">
							<Piece step={step} picked={picked} />
						</div>
					</div>
				)}
			</div>
			<Dialog open={seen !== null} onClose={() => setSeeing(null)} title={seen?.title ?? ""} {...(seen?.summary ? { description: seen.summary } : {})} className="sm:max-w-2xl">
				{seen ? (
					<div className="space-y-6">
						<CuratedPreview id={seen.id} />
						<div className="flex justify-end">
							<Button variant="secondary" onClick={() => setSeeing(null)}>
								Close
							</Button>
						</div>
					</div>
				) : null}
			</Dialog>
		</section>
	);
}
