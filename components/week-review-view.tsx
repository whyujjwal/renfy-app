"use client";

/**
 * THE WEEK IN REVIEW (Renfy, Reflect): one Monday-to-Sunday week in plain
 * words: a sentence, the seven days, what was finished by track, what was
 * written down, what is slipping, one reflection box and a plain-text copy.
 * `WeekReviewBody` is pure props in, markup out (the render-test seam);
 * `WeekReviewPage` adds saving the reflection and copying.
 */
import { useState } from "react";
import Link from "next/link";
import { ArrowLeftIcon, ArrowRightIcon, CopyIcon } from "lucide-react";
import { TopBar } from "@/components/top-bar";
import { Button } from "@/components/ui/button";
import { Equipment } from "@/components/gym/equipment-img";
import { aboutDuration, notebookDay, REFLECTION_MAX, weekMarkdown, type WeekReview } from "@/src/core";

const sectionTitle = "font-display text-[19px] font-bold leading-tight";
const quietLink = "font-semibold text-[var(--gym-cobalt-text)] hover:underline";
const navLink =
	"inline-flex h-10 items-center gap-1.5 rounded-xl border border-border bg-card px-3.5 text-sm font-semibold text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50";

/** "40 min", "1 h 5 min": short enough for a phone's seven columns. */
function shortMinutes(m: number): string {
	if (m <= 0) return "";
	const h = Math.floor(m / 60);
	const rest = Math.round(m % 60);
	return h === 0 ? `${rest} min` : rest === 0 ? `${h} h` : `${h} h ${rest} min`;
}

export type SaveState = "idle" | "saving" | "saved" | "failed";
export type CopyState = "idle" | "copied" | "failed";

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
		<div className="space-y-9">
			<section className="rf-stage rf-lanes">
				<div className="relative flex flex-col justify-between gap-4 p-6 sm:flex-row sm:items-end sm:gap-6 sm:p-8 lg:p-10">
					<div className="relative z-10 min-w-0 max-w-[36rem]">
						<h1 className="font-display pr-24 text-[40px] font-bold leading-[1.02] sm:pr-0 sm:text-[46px]">Week in review</h1>
						<p data-testid="week-range" className="mt-3 pr-24 text-base font-semibold sm:pr-0">{review.range}{review.isCurrent ? ", this week" : ""}</p>
						<p data-testid="week-summary" className="mt-2 text-base text-balance text-muted-foreground">{review.summary}</p>
						<nav aria-label="Other weeks" className="mt-7 flex flex-wrap gap-2">
							<Link href={review.prevHref} data-testid="week-prev" className={navLink}>
								<ArrowLeftIcon className="size-4" aria-hidden="true" />
								Previous week
							</Link>
							{review.nextHref ? (
								<Link href={review.nextHref} data-testid="week-next" className={navLink}>
									Next week
									<ArrowRightIcon className="size-4" aria-hidden="true" />
								</Link>
							) : (
								<Link href="/progress" data-testid="week-progress" className={navLink}>Back to Progress</Link>
							)}
						</nav>
					</div>
					<div className="absolute right-4 top-4 z-10 shrink-0 sm:static sm:self-end" aria-hidden="true">
						<Equipment kind="pencil" size={170} className="rf-float h-auto w-[92px] sm:w-[140px] lg:w-[170px]" />
					</div>
				</div>
			</section>

			<div className="max-w-[56rem] space-y-9 px-1">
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
								<span className={`text-xs ${d.isToday ? "font-bold text-foreground" : "text-muted-foreground"}`}>{d.letter}</span>
								<span aria-hidden="true" className={`h-12 w-full max-w-14 rounded-xl ${d.studied ? "bg-primary" : d.future ? "border border-dashed border-border" : "bg-secondary"}`} />
								<span aria-hidden="true" className="min-h-[2.4em] text-center text-[11px] leading-tight text-muted-foreground sm:text-xs">{d.studied ? shortMinutes(d.minutes) || "Studied" : ""}</span>
							</li>
						))}
					</ol>
				</section>

				<section aria-label="What you finished" data-testid="week-finished">
					<h2 className={sectionTitle}>What you finished</h2>
					{review.groups.length === 0 ? (
						<p className="mt-3 text-sm text-muted-foreground">Nothing finished {review.isCurrent ? "yet" : "this week"}.</p>
					) : (
						<div className="mt-3 space-y-5">
							{review.groups.map((g) => (
								<div key={g.trackTitle ?? "other"}>
									<h3 className="text-[15px] font-semibold">
										{g.href ? <Link href={g.href} className="hover:text-[var(--gym-cobalt-text)] hover:underline">{g.trackTitle}</Link> : (g.trackTitle ?? "Other study")}
									</h3>
									<ul className="mt-1.5 divide-y divide-border">
										{g.items.map((i, n) => (
											<li key={`${i.label}:${i.title}:${n}`} className="flex flex-wrap items-baseline gap-x-2 py-2 text-sm first:pt-0 last:pb-0">
												<span className="w-20 shrink-0 text-muted-foreground">{i.label}</span>
												<span className="min-w-0 flex-1 break-words font-medium">{i.title}</span>
												{i.minutes ? <span className="shrink-0 text-[13px] text-muted-foreground">{aboutDuration(i.minutes)}</span> : null}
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
						<p className="mt-3 text-sm text-muted-foreground">No takeaways this week. Write one line when you finish something, and it shows up here.</p>
					) : (
						<ul className="mt-3 divide-y divide-border">
							{review.takeaways.map((t) => (
								<li key={t.id} className="py-3 first:pt-0 last:pb-0">
									<p className="break-words text-base leading-[1.5]">{t.text}</p>
									<p className="mt-1 break-words text-[13px] text-muted-foreground">{[t.source, t.trackTitle, notebookDay(t.at)].filter(Boolean).join(", ")}</p>
								</li>
							))}
						</ul>
					)}
				</section>

				{review.showSlipping && (
					<section aria-label="What is slipping" data-testid="week-slipping">
						<h2 className={sectionTitle}>What is slipping</h2>
						{review.slipping.length === 0 ? (
							<p className="mt-3 text-sm text-muted-foreground">Nothing is slipping. Your reviews are up to date and every track has had a recent visit.</p>
						) : (
							<ul className="mt-3 divide-y divide-border">
								{review.slipping.map((s) => (
									<li key={`${s.kind}:${s.href}`} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2.5 text-sm first:pt-0 last:pb-0">
										<span className="min-w-0 break-words">{s.text}</span>
										<Link href={s.href} className={`shrink-0 max-md:inline-flex max-md:min-h-10 max-md:items-center ${quietLink}`}>{s.action}</Link>
									</li>
								))}
							</ul>
						)}
					</section>
				)}

				<section aria-label="Your reflection" data-testid="week-reflection">
					<h2 className={sectionTitle}>What worked, and what will you change next week?</h2>
					<label htmlFor="week-reflection-text" className="sr-only">Your reflection for this week</label>
					<textarea
						id="week-reflection-text"
						data-testid="week-reflection-text"
						value={draft}
						maxLength={REFLECTION_MAX}
						rows={5}
						onChange={(e) => onDraft(e.target.value)}
						placeholder="A few lines is plenty. It is saved on this computer, for this week."
						className="mt-3 block w-full resize-y rounded-xl border border-border bg-card px-3.5 py-3 text-base leading-[1.5] outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
					/>
					<div className="mt-3 flex flex-wrap items-center gap-3">
						<Button size="lg" onClick={onSave} disabled={!changed || saveState === "saving"} data-testid="week-save">
							{saveState === "saving" ? "Saving…" : "Save"}
						</Button>
						<p role="status" className="text-sm text-muted-foreground" data-testid="week-save-status">
							{saveState === "saved" && !changed ? "Saved." : saveState === "failed" ? "That wasn’t saved. Try again." : changed ? "Not saved yet." : ""}
						</p>
					</div>
				</section>

				<section aria-label="Copy as text" data-testid="week-copy" className="border-t border-border pt-6">
					<p className="text-sm text-muted-foreground">Copy this week as plain text, with your reflection, to paste into your notes.</p>
					<Button variant="outline" size="lg" className="mt-3" onClick={onCopy} data-testid="week-copy-button">
						<CopyIcon className="size-4" aria-hidden="true" />
						Copy as text
					</Button>
					<p role="status" className="mt-2 text-sm text-muted-foreground">{copyState === "copied" ? "Copied." : copyState === "failed" ? "Your browser did not allow copying. Select the text and copy it by hand." : ""}</p>
				</section>
			</div>
		</div>
	);
}

export function WeekReviewPage({ initial }: { initial: WeekReview }) {
	const [saved, setSaved] = useState(initial.reflection);
	const [draft, setDraft] = useState(initial.reflection);
	const [saveState, setSaveState] = useState<SaveState>("idle");
	const [copyState, setCopyState] = useState<CopyState>("idle");
	const review = { ...initial, reflection: saved };

	async function save() {
		setSaveState("saving");
		try {
			const res = await fetch("/api/week", {
				method: "PUT",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ of: initial.weekStart, reflection: draft }),
			});
			if (!res.ok) throw new Error();
			const body = (await res.json()) as { reflection: string };
			setSaved(body.reflection);
			setDraft(body.reflection);
			setSaveState("saved");
		} catch {
			setSaveState("failed");
		}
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
		<div className="flex h-dvh flex-col">
			<TopBar>
				<span className="text-sm font-semibold">Week in review</span>
			</TopBar>
			<main className="min-h-0 flex-1 overflow-y-auto">
				<div className="rf-page mx-auto max-w-[72rem] px-4 pb-12 sm:px-6">
					<WeekReviewBody review={review} draft={draft} onDraft={(t) => { setDraft(t); setSaveState("idle"); }} onSave={() => void save()} saveState={saveState} onCopy={() => void copy()} copyState={copyState} />
				</div>
			</main>
		</div>
	);
}
