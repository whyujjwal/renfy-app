"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Copy } from "lucide-react";
import { useEndpoint, useMutate } from "@renfy/client/react";
import { notebookDay } from "@renfy/core/notebook";
import { aboutDuration } from "@renfy/core/progress";
import { REFLECTION_MAX, weekMarkdown, type WeekReview } from "@renfy/core/week-review";
import { Button, EmptyState, Equipment, PageLoading, Stage, Textarea, buttonClass } from "@/components/ui";
import { quietLink, sectionTitle } from "@/components/progress/gear";

/** "40 min", "1 h 5 min": short enough for seven columns on a phone. */
function shortMinutes(m: number): string {
	if (m <= 0) return "";
	const h = Math.floor(m / 60);
	const rest = Math.round(m % 60);
	return h === 0 ? `${rest} min` : rest === 0 ? `${h} h` : `${h} h ${rest} min`;
}

export type SaveState = "idle" | "saving" | "saved" | "failed";
export type CopyState = "idle" | "copied" | "failed";

const navLink = buttonClass("secondary", "lg");

export function WeekReviewBody({
	review,
	draft,
	onDraft,
	onSave,
	saveState = "idle",
	onCopy,
	copyState = "idle",
}: {
	review: WeekReview;
	draft: string;
	onDraft: (text: string) => void;
	onSave: () => void;
	saveState?: SaveState;
	onCopy: () => void;
	copyState?: CopyState;
}) {
	const changed = draft.trim() !== review.reflection;
	return (
		<div className="space-y-8">
			<Stage
				title="Week in review"
				equipment={<Equipment kind="pencil" size={130} float />}
				action={
					<nav aria-label="Other weeks" className="flex flex-wrap gap-2">
						<Link href={review.prevHref} data-testid="week-prev" className={navLink}>
							<ArrowLeft aria-hidden="true" />
							Previous week
						</Link>
						{review.nextHref ? (
							<Link href={review.nextHref} data-testid="week-next" className={navLink}>
								Next week
								<ArrowRight aria-hidden="true" />
							</Link>
						) : (
							<Link href="/progress" data-testid="week-progress" className={navLink}>
								Back to progress
							</Link>
						)}
					</nav>
				}
			>
				<span data-testid="week-range" className="block font-medium text-foreground">
					{review.range}
					{review.isCurrent ? ", this week" : ""}
				</span>
				<span data-testid="week-summary" className="mt-1 block">
					{review.summary}
				</span>
			</Stage>

			<div className="max-w-4xl space-y-8 px-1">
				<section aria-label="The seven days" data-testid="week-days">
					<h2 className={sectionTitle}>The seven days</h2>
					<ol className="mt-3 grid grid-cols-7 gap-1.5 sm:gap-3">
						{review.days.map((d) => (
							<li
								key={d.day}
								data-studied={d.studied}
								aria-label={`${d.label}: ${d.future ? "not yet" : d.studied ? (d.minutes ? aboutDuration(d.minutes) : "studied") : "no study"}`}
								className="flex min-w-0 flex-col items-center gap-1.5"
							>
								<span className={`text-sm ${d.isToday ? "font-bold text-foreground" : "text-muted-foreground"}`}>{d.letter}</span>
								<span aria-hidden="true" className={`h-12 w-full max-w-14 rounded-xl ${d.studied ? "bg-primary" : d.future ? "border border-dashed border-border" : "bg-secondary"}`} />
								<span aria-hidden="true" className="min-h-[2.4em] text-center text-xs leading-tight text-muted-foreground">
									{d.studied ? shortMinutes(d.minutes) || "Studied" : ""}
								</span>
							</li>
						))}
					</ol>
				</section>

				<section aria-label="What you finished" data-testid="week-finished">
					<h2 className={sectionTitle}>What you finished</h2>
					{review.groups.length === 0 ? (
						<p className="mt-3 text-base text-muted-foreground">Nothing finished {review.isCurrent ? "yet" : "this week"}.</p>
					) : (
						<div className="mt-3 space-y-5">
							{review.groups.map((g) => (
								<div key={g.trackTitle ?? "other"}>
									<h3 className="text-lg font-semibold">
										{g.href ? (
											<Link href={g.href} className="hover:text-primary hover:underline">
												{g.trackTitle}
											</Link>
										) : (
											(g.trackTitle ?? "Other study")
										)}
									</h3>
									<ul className="mt-1.5 divide-y divide-border">
										{g.items.map((i, n) => (
											<li key={`${i.label}:${i.title}:${n}`} className="flex flex-wrap items-baseline gap-x-2 py-2 text-base first:pt-0 last:pb-0">
												<span className="w-20 shrink-0 text-muted-foreground">{i.label}</span>
												<span className="min-w-0 flex-1 break-words font-medium">{i.title}</span>
												{i.minutes ? <span className="shrink-0 text-sm text-muted-foreground">{aboutDuration(i.minutes)}</span> : null}
											</li>
										))}
									</ul>
								</div>
							))}
						</div>
					)}
				</section>

				<section aria-label="What you wrote down" data-testid="week-takeaways">
					<h2 className={sectionTitle}>What you wrote down</h2>
					{review.takeaways.length === 0 ? (
						<p className="mt-3 text-base text-muted-foreground">No takeaways this week. Write one line when you finish something, and it shows up here.</p>
					) : (
						<ul className="mt-3 divide-y divide-border">
							{review.takeaways.map((t) => (
								<li key={t.id} className="py-3 first:pt-0 last:pb-0">
									<p className="break-words text-lg leading-relaxed">{t.text}</p>
									<p className="mt-1 break-words text-sm text-muted-foreground">{[t.source, t.trackTitle, notebookDay(t.at)].filter(Boolean).join(", ")}</p>
								</li>
							))}
						</ul>
					)}
				</section>

				{review.showSlipping ? (
					<section aria-label="What is slipping" data-testid="week-slipping">
						<h2 className={sectionTitle}>What is slipping</h2>
						{review.slipping.length === 0 ? (
							<p className="mt-3 text-base text-muted-foreground">Nothing is slipping. Your reviews are up to date and every track has had a recent visit.</p>
						) : (
							<ul className="mt-3 divide-y divide-border">
								{review.slipping.map((s) => (
									<li key={`${s.kind}:${s.href}`} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2.5 text-base first:pt-0 last:pb-0">
										<span className="min-w-0 break-words">{s.text}</span>
										<Link href={s.href} className={`shrink-0 max-md:inline-flex max-md:min-h-10 max-md:items-center ${quietLink}`}>
											{s.action}
										</Link>
									</li>
								))}
							</ul>
						)}
					</section>
				) : null}

				<section aria-label="Your reflection" data-testid="week-reflection">
					<h2 className={sectionTitle}>What worked, and what will you change next week?</h2>
					<label htmlFor="week-reflection-text" className="sr-only">
						Your reflection for this week
					</label>
					<Textarea
						id="week-reflection-text"
						data-testid="week-reflection-text"
						value={draft}
						maxLength={REFLECTION_MAX}
						rows={5}
						onChange={(e) => onDraft(e.target.value)}
						placeholder="A few lines is plenty. It is saved to your account, for this week."
						className="mt-3 block"
					/>
					<div className="mt-3 flex flex-wrap items-center gap-3">
						<Button size="lg" onClick={onSave} disabled={!changed || saveState === "saving"} data-testid="week-save">
							{saveState === "saving" ? "Saving" : "Save"}
						</Button>
						<p role="status" className="text-base text-muted-foreground" data-testid="week-save-status">
							{saveState === "saved" && !changed ? "Saved." : saveState === "failed" ? "That was not saved. Try again." : changed ? "Not saved yet." : ""}
						</p>
					</div>
				</section>

				<section aria-label="Copy as text" data-testid="week-copy" className="border-t border-border pt-6">
					<p className="text-base text-muted-foreground">Copy this week as plain text, with your reflection, to paste into your notes.</p>
					<Button variant="secondary" size="lg" className="mt-3" onClick={onCopy} data-testid="week-copy-button">
						<Copy aria-hidden="true" />
						Copy as text
					</Button>
					<p role="status" className="mt-2 text-base text-muted-foreground">
						{copyState === "copied" ? "Copied." : copyState === "failed" ? "Your browser did not allow copying. Select the text and copy it by hand." : ""}
					</p>
				</section>
			</div>
		</div>
	);
}

/** One loaded week. Keyed by the week so the draft never leaks across weeks. */
function WeekLoaded({ initial }: { initial: WeekReview }) {
	const save = useMutation(useMutate("saveReflection", { invalidates: ["week"] }));
	const [saved, setSaved] = useState(initial.reflection);
	const [draft, setDraft] = useState(initial.reflection);
	const [saveState, setSaveState] = useState<SaveState>("idle");
	const [copyState, setCopyState] = useState<CopyState>("idle");
	const review = { ...initial, reflection: saved };

	function doSave() {
		setSaveState("saving");
		save.mutate(
			{ body: { week: initial.weekStart, text: draft } },
			{
				onSuccess: (r) => {
					setSaved(r.reflection);
					setDraft(r.reflection);
					setSaveState("saved");
				},
				onError: () => setSaveState("failed"),
			},
		);
	}
	async function copy() {
		try {
			await navigator.clipboard.writeText(weekMarkdown({ ...review, reflection: draft.trim() }));
			setCopyState("copied");
		} catch {
			setCopyState("failed");
		}
	}
	return (
		<WeekReviewBody
			review={review}
			draft={draft}
			onDraft={(t) => {
				setDraft(t);
				setSaveState("idle");
			}}
			onSave={doSave}
			saveState={saveState}
			onCopy={() => void copy()}
			copyState={copyState}
		/>
	);
}

export function WeekPage() {
	const of = useSearchParams().get("of") ?? undefined;
	const week = useEndpoint("week", { query: of ? { of } : {} });
	if (week.isPending) {
		return (
			<PageLoading title="Week in review" label="Loading the week" equipment={<Equipment kind="pencil" size={130} float />} />
		);
	}
	if (week.isError || !week.data) {
		return (
			<EmptyState
				title="The week did not load."
				action={
					<Button size="lg" onClick={() => void week.refetch()}>
						Try again
					</Button>
				}
			>
				Check your connection and try again.
			</EmptyState>
		);
	}
	return <WeekLoaded key={week.data.weekStart} initial={week.data} />;
}
