"use client";

/**
 * RECALL (Renfy) — a two-minute memory drill on the takeaways the learner
 * wrote when they finished a section. No tutor, no key, no cost. One card at a
 * time: the section is the prompt, the learner thinks, shows their takeaway,
 * and says whether they had it. A thin line shows how far along the set is;
 * nothing is scored. The drill's rules are pure (src/core/recall.ts).
 *
 * `RecallBody` is pure props in, markup out (the render-test seam);
 * `RecallPage` holds the drill, the keys and the saving.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRightIcon } from "lucide-react";
import { TopBar } from "@/components/top-bar";
import { Button } from "@/components/ui/button";
import { Equipment } from "@/components/gym/equipment-img";
import { trackEquipment } from "@/components/gym/palette";
import { answerDrill, drillCurrent, drillDone, drillSummary, relativeDay, startDrill, type Drill, type RecallAnswer } from "@/src/core";
import type { RecallViewData } from "@/src/core";

/** What the drill page is given and what the server sends back. */
export type RecallData = RecallViewData;

const keyCap = "inline-flex h-[22px] min-w-[22px] items-center justify-center rounded-md border border-border bg-secondary px-1.5 text-[12px] font-semibold text-muted-foreground";

function Stage({ line, children }: { line: string; children?: React.ReactNode }) {
	return (
		<section className="rf-stage rf-lanes">
			<div className="relative flex flex-col justify-between gap-4 p-6 sm:flex-row sm:items-end sm:gap-6 sm:p-8 lg:p-10">
				<div className="relative z-10 min-w-0 max-w-[34rem]">
					<h1 className="font-display pr-24 text-[40px] font-bold leading-[1.02] sm:pr-0 sm:text-[46px]">Recall</h1>
					<p className="mt-3 pr-24 text-base text-balance text-muted-foreground sm:pr-0">{line}</p>
					{children}
				</div>
				<div className="absolute right-4 top-4 z-10 shrink-0 sm:static sm:self-end" aria-hidden="true">
					<Equipment kind="cards" size={170} className="rf-float h-auto w-[92px] sm:w-[140px] lg:w-[170px]" />
				</div>
			</div>
		</section>
	);
}

/** A card of the drill's own: white, rounded, one thing in it. */
const panel = "mx-auto w-full max-w-[44rem] rounded-2xl border border-border bg-card shadow-sm";

function Progress({ done, total }: { done: number; total: number }) {
	const pct = total === 0 ? 0 : Math.round((done / total) * 100);
	return (
		<div
			role="progressbar"
			aria-label="Progress through this set"
			aria-valuemin={0}
			aria-valuemax={total}
			aria-valuenow={done}
			data-testid="recall-progress"
			className="h-1 overflow-hidden rounded-t-2xl bg-secondary"
		>
			<div className="h-full bg-primary transition-[width] duration-300 motion-reduce:transition-none" style={{ width: `${pct}%` }} />
		</div>
	);
}

function Card({
	drill,
	revealed,
	onReveal,
	onAnswer,
	headingRef,
}: {
	drill: Drill;
	revealed: boolean;
	onReveal: () => void;
	onAnswer: (a: RecallAnswer) => void;
	headingRef?: React.Ref<HTMLParagraphElement>;
}) {
	const card = drillCurrent(drill)!;
	const gear = trackEquipment({ id: card.trackId });
	return (
		<section aria-label="Recall card" data-testid="recall-card" className={panel}>
			<Progress done={drill.pos} total={drill.queue.length} />
			<div className="p-6 sm:p-9">
				<div className="flex items-center justify-between gap-3 text-[13px] text-muted-foreground">
					<span className="flex min-w-0 items-center gap-2">
						<Equipment kind={gear.kind} color={gear.color} size={24} />
						<span className="truncate" data-testid="recall-track">{card.trackTitle}</span>
					</span>
					<span className="shrink-0 tabular-nums" data-testid="recall-count">{Math.min(drill.pos + 1, drill.queue.length - drill.retried.length)} of {drill.queue.length - drill.retried.length}</span>
				</div>
				<h2 className="font-display mt-6 text-[26px] font-bold leading-[1.15] text-balance sm:text-[30px]" data-testid="recall-prompt">
					What did you take away from {card.source}?
				</h2>
				{revealed ? (
					<div className="mt-7">
						<p
							ref={headingRef}
							tabIndex={-1}
							// Focus lands here so a screen reader reads it; it is not a control, so it gets no ring.
							style={{ outline: "none" }}
							data-testid="recall-takeaway"
							className="break-words rounded-xl bg-secondary px-5 py-4 text-[19px] leading-[1.5] outline-none"
						>
							{card.text}
						</p>
						<p className="mt-6 text-sm text-muted-foreground">Did it come back to you?</p>
						<div className="mt-3 flex flex-col gap-3 sm:flex-row">
							<Button type="button" variant="secondary" size="xl" data-testid="recall-notyet" onClick={() => onAnswer("not-yet")} className="sm:flex-1">
								Not yet
								<span className={keyCap} aria-hidden="true">1</span>
							</Button>
							<Button type="button" size="xl" data-testid="recall-had" onClick={() => onAnswer("had")} className="sm:flex-1">
								Had it
								<span className="inline-flex h-[22px] min-w-[22px] items-center justify-center rounded-md bg-primary-foreground/20 px-1.5 text-[12px] font-semibold" aria-hidden="true">2</span>
							</Button>
						</div>
						<p className="mt-4 hidden text-[13px] text-muted-foreground sm:block" data-testid="recall-keys">Keys: 1 or the left arrow for not yet, 2 or the right arrow for had it.</p>
					</div>
				) : (
					<div className="mt-7">
						<p className="text-base text-muted-foreground">Think about it first, then check.</p>
						<Button type="button" size="xl" className="mt-5 max-sm:w-full" data-testid="recall-show" onClick={onReveal} autoFocus>
							Show my takeaway
							<span className="inline-flex h-[22px] items-center justify-center rounded-md bg-primary-foreground/20 px-1.5 text-[12px] font-semibold max-sm:hidden" aria-hidden="true">Space</span>
						</Button>
					</div>
				)}
			</div>
		</section>
	);
}

function Summary({ drill, after, onAgain }: { drill: Drill; after: RecallData | null; onAgain: () => void }) {
	const s = drillSummary(drill);
	const more = after?.due ?? 0;
	return (
		<section aria-label="Set finished" data-testid="recall-summary" className={`${panel} p-6 sm:p-9`}>
			<h2 className="font-display text-[26px] font-bold leading-[1.15] sm:text-[30px]">That is the set.</h2>
			<p className="mt-3 text-[17px]" data-testid="recall-held">
				{s.held === s.total ? (s.total === 1 ? "You had it." : `You had all ${s.total}.`) : `You had ${s.held} of ${s.total}.`}
			</p>
			{s.notYet.length > 0 && (
				<div className="mt-5" data-testid="recall-sooner">
					<p className="text-sm text-muted-foreground">These come back tomorrow:</p>
					<ul className="mt-2 space-y-1.5 text-[15px]">
						{s.notYet.map((c) => (
							<li key={c.key} className="break-words">{c.source}<span className="text-muted-foreground">, {c.trackTitle}</span></li>
						))}
					</ul>
				</div>
			)}
			{after && (
				<p className="mt-5 text-[15px] text-muted-foreground" data-testid="recall-next">
					{more > 0
						? `${more} more ${more === 1 ? "takeaway is" : "takeaways are"} waiting.`
						: after.nextDue
							? `The next ones are due ${relativeDay(after.nextDue, after.today)}.`
							: "Nothing else is waiting."}
				</p>
			)}
			<p className="mt-2 text-[13px] text-muted-foreground">Counted as two minutes of study today.</p>
			<div className="mt-7 flex flex-col gap-3 sm:flex-row">
				<Button asChild size="xl" data-testid="recall-back">
					<Link href="/" autoFocus>
						Back to Today
						<ArrowRightIcon className="size-4" />
					</Link>
				</Button>
				{more > 0 && (
					<Button type="button" variant="secondary" size="xl" data-testid="recall-again" onClick={onAgain}>
						Another set
					</Button>
				)}
			</div>
		</section>
	);
}

function Empty({ data }: { data: RecallData }) {
	const none = data.total === 0;
	return (
		<section aria-label="Nothing to recall" data-testid={none ? "recall-none" : "recall-empty"} className={`${panel} p-6 sm:p-9`}>
			<h2 className="font-display text-[26px] font-bold leading-[1.15] sm:text-[30px]">{none ? "No takeaways yet." : "Nothing to recall right now."}</h2>
			<p className="mt-3 text-[17px] text-balance">
				{none
					? "A takeaway is the one line you write when you finish a section, about what you want to remember. Finish a section, write your line, and it comes back here."
					: data.nextDue
						? `The next one comes back ${relativeDay(data.nextDue, data.today)}.`
						: "Everything you wrote has been looked at."}
			</p>
			{!none && <p className="mt-2 text-[15px] text-muted-foreground">Takeaways are written when you finish a section.</p>}
			<div className="mt-7 flex flex-col gap-3 sm:flex-row">
				<Button asChild size="xl" data-testid="recall-tracks">
					<Link href="/tracks">
						Go to your tracks
						<ArrowRightIcon className="size-4" />
					</Link>
				</Button>
				<Button asChild variant="secondary" size="xl">
					<Link href="/">Back to Today</Link>
				</Button>
			</div>
		</section>
	);
}

/** The page body: pure props in, markup out. */
export function RecallBody({
	data,
	drill,
	revealed,
	after,
	onReveal,
	onAnswer,
	onAgain,
	headingRef,
}: {
	data: RecallData;
	drill: Drill | null;
	revealed: boolean;
	/** The server's view once the set is finished (what is left, and when). */
	after: RecallData | null;
	onReveal: () => void;
	onAnswer: (a: RecallAnswer) => void;
	onAgain: () => void;
	headingRef?: React.Ref<HTMLParagraphElement>;
}) {
	const finished = drill !== null && drillDone(drill);
	const line = finished
		? "Well done. Come back when more are due."
		: drill
			? "Two minutes with what you wrote down."
			: data.total === 0
				? "Two minutes with what you wrote down. It starts once you have a takeaway."
				: "Two minutes with what you wrote down.";
	return (
		<div className="space-y-9">
			<Stage line={line} />
			{drill && !finished ? (
				<Card drill={drill} revealed={revealed} onReveal={onReveal} onAnswer={onAnswer} headingRef={headingRef} />
			) : drill && finished ? (
				<Summary drill={drill} after={after} onAgain={onAgain} />
			) : (
				<Empty data={data} />
			)}
		</div>
	);
}

async function post(body: unknown): Promise<RecallData | null> {
	try {
		const res = await fetch("/api/recall", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
		return res.ok ? ((await res.json()) as RecallData) : null;
	} catch {
		return null;
	}
}

export function RecallPage({ initial }: { initial: RecallData }) {
	const [data, setData] = useState(initial);
	const [drill, setDrill] = useState<Drill | null>(() => (initial.cards.length > 0 ? startDrill(initial.cards) : null));
	const [revealed, setRevealed] = useState(false);
	const [after, setAfter] = useState<RecallData | null>(null);
	const saving = useRef<Promise<unknown>>(Promise.resolve());
	const takeawayRef = useRef<HTMLParagraphElement>(null);
	const counted = useRef(false);

	const reveal = useCallback(() => setRevealed(true), []);
	const answer = useCallback(
		(a: RecallAnswer) => {
			if (!drill || !revealed) return;
			const card = drillCurrent(drill);
			const { drill: next, record } = answerDrill(drill, a);
			if (record && card) saving.current = saving.current.then(() => post({ key: card.key, answer: a }));
			setDrill(next);
			setRevealed(false);
			if (drillDone(next) && !counted.current) {
				counted.current = true;
				const n = drillSummary(next).total;
				saving.current = saving.current.then(async () => {
					const view = await post({ finished: n });
					if (view) {
						setAfter(view);
						setData(view);
					}
				});
			}
		},
		[drill, revealed],
	);
	const again = useCallback(async () => {
		counted.current = false;
		setAfter(null);
		await saving.current;
		const res = await fetch("/api/recall", { cache: "no-store" }).catch(() => null);
		const view = res?.ok ? ((await res.json()) as RecallData) : null;
		if (view) {
			setData(view);
			setDrill(view.cards.length > 0 ? startDrill(view.cards) : null);
			setRevealed(false);
		}
	}, []);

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

	return (
		<div className="flex h-dvh flex-col">
			<TopBar>
				<span className="text-sm font-semibold">Recall</span>
			</TopBar>
			<main className="min-h-0 flex-1 overflow-y-auto">
				<div className="rf-page mx-auto max-w-[72rem] px-4 pb-12 sm:px-6">
					<RecallBody data={data} drill={drill} revealed={revealed} after={after} onReveal={reveal} onAnswer={answer} onAgain={again} headingRef={takeawayRef} />
				</div>
			</main>
		</div>
	);
}
