"use client";

import { useRef, useState, type ReactNode } from "react";
import { SendHorizontal } from "lucide-react";
import type { CodeSpec } from "@renfy/core/contract";
import type { CodeRun, TurnImage } from "@renfy/core/plugins";
import { Button, Markdown, Textarea } from "@/components/ui";
import { hasInk } from "@/lib/drawing";
import { CodeEditor, RunResult } from "./code-editor";
import { DrawButton, DrawingPad, useDrawing } from "./drawing-pad";
import { useCodeRun } from "./use-code-run";
import { DictateButton } from "@/components/workspace/dictate-button";
import { joinDictation } from "@renfy/core/dictation";

/** Sticks to the bottom of the page; on a phone it clears the home bar. */
export function Dock({ children }: { children: ReactNode }) {
	return (
		<div className="sticky bottom-0 z-10 -mx-4 mt-6 border-t border-border bg-background px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 sm:-mx-6 sm:px-6">
			<div className="mx-auto max-w-3xl">{children}</div>
		</div>
	);
}

/** A field where Enter sends and Shift+Enter starts a new line. */
function SendField({
	label,
	placeholder,
	button,
	disabled,
	rows,
	onSend,
	hint,
	footer,
}: {
	label: string;
	placeholder: string;
	button: string;
	disabled: boolean;
	rows: number;
	onSend: (text: string, images?: TurnImage[]) => void;
	hint?: string;
	footer?: ReactNode;
}) {
	const [text, setText] = useState("");
	const drawing = useDrawing();
	const wrap = useRef<HTMLSpanElement>(null);
	const send = () => {
		const images = drawing.images();
		const t = text.trim() || (images.length ? "Here is my drawing." : "");
		if (!t || disabled) return;
		setText("");
		drawing.clear();
		if (images.length) onSend(t, images);
		else onSend(t);
		wrap.current?.querySelector<HTMLTextAreaElement>("textarea")?.focus();
	};
	return (
		<form
			className="space-y-2"
			onSubmit={(e) => {
				e.preventDefault();
				send();
			}}
		>
			<label className="block text-base font-medium">
				{label}
				<span ref={wrap} className="block">
				<Textarea
					className="mt-1.5 max-h-48 min-h-12 font-normal"
					rows={rows}
					value={text}
					maxLength={8000}
					placeholder={placeholder}
					onChange={(e) => setText(e.target.value)}
					onKeyDown={(e) => {
						if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
							e.preventDefault();
							send();
						}
					}}
				/>
				</span>
			</label>
			{drawing.open ? <DrawingPad drawing={drawing} /> : null}
			<div className="flex items-center justify-between gap-3">
				<span className="flex items-center gap-3">
					<DrawButton drawing={drawing} disabled={disabled} />
					<DictateButton disabled={disabled} onText={(spoken) => setText((cur) => joinDictation(cur, spoken))} />
					<span className="hidden text-sm text-muted-foreground lg:inline">{hint ?? "Enter sends. Shift and Enter starts a new line."}</span>
				</span>
				<Button type="submit" className="ml-auto" disabled={disabled || (text.trim().length === 0 && !hasInk(drawing.strokes))}>
					<SendHorizontal aria-hidden="true" />
					{button}
				</Button>
			</div>
			{footer}
		</form>
	);
}

/** Free text to the tutor, when nothing is waiting for an answer. */
export function Composer({ disabled, busyLabel, onSend, footer }: { disabled: boolean; busyLabel?: string | null; onSend: (text: string, images?: TurnImage[]) => void; footer?: ReactNode }) {
	return <SendField label="Message the tutor" placeholder={busyLabel ?? "Ask a question, or say what you think."} button="Send" disabled={disabled} rows={2} onSend={onSend} footer={footer} />;
}

/** Practice: the open problem, and a field for how you are thinking about it. */
export function ProblemDock({ statement, disabled, onSend }: { statement: string; disabled: boolean; onSend: (text: string, images?: TurnImage[]) => void }) {
	return (
		<div className="space-y-3">
			<details open className="group rounded-xl bg-secondary/60">
				<summary className="flex min-h-10 cursor-pointer items-center px-3.5 text-base font-medium">The problem</summary>
				<div className="max-h-[26dvh] overflow-y-auto px-3.5 pb-3">
					<Markdown>{statement}</Markdown>
				</div>
			</details>
			<SendField label="Your thinking" placeholder="Work here. Think out loud." button="Send" disabled={disabled} rows={3} onSend={onSend} />
		</div>
	);
}

/** Practice, for a coding problem: the statement, an editor, the tests if there are any, and a field for your thinking. */
export function CodeProblemDock({
	chatId,
	problemId,
	statement,
	code,
	disabled,
	onSend,
}: {
	chatId: string;
	problemId: string;
	statement: string;
	code: CodeSpec;
	disabled: boolean;
	onSend: (input: { code: string; text?: string; run?: CodeRun; images?: TurnImage[] }) => void;
}) {
	const [source, setSource] = useState(code.starterCode ?? "");
	const [thinking, setThinking] = useState("");
	const drawing = useDrawing();
	const tests = useCodeRun(chatId, problemId, code.runnable);
	const [checking, setChecking] = useState(false);

	async function submit(e: React.FormEvent) {
		e.preventDefault();
		if (disabled || checking || !source.trim()) return;
		setChecking(true);
		// Run the tests first, so the tutor sees the result with the code.
		const run = code.runnable ? ((await tests.execute(source)) ?? undefined) : undefined;
		setChecking(false);
		const images = drawing.images();
		drawing.clear();
		setThinking("");
		onSend({ code: source, ...(thinking.trim() ? { text: thinking.trim() } : {}), ...(run ? { run } : {}), ...(images.length ? { images } : {}) });
	}

	return (
		<form className="space-y-3" onSubmit={submit}>
			<details open className="group rounded-xl bg-secondary/60">
				<summary className="flex min-h-10 cursor-pointer items-center px-3.5 text-base font-medium">The problem</summary>
				<div className="max-h-[22dvh] overflow-y-auto px-3.5 pb-3">
					<Markdown>{statement}</Markdown>
				</div>
			</details>
			<CodeEditor value={source} onChange={setSource} language={code.language} disabled={disabled} />
			{tests.run ? <RunResult run={tests.run} /> : null}
			<label className="block text-base font-medium">
				Your thinking
				<Textarea className="mt-1.5 max-h-40 min-h-12 font-normal" rows={2} value={thinking} maxLength={8000} onChange={(e) => setThinking(e.target.value)} placeholder="Say what you tried. This is optional." />
			</label>
			{drawing.open ? <DrawingPad drawing={drawing} /> : null}
			<div className="flex flex-wrap items-center gap-3">
				<DrawButton drawing={drawing} disabled={disabled} />
				{code.runnable ? (
					<Button type="button" variant="secondary" disabled={disabled || checking || !source.trim()} onClick={() => void tests.execute(source)}>
						{tests.running ? "Checking" : "Run tests"}
					</Button>
				) : null}
				<Button type="submit" className="ml-auto" disabled={disabled || checking || !source.trim()}>
					{checking ? "Checking" : "Send code"}
				</Button>
			</div>
		</form>
	);
}
