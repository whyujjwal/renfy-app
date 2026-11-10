"use client";

/**
 * "How sure are you?" (Renfy): asked before a review starts, so the result can
 * be judged against what the learner believed. Three answers, or Skip.
 * Plain markup with no hooks of its own: Escape and a click outside cancel.
 */
import { Button } from "@/components/ui/button";
import type { Sure } from "@/src/core";

const CHOICES: { sure: Sure; label: string }[] = [
	{ sure: 1, label: "Not sure" },
	{ sure: 2, label: "Fairly sure" },
	{ sure: 3, label: "Very sure" },
];

export function SureAsk({ title, onPick, onCancel }: { title: string; onPick: (sure: Sure | null) => void; onCancel: () => void }) {
	return (
		<div
			className="fixed inset-0 z-50 flex overflow-y-auto bg-black/40 p-4"
			onMouseDown={(e) => e.target === e.currentTarget && onCancel()}
			onKeyDown={(e) => {
				if (e.key !== "Escape") return;
				e.stopPropagation();
				onCancel();
			}}
		>
			<div role="dialog" aria-modal="true" aria-labelledby="sure-ask-title" data-testid="sure-ask" className="m-auto w-full max-w-sm rounded-xl border border-border bg-card p-5 shadow-lg">
				<p className="truncate text-[13px] text-muted-foreground">{title}</p>
				<h2 id="sure-ask-title" className="mt-1 font-display text-lg font-semibold">How sure are you that you still have this?</h2>
				<div className="mt-4 flex flex-wrap gap-2">
					{CHOICES.map(({ sure, label }, i) => (
						<Button key={sure} variant="secondary" data-testid={`sure-${sure}`} autoFocus={i === 0} onClick={() => onPick(sure)}>
							{label}
						</Button>
					))}
				</div>
				<div className="mt-4 flex items-center justify-between text-[13px]">
					<button type="button" data-testid="sure-skip" className="font-semibold text-[var(--gym-cobalt-text)] hover:underline" onClick={() => onPick(null)}>
						Skip
					</button>
					<button type="button" className="text-muted-foreground hover:text-foreground hover:underline" onClick={onCancel}>
						Cancel
					</button>
				</div>
			</div>
		</div>
	);
}
