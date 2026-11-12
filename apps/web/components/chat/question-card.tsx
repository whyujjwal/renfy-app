"use client";

import { useId, useState } from "react";
import { Check, ChevronDown, X } from "lucide-react";
import { Button, Markdown, Textarea } from "@/components/ui";
import { cn } from "@/lib/cn";
import { DictateButton } from "@/components/workspace/dictate-button";
import { joinDictation } from "@renfy/core/dictation";
import { answerWords, CHOICE_GRADED_TOOLS, CONFIDENCE_WORDS, GRADED_TOOLS, type QuestionItem } from "./state";
import type { TurnInput } from "./types";

type Answer = Extract<TurnInput, { type: "answer" }>;

const kindLabel: Record<QuestionItem["tool"], string> = {
	probe: "A question to find your level",
	recall: "From memory",
	quiz: "Quick check",
	explain: "In your own words",
	ask: "A question for you",
};

/** One question from the tutor. Open until answered, then it shows how it went. */
export function QuestionCard({ q, active, disabled, onAnswer }: { q: QuestionItem; active: boolean; disabled: boolean; onAnswer: (a: Answer) => void }) {
	const check = q.stage === "check";
	// A check question waits behind a button until the learner wants it.
	const [open, setOpen] = useState(!check);
	const panelId = useId();

	if (q.answered) return <AnsweredCard q={q} />;

	if (check && !open) {
		return (
			<div className="rounded-2xl border border-border bg-card">
				<button
					type="button"
					onClick={() => setOpen(true)}
					aria-expanded={false}
					aria-controls={panelId}
					disabled={!active}
					className="flex min-h-12 w-full items-center justify-between gap-3 rounded-2xl px-5 py-3 text-left text-lg font-medium hover:bg-accent disabled:opacity-60"
				>
					Check your understanding
					<ChevronDown className="size-5 text-muted-foreground" aria-hidden="true" />
				</button>
			</div>
		);
	}

	return (
		<div id={panelId} className="space-y-4 rounded-2xl border border-border bg-card p-5">
			<div className="font-mono text-xs text-muted-foreground">{kindLabel[q.tool]}</div>
			<div className="space-y-2">
				<Markdown className="font-medium">{q.question}</Markdown>
				{q.details ? <Markdown className="text-muted-foreground">{q.details}</Markdown> : null}
			</div>
			{active ? <AnswerForm q={q} disabled={disabled} onAnswer={onAnswer} /> : <p className="text-base text-muted-foreground">Waiting for the tutor.</p>}
		</div>
	);
}

function AnswerForm({ q, disabled, onAnswer }: { q: QuestionItem; disabled: boolean; onAnswer: (a: Answer) => void }) {
	const hasOptions = !!q.options && q.options.length > 0;
	const graded = GRADED_TOOLS.has(q.tool);
	const [picked, setPicked] = useState<string[]>([]);
	const [text, setText] = useState("");
	const [confidence, setConfidence] = useState<1 | 2 | 3 | undefined>(undefined);
	const name = useId();

	const ready = hasOptions ? picked.length > 0 : text.trim().length > 0;
	const submit = () => {
		if (!ready || disabled) return;
		const answer = hasOptions ? (q.multiSelect ? picked : (picked[0] ?? "")) : text.trim();
		onAnswer({ type: "answer", toolUseId: q.id, answer, ...(graded && confidence ? { confidence } : {}) });
	};
	const toggle = (value: string) => {
		if (q.multiSelect) setPicked((cur) => (cur.includes(value) ? cur.filter((v) => v !== value) : [...cur, value]));
		else setPicked([value]);
	};

	return (
		<form
			className="space-y-4"
			onSubmit={(e) => {
				e.preventDefault();
				submit();
			}}
		>
			{hasOptions ? (
				<fieldset className="space-y-2">
					<legend className="sr-only">{q.multiSelect ? "Choose all that apply" : "Choose one"}</legend>
					{q.multiSelect ? <p className="text-sm text-muted-foreground">Choose all that apply.</p> : null}
					{q.options!.map((o) => {
						const on = picked.includes(o.value);
						return (
							<label
								key={o.value}
								className={cn(
									"flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border px-3.5 py-2.5 text-lg transition-colors",
									on ? "border-primary bg-brand-soft" : "border-input bg-card hover:bg-accent",
								)}
							>
								<input
									type={q.multiSelect ? "checkbox" : "radio"}
									name={name}
									value={o.value}
									checked={on}
									onChange={() => toggle(o.value)}
									className="mt-1 size-4 accent-[var(--rf-primary)]"
								/>
								<span className="min-w-0">
									<span className="block">{o.label}</span>
									{o.description ? <span className="block text-base text-muted-foreground">{o.description}</span> : null}
								</span>
							</label>
						);
					})}
				</fieldset>
			) : (
				<div className="space-y-2">
				<Textarea
					value={text}
					onChange={(e) => setText(e.target.value)}
					onKeyDown={(e) => {
						if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
							e.preventDefault();
							submit();
						}
					}}
					rows={4}
					maxLength={8000}
					aria-label="Your answer"
					placeholder="Write your answer here."
				/>
				<DictateButton disabled={disabled} onText={(spoken) => setText((cur) => joinDictation(cur, spoken))} />
				</div>
			)}

			{graded ? (
				<div className="space-y-1.5">
					<div className="text-base font-medium" id={`${name}-sure`}>
						How sure are you?
					</div>
					<div role="group" aria-labelledby={`${name}-sure`} className="flex flex-wrap gap-2">
						{([1, 2, 3] as const).map((n) => (
							<button
								key={n}
								type="button"
								aria-pressed={confidence === n}
								onClick={() => setConfidence(confidence === n ? undefined : n)}
								className={cn(
									"min-h-10 rounded-full border px-4 text-base font-medium transition-colors",
									confidence === n ? "border-primary bg-brand-soft text-primary" : "border-input bg-card hover:bg-accent",
								)}
							>
								{CONFIDENCE_WORDS[n]}
							</button>
						))}
					</div>
				</div>
			) : null}

			<div className="flex flex-wrap items-center gap-3">
				<Button type="submit" size="lg" disabled={!ready || disabled}>
					Answer
				</Button>
				{graded && CHOICE_GRADED_TOOLS.has(q.tool) ? (
					<Button type="button" variant="ghost" size="lg" disabled={disabled} onClick={() => onAnswer({ type: "answer", toolUseId: q.id, answer: "", dontKnow: true })}>
						I don't know
					</Button>
				) : null}
			</div>
		</form>
	);
}

/** A question after it was answered: what was said, and plainly how it went. */
export function AnsweredCard({ q }: { q: QuestionItem }) {
	const a = q.answered!;
	const graded = typeof a.correct === "boolean";
	const body = (
		<div className="space-y-3">
			<Markdown className="font-medium">{q.question}</Markdown>
			<p className="text-base">
				<span className="text-muted-foreground">You said: </span>
				{answerWords(q)}
				{a.confidence ? <span className="text-muted-foreground">{` (${CONFIDENCE_WORDS[a.confidence].toLowerCase()})`}</span> : null}
			</p>
			{graded ? (
				<p className={cn("flex items-center gap-2 text-lg font-medium", a.correct ? "text-success" : "text-destructive")} role="status">
					{a.correct ? <Check className="size-5" aria-hidden="true" /> : <X className="size-5" aria-hidden="true" />}
					{a.correct ? "Correct." : "Not quite."}
				</p>
			) : null}
			{a.correctAnswer && !a.correct ? (
				<p className="text-base">
					<span className="text-muted-foreground">The answer: </span>
					{a.correctAnswer}
				</p>
			) : null}
			{a.explanation ? <Markdown>{a.explanation}</Markdown> : null}
		</div>
	);
	if (q.stage === "check") {
		return (
			<details className="group rounded-2xl border border-border bg-card" open>
				<summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-5 py-3 text-lg font-medium">
					Check your understanding
					<ChevronDown className="size-5 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden="true" />
				</summary>
				<div className="px-5 pb-5">{body}</div>
			</details>
		);
	}
	return <div className="rounded-2xl border border-border bg-card p-5">{body}</div>;
}
