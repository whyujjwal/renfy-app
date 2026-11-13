"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Check } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { endpointKey, useApi, useEndpoint } from "@renfy/client/react";
import { streakSentence } from "@renfy/core/progress";
import { Button, Chip, Input, Ticks, TrackCover } from "@/components/ui";
import type { EquipmentKind } from "@/components/ui";
import { SetCompleteDialog, type NextSetKind, type SetFacts } from "@/components/set-complete";
import { describeStartError, StartError } from "@/components/today/start-error";
import type { BudgetNotice } from "@renfy/core/budget";
import { VERDICT_WORDS, setPosition, type QuestionItem } from "./state";
import type { ChatView, TranscriptItem } from "./types";

const TAKEAWAY_MAX = 500;

interface Finish {
	role: SetFacts["role"];
	takeaway?: string;
	nextReviewOn: string | null;
}

function gearFor(chat: ChatView): EquipmentKind {
	if (chat.purpose === "review") return "cards";
	if (chat.purpose === "workout") return "dumbbell";
	return chat.section?.kind === "problem" ? "cube" : "book";
}

/** Check questions answered in this chat and how many were right: the numbers for the finish panel. */
function checkCounts(items: TranscriptItem[]): { checks: number; rightFirst: number } {
	const graded = items.filter((i): i is QuestionItem => i.type === "question" && typeof i.answered?.correct === "boolean");
	return { checks: graded.length, rightFirst: graded.filter((q) => q.answered?.correct).length };
}

/**
 * The strip under the top bar that names where this lesson sits and closes it:
 * finish a section (with an optional takeaway), finish a review, or finish
 * practice. Chats with no section have no strip.
 */
export function LessonBar({ chat, items, busy }: { chat: ChatView; items: TranscriptItem[]; busy: boolean }) {
	const api = useApi();
	const qc = useQueryClient();
	const router = useRouter();
	const today = useEndpoint("today");
	const section = chat.section;
	const [asking, setAsking] = useState(false);
	const [takeaway, setTakeaway] = useState("");
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState<{ message: string; notice: BudgetNotice | null } | null>(null);
	const [finish, setFinish] = useState<Finish | null>(null);
	const [starting, setStarting] = useState(false);
	const [verdict, setVerdict] = useState<{ verdict: "got" | "shaky" | "lost" | null; why: string | null } | null>(null);

	if (!section) return null;
	const position = setPosition(chat, today.data);
	const problem = section.kind === "problem";
	const lesson = chat.purpose === "lesson";
	const review = chat.purpose === "review";
	const reviewDone = review ? (chat.review?.verdict ? chat.review : verdict) : null;

	const refresh = async () => {
		await Promise.all([
			qc.invalidateQueries({ queryKey: ["tracks"] }),
			qc.invalidateQueries({ queryKey: ["track"] }),
			qc.invalidateQueries({ queryKey: ["progress"] }),
			qc.invalidateQueries({ queryKey: ["notebook"] }),
			qc.invalidateQueries({ queryKey: ["recall"] }),
		]);
		await qc.refetchQueries({ queryKey: endpointKey("today") });
		await qc.refetchQueries({ queryKey: endpointKey("chat", { id: chat.id }) });
	};

	const finishSection = async (text: string) => {
		setSaving(true);
		setError(null);
		try {
			const view = await api.call("updateSection", { params: { id: section.trackId, key: section.key }, body: { done: true, ...(text ? { takeaway: text } : {}) } });
			const row = view.chapters.flatMap((c) => c.sections).find((s) => s.id === section.key);
			await refresh();
			setAsking(false);
			setTakeaway("");
			setFinish({ role: "lesson", ...(text ? { takeaway: text } : {}), nextReviewOn: row?.review?.dueOn ?? null });
		} catch (e) {
			const d = describeStartError(e);
			setError({ message: "That tick was not saved. Try again.", notice: d.notice });
		} finally {
			setSaving(false);
		}
	};

	const finishReview = async () => {
		setSaving(true);
		setError(null);
		try {
			const r = await api.call("finishReview", { params: { id: chat.id } });
			setVerdict({ verdict: r.verdict, why: r.why });
			await refresh();
			setFinish({ role: "review", nextReviewOn: r.nextDue });
		} catch (e) {
			setError({ message: describeStartError(e).message, notice: null });
		} finally {
			setSaving(false);
		}
	};

	const t = today.data;
	const sets = t?.sets;
	const setsDone = sets ? sets.sets.filter((x) => x.state === "done").length : 0;
	const nextKey = sets?.current ?? null;
	const next: NextSetKind | null = nextKey === "cooldown" ? "practise" : nextKey === "main" ? "learn" : null;
	const counts = checkCounts(items);

	const startNext = async () => {
		const step = next === "practise" ? t?.workout.cooldown : next === "learn" ? t?.workout.main : null;
		if (!step) {
			router.push("/today");
			return;
		}
		setStarting(true);
		setError(null);
		try {
			const { chatId } = await api.call("startChat", { body: { purpose: next === "practise" ? "workout" : "lesson", trackId: step.courseId, sectionKey: step.section.id } });
			router.push(`/chat/${chatId}`);
		} catch (e) {
			const d = describeStartError(e);
			setError(d);
			setStarting(false);
		}
	};

	const facts: SetFacts = {
		role: finish?.role ?? (review ? "review" : lesson ? "lesson" : "practice"),
		problem,
		label: section.title,
		today: t?.today ?? new Date().toISOString().slice(0, 10),
		nextReviewOn: finish?.nextReviewOn ?? null,
		minutes: null,
		checks: counts.checks,
		rightFirst: counts.rightFirst,
		firstEver: false,
		workoutDone: !!sets && sets.current === null && sets.allDone,
	};

	return (
		<div className="sticky top-0 z-10 -mx-4 border-b border-border bg-background px-4 sm:-mx-6 sm:px-6">
			<div className="mx-auto flex min-h-14 max-w-3xl flex-wrap items-center gap-x-3 gap-y-2 py-2">
				<TrackCover id={section.trackId} variant="thumb" className="shrink-0" />
				<div className="min-w-0 flex-1 basis-36">
					<div className="flex min-w-0 text-sm text-muted-foreground">
						<Link href={`/tracks/${encodeURIComponent(section.trackId)}`} className="truncate hover:text-foreground hover:underline">
							{section.trackTitle}
						</Link>
						{position ? <span className="shrink-0 whitespace-pre tabular-nums sm:hidden">{`, set ${position} of 3`}</span> : null}
					</div>
					<div className="truncate text-base font-medium">{section.title}</div>
				</div>
				{position ? (
					<span className="flex shrink-0 items-center gap-2">
						<Ticks total={3} done={setsDone} label={`Set ${position} of 3`} decorative />
						<span className="sr-only text-sm tabular-nums text-muted-foreground sm:not-sr-only">Set {position} of 3</span>
					</span>
				) : null}

				{lesson && !section.done ? (
					asking ? null : (
						<Button variant="secondary" size="sm" disabled={busy || saving} onClick={() => setAsking(true)}>
							<Check aria-hidden="true" />
							{problem ? "Mark as solved" : <>Finish<span className="max-sm:sr-only"> section</span></>}
						</Button>
					)
				) : lesson ? (
					<div className="flex items-center gap-3">
						<Chip tone="success">
							<Check className="size-3.5" aria-hidden="true" />
							{problem ? "Solved" : "Finished"}
						</Chip>
						<Link href="/today" className="inline-flex min-h-10 items-center text-base font-medium text-primary hover:underline">
							Back to today
						</Link>
					</div>
				) : review ? (
					reviewDone ? (
						<span className="text-base" role="status">
							<span className="font-medium">{reviewDone.verdict ? VERDICT_WORDS[reviewDone.verdict] : "Done"}</span>
							{reviewDone.why ? <span className="text-muted-foreground">{`. ${reviewDone.why}`}</span> : null}
						</span>
					) : (
						<Button variant="secondary" size="sm" disabled={busy || saving} onClick={finishReview}>
							<Check aria-hidden="true" />
							{saving ? "Checking how it went" : "Finish review"}
						</Button>
					)
				) : (
					<Button variant="secondary" size="sm" disabled={busy} onClick={() => setFinish({ role: "practice", nextReviewOn: null })}>
						<Check aria-hidden="true" />
						Finish practice
					</Button>
				)}
			</div>

			{asking ? (
				<form
					className="mx-auto flex max-w-3xl flex-wrap items-center gap-2 pb-3"
					onSubmit={(e) => {
						e.preventDefault();
						void finishSection(takeaway.trim());
					}}
					onKeyDown={(e) => {
						if (e.key === "Escape") {
							e.stopPropagation();
							setAsking(false);
						}
					}}
				>
					<Input
						className="min-w-0 basis-full sm:flex-1 sm:basis-56"
						value={takeaway}
						maxLength={TAKEAWAY_MAX}
						autoFocus
						aria-label="Your takeaway, optional"
						placeholder="One line you want to remember (optional)"
						onChange={(e) => setTakeaway(e.target.value)}
					/>
					<Button type="submit" disabled={saving}>
						Save
					</Button>
					<Button variant="ghost" disabled={saving} onClick={() => void finishSection("")}>
						Skip
					</Button>
				</form>
			) : null}

			{error && !finish ? <StartError message={error.message} notice={error.notice} className="pb-3 text-base text-destructive" /> : null}

			{finish ? (
				<SetCompleteDialog
					facts={facts}
					takeaway={
						finish.takeaway
							? { text: finish.takeaway, source: section.title, trackTitle: section.trackTitle, gear: gearFor(chat), day: formatDay(t?.today) }
							: undefined
					}
					week={t?.week ?? null}
					streak={t ? streakSentence(t.streak) : null}
					next={next}
					ready={!!t}
					busy={starting}
					error={error?.notice ? null : (error?.message ?? null)}
					errorNotice={error?.notice ?? null}
					onMain={() => (next ? void startNext() : router.push("/today"))}
					onClose={() => setFinish(null)}
				/>
			) : null}
		</div>
	);
}

/** "Thu 12 Nov" from a YYYY-MM-DD day. */
function formatDay(day: string | undefined): string {
	if (!day) return "";
	const [y, m, d] = day.split("-").map(Number) as [number, number, number];
	return new Date(y, m - 1, d).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }).replace(",", "");
}
