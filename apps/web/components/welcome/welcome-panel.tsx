"use client";

import { ArrowLeft, ArrowRight } from "lucide-react";
import { useState, type Ref } from "react";
import type { BudgetNotice } from "@renfy/core/budget";
import type { LibraryEntry } from "@renfy/core/course-library";
import { levelGroups, entryShelfLine, type ShelfFilter } from "@renfy/core/track-shelf";
import { trackColor, TRACK_COLOR_NAMES, type TrackColorName } from "@renfy/tokens";
import { ShelfFilters } from "@/components/tracks/shelf-filters";
import { cn } from "@/lib/cn";
import { Button, Dialog, Equipment, Input } from "@/components/ui";
import { CuratedPreview } from "@/components/tracks/curated-contents";
import type { EquipmentKind } from "@/components/ui";
import { StartError } from "@/components/today/start-error";
import { LENGTH_LINE, LEARNER_NAME_MAX, WORKOUT_MINUTES, shelfSizeParts, welcomeTitle } from "./words";

export type WelcomeStep = 1 | 2 | 3;

/** The colour of the n-th card on the shelf. */
export function shelfColor(index: number): TrackColorName {
	return TRACK_COLOR_NAMES[index % TRACK_COLOR_NAMES.length]!;
}

function gearOf(entry: Pick<LibraryEntry, "unit">, color: TrackColorName): EquipmentKind {
	return entry.unit === "problem" ? "cube" : `book-closed-${color}`;
}

/** "Step 2 of 3" with three marks: a place in a short path, not a number to look at. */
function StepMarks({ step }: { step: WelcomeStep }) {
	return (
		<div data-testid="welcome-steps" role="img" aria-label={`Step ${step} of 3`} className="flex items-center gap-1.5">
			{([1, 2, 3] as const).map((n) => (
				<span key={n} className={cn("h-1.5 w-8 rounded-full", n <= step ? "bg-primary" : "bg-border")} />
			))}
		</div>
	);
}

/** The picture beside the words: it pictures the step and follows what the learner has chosen. */
function Piece({ step, picked, pickedColor, minutes }: { step: WelcomeStep; picked: LibraryEntry | null; pickedColor?: TrackColorName; minutes: number }) {
	if (step === 1) {
		return (
			<div data-testid="welcome-workout-pieces" className="flex items-end justify-center gap-2 sm:gap-4">
				<Equipment kind="cards" size={104} className="max-sm:!size-20" />
				<Equipment kind="book" size={164} float className="max-sm:!size-32" />
				<Equipment kind="dumbbell" size={104} className="max-sm:!size-20" />
			</div>
		);
	}
	if (step === 2) {
		if (!picked) {
			return (
				<div data-testid="welcome-books" className="flex items-end gap-1 sm:gap-2">
					{(["cobalt", "coral", "mint"] as const).map((c) => (
						<Equipment key={c} kind={`book-closed-${c}`} size={100} className="max-sm:!size-14" />
					))}
				</div>
			);
		}
		return <Equipment kind={gearOf(picked, pickedColor ?? "cobalt")} size={150} className="max-sm:!size-20" />;
	}
	const scale = ({ 15: 0.55, 30: 0.7, 45: 0.85, 60: 1 } as Record<number, number>)[minutes] ?? 0.7;
	return (
		<span data-testid="welcome-bell" className="inline-block origin-bottom transition-transform duration-500 ease-out motion-reduce:transition-none" style={{ transform: `scale(${scale})` }}>
			<Equipment kind="kettlebell-cobalt" size={190} className="max-sm:!size-28" />
		</span>
	);
}

/** One curated track on the shelf: what it is, how hard, and what a learner needs first. The card is a choice; "See what is in it" is its own control beside it. */
function ShelfCard({ entry, color, selected, onSelect, onPreview }: { entry: LibraryEntry; color: TrackColorName; selected: boolean; onSelect: () => void; onPreview: () => void }) {
	const size = shelfSizeParts(entry);
	return (
		<div className={cn("flex h-full w-full flex-col rounded-2xl border transition-colors", selected ? "border-primary bg-brand-soft ring-2 ring-primary/30" : "border-border bg-card")}>
			<button
				type="button"
				aria-pressed={selected}
				data-testid={`shelf-${entry.id}`}
				onClick={onSelect}
				className={cn("flex min-h-24 w-full flex-1 items-start gap-3 rounded-t-2xl p-3.5 pb-2 text-left transition-colors", !selected && "hover:bg-accent")}
			>
				<Equipment kind={gearOf(entry, color)} size={52} />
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
	minutes: number;
	onMinutes: (minutes: number) => void;
	busy: boolean;
	error: string | null;
	errorNotice?: BudgetNotice | null;
	/** The track is added and only the first lesson failed to start: offer a way on. */
	added?: boolean;
	canGoBack: boolean;
	onBack: () => void;
	onNext: () => void;
	onFinish: () => void;
	/** After a track was added but the first lesson did not start. */
	onToday?: () => void;
	titleRef?: Ref<HTMLHeadingElement>;
}

/** The welcome: one panel, three steps. Pure props in, markup out. */
export function WelcomePanel(p: WelcomePanelProps) {
	const { step, shelf } = p;
	const picked = shelf.find((e) => e.id === p.pickedId) ?? null;
	const pickedColor = picked ? trackColor(picked.id) : undefined;
	const [filter, setFilter] = useState<ShelfFilter>({});
	const [seeing, setSeeing] = useState<string | null>(null);
	const seen = shelf.find((e) => e.id === seeing) ?? null;
	const groups = levelGroups(shelf, filter);
	const title = step === 1 ? welcomeTitle(p.name) : step === 2 ? "Pick your first track" : "How long is a good workout?";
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
				{step === 1 ? "A gym for your mind. A short workout every day: warm up what you know, learn one new thing, then practise it." : null}
				{step === 2 ? "Start with one. You can add more later." : null}
				{step === 3 ? "Renfy fits each day to this. You can change it later in Settings, under Study." : null}
			</p>
		</div>
	);
	return (
		<section data-testid="welcome" className="rf-stage flex min-h-[calc(100dvh-9rem)] flex-col">
			<div className="relative z-10 flex flex-1 flex-col p-5 sm:p-8 lg:p-12">
				{step === 2 ? (
					<>
						<div className="flex flex-col-reverse items-start gap-4 sm:flex-row sm:items-end sm:justify-between">
							{lead}
							<div className="flex shrink-0 items-end">
								<Piece step={step} picked={picked} pickedColor={pickedColor} minutes={p.minutes} />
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
															<ShelfCard entry={e} color={trackColor(e.id)} selected={e.id === p.pickedId} onSelect={() => p.onPick(e.id)} onPreview={() => setSeeing(e.id)} />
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
							<div className="mt-6 flex flex-wrap items-center gap-2">
								<Button size="xl" data-testid="welcome-continue" disabled={!picked} onClick={p.onNext}>
									Continue
									<ArrowRight />
								</Button>
								{back}
							</div>
						</div>
					</>
				) : (
					<div className="grid flex-1 items-center gap-6 xl:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
						<div className="order-2 xl:order-1">
							{lead}
							{step === 1 ? (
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
							) : (
								<div className="mt-8 max-w-[34rem]">
									<div role="radiogroup" aria-label="Workout length" className="grid max-w-[30rem] grid-cols-2 gap-2 sm:grid-cols-4">
										{WORKOUT_MINUTES.map((m) => {
											const active = p.minutes === m;
											return (
												<button
													key={m}
													type="button"
													role="radio"
													aria-checked={active}
													data-testid={`welcome-minutes-${m}`}
													onClick={() => p.onMinutes(m)}
													className={cn("h-12 whitespace-nowrap rounded-full border px-3 text-base font-medium", active ? "border-primary bg-primary text-white" : "border-border bg-card text-foreground hover:bg-accent")}
												>
													{m} minutes
												</button>
											);
										})}
									</div>
									<p data-testid="welcome-length-line" className="mt-4 text-lg text-foreground">
										{LENGTH_LINE[p.minutes] ?? LENGTH_LINE[30]}
									</p>
									{picked ? (
										<p className="mt-2 text-base text-muted-foreground">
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
											{p.busy ? "Setting up" : p.added ? "Try the lesson again" : "Start my first lesson"}
											{p.busy ? null : <ArrowRight />}
										</Button>
										{p.added ? (
											<Button size="xl" variant="ghost" disabled={p.busy} onClick={p.onToday}>
												Go to Today
											</Button>
										) : (
											back
										)}
									</div>
								</div>
							)}
						</div>
						<div className="order-1 flex h-36 items-end justify-center sm:h-60 xl:order-2 xl:h-full xl:min-h-[20rem] xl:pb-[8%]">
							<Piece step={step} picked={picked} pickedColor={pickedColor} minutes={p.minutes} />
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
