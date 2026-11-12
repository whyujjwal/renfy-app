"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useApi, useEndpoint } from "@renfy/client/react";
import type { RecallView } from "@renfy/core/contract";
import { answerDrill, drillCurrent, drillDone, drillSummary, startDrill, type Drill, type RecallAnswer } from "@renfy/core/recall";
import { localDay, relativeDay } from "@renfy/core/study";
import { Button, EmptyState, Equipment, LinkButton, Markdown, ProgressBar, Spinner, Stage } from "@/components/ui";
import { TrackGear, trackFill } from "@/components/progress/gear";

const keyCap = "inline-flex h-[22px] min-w-[22px] items-center justify-center rounded-md border border-border bg-secondary px-1.5 text-sm font-medium text-muted-foreground";
const panel = "mx-auto w-full max-w-2xl rounded-2xl border border-border bg-card";
const panelTitle = "font-display text-2xl font-bold leading-tight text-balance sm:text-[30px]";

function RecallStage({ line }: { line: string }) {
	return (
		<Stage title="Recall" equipment={<Equipment kind="cards" size={120} float />}>
			{line}
		</Stage>
	);
}

function DrillCard({
	drill,
	revealed,
	onReveal,
	onAnswer,
	takeawayRef,
}: {
	drill: Drill;
	revealed: boolean;
	onReveal: () => void;
	onAnswer: (a: RecallAnswer) => void;
	takeawayRef?: React.Ref<HTMLParagraphElement>;
}) {
	const card = drillCurrent(drill)!;
	const total = drill.queue.length - drill.retried.length;
	const isCard = card.kind === "card";
	const pct = drill.queue.length === 0 ? 0 : (drill.pos / drill.queue.length) * 100;
	return (
		<section aria-label="Recall card" data-testid="recall-card" className={panel}>
			<ProgressBar value={pct} label="Progress through this set" color={trackFill(card.trackId)} className="rounded-none rounded-t-2xl" />
			<div className="p-6 sm:p-9">
				<div className="flex items-center justify-between gap-3 text-sm text-muted-foreground">
					<span className="flex min-w-0 items-center gap-2">
						<TrackGear id={card.trackId} size={24} />
						<span className="truncate" data-testid="recall-track">
							{card.trackTitle}
						</span>
					</span>
					<span className="shrink-0 tabular-nums" data-testid="recall-count">
						{Math.min(drill.pos + 1, total)} of {total}
					</span>
				</div>
				{isCard ? (
					<div className={`${panelTitle} mt-6`} data-testid="recall-prompt">
						<Markdown className="[&_p]:m-0">{card.text}</Markdown>
					</div>
				) : (
					<h2 className={`${panelTitle} mt-6`} data-testid="recall-prompt">
						What did you take away from {card.source}?
					</h2>
				)}
				{revealed ? (
					<div className="mt-7">
						{isCard ? (
							<div
								ref={takeawayRef as React.Ref<HTMLDivElement>}
								tabIndex={-1}
								data-testid="recall-takeaway"
								className="break-words rounded-xl bg-secondary px-5 py-4 text-xl leading-relaxed outline-none"
							>
								<Markdown>{card.answer ?? ""}</Markdown>
							</div>
						) : (
							<p
								ref={takeawayRef}
								tabIndex={-1}
								data-testid="recall-takeaway"
								className="break-words rounded-xl bg-secondary px-5 py-4 text-xl leading-relaxed outline-none"
							>
								{card.text}
							</p>
						)}
						<p className="mt-6 text-base text-muted-foreground">Did it come back to you?</p>
						<div className="mt-3 flex flex-col gap-3 sm:flex-row">
							<Button variant="secondary" size="xl" data-testid="recall-notyet" onClick={() => onAnswer("not-yet")} className="sm:flex-1">
								Not yet
								<span className={keyCap} aria-hidden="true">
									1
								</span>
							</Button>
							<Button size="xl" data-testid="recall-had" onClick={() => onAnswer("had")} className="sm:flex-1">
								Had it
								<span className="inline-flex h-[22px] min-w-[22px] items-center justify-center rounded-md bg-white/20 px-1.5 text-sm font-medium" aria-hidden="true">
									2
								</span>
							</Button>
						</div>
						<p className="mt-4 hidden text-sm text-muted-foreground sm:block" data-testid="recall-keys">
							Keys: 1 or the left arrow for not yet, 2 or the right arrow for had it.
						</p>
					</div>
				) : (
					<div className="mt-7">
						<p className="text-lg text-muted-foreground">Think about it first, then check.</p>
						<Button size="xl" className="mt-5 max-sm:w-full" data-testid="recall-show" onClick={onReveal} autoFocus>
							{isCard ? "Show the answer" : "Show my takeaway"}
							<span className="inline-flex h-[22px] items-center justify-center rounded-md bg-white/20 px-1.5 text-sm font-medium max-sm:hidden" aria-hidden="true">
								Space
							</span>
						</Button>
					</div>
				)}
			</div>
		</section>
	);
}

function Summary({ drill, after, today, onAgain }: { drill: Drill; after: RecallView | null; today: string; onAgain: () => void }) {
	const s = drillSummary(drill);
	const more = after?.dueCount ?? 0;
	return (
		<section aria-label="Set finished" data-testid="recall-summary" className={`${panel} p-6 sm:p-9`}>
			<h2 className={panelTitle}>That is the set.</h2>
			<p className="mt-3 text-lg" data-testid="recall-held">
				{s.held === s.total ? (s.total === 1 ? "You had it." : `You had all ${s.total}.`) : `You had ${s.held} of ${s.total}.`}
			</p>
			{s.notYet.length > 0 ? (
				<div className="mt-5" data-testid="recall-sooner">
					<p className="text-base text-muted-foreground">These come back tomorrow:</p>
					<ul className="mt-2 space-y-1.5 text-base">
						{s.notYet.map((c) => (
							<li key={c.key} className="break-words">
								{c.kind === "card" ? c.text : c.source}
								<span className="text-muted-foreground">, {c.trackTitle}</span>
							</li>
						))}
					</ul>
				</div>
			) : null}
			{after ? (
				<p className="mt-5 text-base text-muted-foreground" data-testid="recall-next">
					{more > 0
						? `${more} more ${more === 1 ? "card is" : "cards are"} waiting.`
						: after.nextDue
							? `The next ones are due ${relativeDay(after.nextDue, today)}.`
							: "Nothing else is waiting."}
				</p>
			) : null}
			<p className="mt-2 text-sm text-muted-foreground">Counted as two minutes of study today.</p>
			<div className="mt-7 flex flex-col gap-3 sm:flex-row">
				<LinkButton href="/today" size="xl" data-testid="recall-back">
					Back to today
				</LinkButton>
				{more > 0 ? (
					<Button variant="secondary" size="xl" data-testid="recall-again" onClick={onAgain}>
						Another set
					</Button>
				) : null}
			</div>
		</section>
	);
}

function Empty({ data, today }: { data: RecallView; today: string }) {
	const none = data.cards.length === 0 && data.dueCount === 0 && !data.nextDue;
	return (
		<div data-testid={none ? "recall-none" : "recall-empty"}>
			<EmptyState
				title={none ? "No takeaways yet." : "Nothing to recall right now."}
				action={
					<>
						<LinkButton href="/tracks" size="lg">
							Go to your tracks
						</LinkButton>
						<LinkButton href="/today" variant="secondary" size="lg">
							Back to today
						</LinkButton>
					</>
				}
			>
				{none
					? "A takeaway is the one line you write when you finish a section, about what you want to remember. Finish a section, write your line, and it comes back here."
					: data.nextDue
						? `The next one comes back ${relativeDay(data.nextDue, today)}. Takeaways are written when you finish a section.`
						: "Everything you wrote has been looked at."}
			</EmptyState>
		</div>
	);
}

/** The page body: props in, markup out. */
export function RecallBody({
	data,
	drill,
	revealed,
	after,
	today,
	onReveal,
	onAnswer,
	onAgain,
	takeawayRef,
}: {
	data: RecallView;
	drill: Drill | null;
	revealed: boolean;
	/** The server's view once the set is finished (what is left, and when). */
	after: RecallView | null;
	today: string;
	onReveal: () => void;
	onAnswer: (a: RecallAnswer) => void;
	onAgain: () => void;
	takeawayRef?: React.Ref<HTMLParagraphElement>;
}) {
	const finished = drill !== null && drillDone(drill);
	const line = finished ? "Well done. Come back when more are due." : "Two minutes with what you wrote down.";
	return (
		<div className="space-y-8">
			<RecallStage line={line} />
			{drill && !finished ? (
				<DrillCard drill={drill} revealed={revealed} onReveal={onReveal} onAnswer={onAnswer} takeawayRef={takeawayRef} />
			) : drill && finished ? (
				<Summary drill={drill} after={after} today={today} onAgain={onAgain} />
			) : (
				<Empty data={data} today={today} />
			)}
		</div>
	);
}

function RecallDrill({ initial }: { initial: RecallView }) {
	const api = useApi();
	const qc = useQueryClient();
	const [data, setData] = useState(initial);
	const [drill, setDrill] = useState<Drill | null>(() => (initial.cards.length > 0 ? startDrill(initial.cards) : null));
	const [revealed, setRevealed] = useState(false);
	const [after, setAfter] = useState<RecallView | null>(null);
	const [today] = useState(() => localDay(new Date()));
	const saving = useRef<Promise<unknown>>(Promise.resolve());
	const takeawayRef = useRef<HTMLParagraphElement>(null);
	const counted = useRef(false);

	const reveal = useCallback(() => setRevealed(true), []);
	const answer = useCallback(
		(a: RecallAnswer) => {
			if (!drill || !revealed) return;
			const card = drillCurrent(drill);
			const { drill: next, record } = answerDrill(drill, a);
			if (record && card) saving.current = saving.current.then(() => api.call("recallAnswer", { body: { key: card.key, answer: a } }).catch(() => null));
			setDrill(next);
			setRevealed(false);
			if (drillDone(next) && !counted.current) {
				counted.current = true;
				const n = Math.max(1, Math.min(50, drillSummary(next).total));
				saving.current = saving.current.then(async () => {
					try {
						await api.call("recallFinish", { body: { answered: n } });
						const view = await api.call("recall");
						setAfter(view);
						setData(view);
						await Promise.all([qc.invalidateQueries({ queryKey: ["today"] }), qc.invalidateQueries({ queryKey: ["progress"] }), qc.invalidateQueries({ queryKey: ["recall"] })]);
					} catch {
						/* the set is still done on screen; the next visit shows the real state */
					}
				});
			}
		},
		[api, qc, drill, revealed],
	);
	const again = useCallback(async () => {
		counted.current = false;
		setAfter(null);
		await saving.current;
		try {
			const view = await api.call("recall");
			setData(view);
			setDrill(view.cards.length > 0 ? startDrill(view.cards) : null);
			setRevealed(false);
		} catch {
			/* stay on the summary */
		}
	}, [api]);

	useEffect(() => {
		if (revealed) takeawayRef.current?.focus();
	}, [revealed]);

	useEffect(() => {
		const onKey = (e: KeyboardEvent) => {
			if (e.metaKey || e.ctrlKey || e.altKey || !drill || drillDone(drill)) return;
			const t = e.target as HTMLElement | null;
			if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
			if (!revealed) {
				if (e.key === " ") {
					e.preventDefault();
					reveal();
				}
				return;
			}
			if (e.key === "1" || e.key === "ArrowLeft") {
				e.preventDefault();
				answer("not-yet");
			} else if (e.key === "2" || e.key === "ArrowRight") {
				e.preventDefault();
				answer("had");
			}
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [drill, revealed, reveal, answer]);

	return <RecallBody data={data} drill={drill} revealed={revealed} after={after} today={today} onReveal={reveal} onAnswer={answer} onAgain={() => void again()} takeawayRef={takeawayRef} />;
}

export function RecallPage() {
	// The drill is built once from the first load and then owns its own state.
	const recall = useEndpoint("recall", {}, { staleTime: 0, refetchOnMount: "always", refetchOnWindowFocus: false });
	const [initial, setInitial] = useState<RecallView | null>(null);
	// Wait for a fresh answer, so a cached empty list never starts an empty drill.
	useEffect(() => {
		if (!initial && recall.data && !recall.isFetching) setInitial(recall.data);
	}, [initial, recall.data, recall.isFetching]);
	if (!initial && !recall.isError) {
		return (
			<div className="flex justify-center py-24">
				<Spinner />
			</div>
		);
	}
	if (!initial) {
		return (
			<EmptyState
				title="Recall did not load."
				action={
					<Button size="lg" onClick={() => void recall.refetch()}>
						Try again
					</Button>
				}
			>
				Check your connection and try again.
			</EmptyState>
		);
	}
	return <RecallDrill initial={initial} />;
}
