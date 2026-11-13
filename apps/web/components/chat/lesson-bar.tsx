"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Check } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { endpointKey, useApi } from "@renfy/client/react";
import { Button, Chip, Input, TrackCover } from "@/components/ui";
import { describeStartError, StartError } from "@/components/today/start-error";
import type { BudgetNotice } from "@renfy/core/budget";
import { VERDICT_WORDS } from "./state";
import type { ChatView, TranscriptItem } from "./types";

const TAKEAWAY_MAX = 500;

/**
 * The strip under the top bar that names where this session sits and closes it: the track's cover,
 * the section, and Finish section (with an optional takeaway). Finishing stays in the session and
 * offers Back to the track; it no longer opens Set complete. Practice finishes back on the track's
 * page. Reviews (from before they were hidden) still finish in place. Chats with no section have no strip.
 */
export function LessonBar({ chat, busy }: { chat: ChatView; items?: TranscriptItem[]; busy: boolean }) {
	const api = useApi();
	const qc = useQueryClient();
	const router = useRouter();
	const section = chat.section;
	const [asking, setAsking] = useState(false);
	const [takeaway, setTakeaway] = useState("");
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState<{ message: string; notice: BudgetNotice | null } | null>(null);
	const [verdict, setVerdict] = useState<{ verdict: "got" | "shaky" | "lost" | null; why: string | null } | null>(null);

	if (!section) return null;
	const problem = section.kind === "problem";
	const lesson = chat.purpose === "lesson";
	const review = chat.purpose === "review";
	const reviewDone = review ? (chat.review?.verdict ? chat.review : verdict) : null;
	const trackHref = `/tracks/${encodeURIComponent(section.trackId)}`;

	const refresh = async () => {
		await Promise.all([
			qc.invalidateQueries({ queryKey: ["tracks"] }),
			qc.invalidateQueries({ queryKey: ["track"] }),
			qc.invalidateQueries({ queryKey: ["progress"] }),
			qc.invalidateQueries({ queryKey: ["notebook"] }),
			qc.invalidateQueries({ queryKey: ["recall"] }),
			qc.invalidateQueries({ queryKey: ["today"] }),
		]);
		await qc.refetchQueries({ queryKey: endpointKey("chat", { id: chat.id }) });
	};

	const finishSection = async (text: string) => {
		setSaving(true);
		setError(null);
		try {
			await api.call("updateSection", { params: { id: section.trackId, key: section.key }, body: { done: true, ...(text ? { takeaway: text } : {}) } });
			await refresh();
			setAsking(false);
			setTakeaway("");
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
		} catch (e) {
			setError({ message: describeStartError(e).message, notice: null });
		} finally {
			setSaving(false);
		}
	};

	const backToTrack = (
		<Link href={trackHref} className="inline-flex min-h-10 items-center text-base font-medium text-primary hover:underline">
			Back to the track
		</Link>
	);

	return (
		<div className="sticky top-0 z-10 -mx-4 border-b border-border bg-background px-4 sm:-mx-6 sm:px-6">
			<div className="mx-auto flex min-h-14 max-w-3xl flex-wrap items-center gap-x-3 gap-y-2 py-2">
				<TrackCover id={section.trackId} variant="thumb" className="shrink-0" />
				<div className="min-w-0 flex-1 basis-36">
					<div className="flex min-w-0 text-sm text-muted-foreground">
						<Link href={trackHref} className="truncate hover:text-foreground hover:underline">
							{section.trackTitle}
						</Link>
					</div>
					<div className="truncate text-base font-medium">{section.title}</div>
				</div>

				{lesson && !section.done ? (
					asking ? null : (
						<Button variant="secondary" size="sm" disabled={busy || saving} onClick={() => setAsking(true)}>
							<Check aria-hidden="true" />
							{problem ? "Mark as solved" : <>Finish<span className="max-sm:sr-only"> section</span></>}
						</Button>
					)
				) : lesson ? (
					<div className="flex items-center gap-3" role="status">
						<Chip tone="success">
							<Check className="size-3.5" aria-hidden="true" />
							{problem ? "Solved" : "Finished"}
						</Chip>
						{backToTrack}
					</div>
				) : review ? (
					reviewDone ? (
						<div className="flex flex-wrap items-center gap-x-3 gap-y-1">
							<span className="text-base" role="status">
								<span className="font-medium">{reviewDone.verdict ? VERDICT_WORDS[reviewDone.verdict] : "Done"}</span>
								{reviewDone.why ? <span className="text-muted-foreground">{`. ${reviewDone.why}`}</span> : null}
							</span>
							{backToTrack}
						</div>
					) : (
						<Button variant="secondary" size="sm" disabled={busy || saving} onClick={finishReview}>
							<Check aria-hidden="true" />
							{saving ? "Checking how it went" : "Finish review"}
						</Button>
					)
				) : (
					<Button variant="secondary" size="sm" disabled={busy} onClick={() => router.push(trackHref)}>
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

			{error ? <StartError message={error.message} notice={error.notice} className="pb-3 text-base text-destructive" /> : null}
		</div>
	);
}
