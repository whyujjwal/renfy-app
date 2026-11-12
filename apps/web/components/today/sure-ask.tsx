"use client";

import { Dialog, Button } from "@/components/ui";

export type Sure = 1 | 2 | 3;

const CHOICES: Array<{ sure: Sure; label: string }> = [
	{ sure: 1, label: "Not sure" },
	{ sure: 2, label: "Fairly sure" },
	{ sure: 3, label: "Very sure" },
];

/** "How sure are you?" before a review, so the result can be judged against what the learner believed. */
export function SureAsk({ open, title, onPick, onCancel }: { open: boolean; title: string; onPick: (sure: Sure | null) => void; onCancel: () => void }) {
	return (
		<Dialog open={open} onClose={onCancel} title="How sure are you that you still have this?" description={title}>
			<div className="flex flex-wrap gap-2">
				{CHOICES.map(({ sure, label }, i) => (
					<Button key={sure} variant="secondary" size="lg" data-testid={`sure-${sure}`} data-autofocus={i === 0 ? "" : undefined} onClick={() => onPick(sure)}>
						{label}
					</Button>
				))}
			</div>
			<div className="mt-4 flex items-center justify-between">
				<button type="button" data-testid="sure-skip" className="inline-flex min-h-10 items-center text-base font-medium text-primary hover:underline" onClick={() => onPick(null)}>
					Skip
				</button>
				<button type="button" className="inline-flex min-h-10 items-center text-base text-muted-foreground hover:text-foreground hover:underline" onClick={onCancel}>
					Cancel
				</button>
			</div>
		</Dialog>
	);
}
