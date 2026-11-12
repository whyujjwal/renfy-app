"use client";

import { useId, useState } from "react";
import { Check, ChevronDown, X } from "lucide-react";
import type { TurnImage } from "@renfy/core/plugins";
import { Button, Markdown, Textarea } from "@/components/ui";
import { CodeFrame } from "@/components/ui/code-frame";
import { hasInk } from "@/lib/drawing";
import { CodeEditor, RunResult } from "./code-editor";
import { DrawButton, DrawingPad, DrawingThumbs, useDrawing } from "./drawing-pad";
import { useCodeRun } from "./use-code-run";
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
	code: "Write some code",
};

/** One question from the tutor. Open until answered, then it shows how it went. */
export function QuestionCard({ q, chatId = "", active, disabled, onAnswer }: { q: QuestionItem; chatId?: string; active: boolean; disabled: boolean; onAnswer: (a: Answer) => void }) {
	const check = q.stage === "check";
	// A check question waits behind a button until the learner wants it.
	const [open, setOpen] = useState(!check);
	const panelId = useId();

	if (q.answered) return <AnsweredCard q={q} chatId={chatId} />;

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
			{active ? q.tool === "code" && q.code ? <CodeAnswerForm q={q} chatId={chatId} disabled={disabled} onAnswer={onAnswer} /> : <AnswerForm q={q} disabled={disabled} onAnswer={onAnswer} /> : <p className="text-base text-muted-foreground">Waiting for the tutor.</p>}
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
	const drawing = useDrawing();

	const ready = hasOptions ? picked.length > 0 : text.trim().length > 0 || hasInk(drawing.strokes);
	const submit = () => {
		if (!ready || disabled) return;
		const images = drawing.images();
		const typed = text.trim() || (images.length ? "See my drawing." : "");
		const answer = hasOptions ? (q.multiSelect ? picked : (picked[0] ?? "")) : typed;
		drawing.clear();
		onAnswer({ type: "answer", toolUseId: q.id, answer, ...(graded && confidence ? { confidence } : {}), ...(images.length ? { images } : {}) });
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

			{drawing.open ? <DrawingPad drawing={drawing} /> : null}
			<div className="flex flex-wrap items-center gap-3">
				<Button type="submit" size="lg" disabled={!ready || disabled}>
					Answer
				</Button>
				<DrawButton drawing={drawing} disabled={disabled} />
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
export function AnsweredCard({ q, chatId = "" }: { q: QuestionItem; chatId?: string }) {
	const a = q.answered!;
	const graded = typeof a.correct === "boolean";
	const body = (
		<div className="space-y-3">
			<Markdown className="font-medium">{q.question}</Markdown>
			{q.tool === "code" ? (
				<div className="space-y-3">
					<CodeFrame code={typeof a.answer === "string" ? a.answer : a.answer.join("\n")} language={q.code?.language} />
					{a.run ? <RunResult run={a.run} /> : null}
				</div>
			) : (
				<p className="text-base">
					<span className="text-muted-foreground">You said: </span>
					{answerWords(q)}
					{a.confidence ? <span className="text-muted-foreground">{` (${CONFIDENCE_WORDS[a.confidence].toLowerCase()})`}</span> : null}
				</p>
			)}
			<div className="[&>div]:justify-start">
				<DrawingThumbs chatId={chatId} ids={a.drawings} />
			</div>
			{a.modelSolution ? (
				<details className="group">
					<summary className="min-h-10 cursor-pointer py-2 text-base font-medium text-primary">See a model solution</summary>
					<Markdown className="pt-2">{a.modelSolution}</Markdown>
				</details>
			) : null}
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

/** A coding question: an editor, the tests if the tutor wrote some, and a drawing if it helps. */
function CodeAnswerForm({ q, chatId, disabled, onAnswer }: { q: QuestionItem; chatId: string; disabled: boolean; onAnswer: (a: Answer) => void }) {
	const spec = q.code!;
	const [source, setSource] = useState(spec.starterCode ?? "");
	const [checking, setChecking] = useState(false);
	const drawing = useDrawing();
	const tests = useCodeRun(chatId, q.id, spec.runnable);
	const ready = source.trim().length > 0;

	async function submit(e: React.FormEvent) {
		e.preventDefault();
		if (!ready || disabled || checking) return;
		setChecking(true);
		// The tests run first, in this browser, so the tutor reads the result with the code.
		const run = spec.runnable ? await tests.execute(source) : null;
		setChecking(false);
		const images: TurnImage[] = drawing.images();
		drawing.clear();
		onAnswer({ type: "answer", toolUseId: q.id, answer: source, ...(run ? { run } : {}), ...(images.length ? { images } : {}) });
	}

	return (
		<form className="space-y-4" onSubmit={submit}>
			<CodeEditor value={source} onChange={setSource} language={spec.language} disabled={disabled} />
			{tests.run ? <RunResult run={tests.run} /> : null}
			{drawing.open ? <DrawingPad drawing={drawing} /> : null}
			<div className="flex flex-wrap items-center gap-3">
				<Button type="submit" size="lg" disabled={!ready || disabled || checking}>
					{checking ? "Checking" : "Send code"}
				</Button>
				{spec.runnable ? (
					<Button type="button" variant="secondary" size="lg" disabled={!ready || disabled || checking} onClick={() => void tests.execute(source)}>
						{tests.running ? "Checking" : "Run tests"}
					</Button>
				) : null}
				<DrawButton drawing={drawing} disabled={disabled} />
				<Button type="button" variant="ghost" size="lg" disabled={disabled || checking} onClick={() => onAnswer({ type: "answer", toolUseId: q.id, answer: "", dontKnow: true })}>
					I don't know
				</Button>
			</div>
			<p className="text-sm text-muted-foreground">{spec.runnable ? "The tests run in your own browser. Nothing runs on our servers." : "This one has no tests. Your tutor reads your code."}</p>
		</form>
	);
}
