"use client";

/**
 * Pieces the track's three pages (Overview, Curriculum, Library) share: the actions their bodies take,
 * the takeaway field, and the dialogs. Reviews are hidden: ReviewList and SureDialog stay on disk.
 */
import { useState } from "react";
import type { BudgetNotice as Notice } from "@renfy/core/budget";
import { TAKEAWAY_MAX, sectionLabel, type CourseSectionView, type CourseView } from "@renfy/core/course";
import { Button, Chip, Dialog, Input } from "@/components/ui";
import { reviewLine } from "./track-utils";

export const sectionTitle = "font-display text-xl font-medium leading-tight tracking-[-0.015em]";
export const DIFFICULTY = { easy: "Easy", medium: "Medium", hard: "Hard" } as const;

export type TrackEdit = { title?: string; archived?: boolean };

/** The busy key while a practice session on a section starts, apart from its lesson. */
export const practiceKey = (s: Pick<CourseSectionView, "id">): string => `practice:${s.id}`;

/** What the track's pages can do, wired by TrackPage. Props in, markup out. */
export interface TrackActions {
	busyId: string | null;
	error: string | null;
	notice: Notice | null;
	takeawayId: string | null;
	/** True when the section was finished from the Overview's next section: the field opens there. */
	takeawayInStage: boolean;
	onToggle: (s: CourseSectionView, from?: "stage") => void;
	onStart: (s: CourseSectionView) => void;
	onOpen: (s: CourseSectionView) => void;
	/** Start a practice session on a section. */
	onPractice: (s: CourseSectionView) => void;
	/** Open the latest practice session on a section. */
	onOpenPractice: (s: CourseSectionView) => void;
	onEdit: (change: TrackEdit) => void;
	onDelete: () => void;
	onTakeaway: (s: CourseSectionView, text: string) => void;
	onTakeawayEdit: (s: CourseSectionView | null) => void;
}

export interface TrackBodyBase extends TrackActions {
	view: CourseView;
	today: string;
}

/** The optional one-line takeaway, asked for where a section was finished. */
export function TakeawayField({ initial, busy, onSave, onCancel }: { initial: string; busy: boolean; onSave: (text: string) => void; onCancel: () => void }) {
	const [text, setText] = useState(initial);
	const changed = text.trim() !== initial.trim();
	return (
		<form
			className="space-y-2 py-2"
			onSubmit={(e) => {
				e.preventDefault();
				if (changed && !busy) onSave(text.trim());
			}}
		>
			<label htmlFor="takeaway" className="block text-base">
				<span className="font-medium">Your takeaway (optional).</span> <span className="text-muted-foreground">One line you want to remember.</span>
			</label>
			<div className="flex flex-wrap items-center gap-2">
				<Input id="takeaway" autoFocus value={text} maxLength={TAKEAWAY_MAX} onChange={(e) => setText(e.target.value)} className="min-w-40 flex-1" />
				<Button type="submit" size="md" disabled={busy || !changed}>
					{busy ? "Saving" : "Save"}
				</Button>
				<Button type="button" size="md" variant="ghost" disabled={busy} onClick={onCancel}>
					{initial ? "Cancel" : "Skip"}
				</Button>
			</div>
		</form>
	);
}

/** Finished sections that are due for a review, most overdue first. Not shown while reviews are hidden. */
export function ReviewList({ sections, today, busyId, onReview }: { sections: readonly CourseSectionView[]; today: string; busyId: string | null; onReview: (s: CourseSectionView) => void }) {
	return (
		<ul className="divide-y divide-border overflow-hidden rounded-[14px] border border-border bg-card">
			{sections.map((s, i) => (
				<li key={s.id} className="flex items-center gap-3 py-2 pl-4 pr-2">
					<span className="min-w-0 flex-1">
						<span className="flex items-center gap-2">
							<span className="line-clamp-2 text-base font-medium leading-snug">Review {sectionLabel(s)}</span>
							{i === 0 ? (
								<Chip tone="now" className="shrink-0 px-2 py-0 text-[11.5px]">
									Now
								</Chip>
							) : (
								<Chip tone="brand" className="shrink-0 px-2 py-0 text-[11.5px]">
									Due
								</Chip>
							)}
						</span>
						<span className="mt-0.5 block text-sm text-muted-foreground" suppressHydrationWarning>
							{reviewLine(s, today)}
						</span>
					</span>
					<Button size="sm" variant="secondary" disabled={busyId === s.id} onClick={() => onReview(s)}>
						{busyId === s.id ? "Starting" : "Start review"}
					</Button>
				</li>
			))}
		</ul>
	);
}

const SURE = [
	{ sure: 1, label: "Not sure" },
	{ sure: 2, label: "Fairly sure" },
	{ sure: 3, label: "Very sure" },
] as const;

/** Asked before a review starts, so the result can be judged against what the learner believed. Not shown while reviews are hidden. */
export function SureDialog({ open, title, onPick, onCancel }: { open: boolean; title: string; onPick: (sure: 1 | 2 | 3 | undefined) => void; onCancel: () => void }) {
	return (
		<Dialog open={open} onClose={onCancel} title="How sure are you that you still have this?" description={title}>
			<div className="flex flex-wrap gap-2">
				{SURE.map(({ sure, label }) => (
					<Button key={sure} variant="secondary" onClick={() => onPick(sure)}>
						{label}
					</Button>
				))}
			</div>
			<div className="mt-4 flex items-center justify-between">
				<Button variant="link" onClick={() => onPick(undefined)}>
					Skip
				</Button>
				<Button variant="ghost" onClick={onCancel}>
					Cancel
				</Button>
			</div>
		</Dialog>
	);
}

export function DeleteDialog({ open, title, busy, onConfirm, onCancel }: { open: boolean; title: string; busy: boolean; onConfirm: () => void; onCancel: () => void }) {
	return (
		<Dialog open={open} onClose={onCancel} title="Delete this track" description={`"${title}" and its ticks and takeaways will be removed. This cannot be undone.`}>
			<div className="flex flex-wrap justify-end gap-2">
				<Button variant="ghost" onClick={onCancel}>
					Keep it
				</Button>
				<Button variant="destructive" disabled={busy} onClick={onConfirm}>
					{busy ? "Deleting" : "Delete track"}
				</Button>
			</div>
		</Dialog>
	);
}
