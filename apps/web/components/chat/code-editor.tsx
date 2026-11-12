"use client";

import { useId, useRef } from "react";
import type { CodeRun } from "@renfy/core/plugins";
import { CodeFrame } from "@/components/ui/code-frame";
import { cn } from "@/lib/cn";

/**
 * A plain editor for code: monospace, line numbers, Tab indents. It does not colour the code. Press Escape, then
 * Tab, to leave it with the keyboard.
 */
export function CodeEditor({ value, onChange, language, disabled }: { value: string; onChange: (v: string) => void; language: string; disabled?: boolean }) {
	const gutter = useRef<HTMLDivElement>(null);
	const id = useId();
	const lines = Math.max(1, value.split("\n").length);
	const escaped = useRef(false);
	return (
		<div className="overflow-hidden rounded-xl border border-input bg-card focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/30">
			<div className="flex min-h-10 items-center justify-between border-b border-border bg-secondary px-3.5 text-sm text-muted-foreground">
				<span>{language || "Code"}</span>
				<span id={`${id}-hint`} className="hidden sm:inline">
					Tab indents. Escape, then Tab, leaves the editor.
				</span>
			</div>
			<div className="flex max-h-[22rem] min-h-40">
				<div ref={gutter} aria-hidden="true" className="select-none overflow-hidden border-r border-border px-3 py-3 text-right font-mono text-sm leading-relaxed text-muted-foreground">
					{Array.from({ length: lines }, (_, i) => (
						<span key={i} className="block">
							{i + 1}
						</span>
					))}
				</div>
				<textarea
					aria-label="Your code"
					aria-describedby={`${id}-hint`}
					value={value}
					disabled={disabled}
					spellCheck={false}
					autoCapitalize="off"
					autoCorrect="off"
					wrap="off"
					maxLength={20000}
					onChange={(e) => onChange(e.target.value)}
					onScroll={(e) => {
						if (gutter.current) gutter.current.scrollTop = e.currentTarget.scrollTop;
					}}
					onKeyDown={(e) => {
						if (e.key === "Escape") {
							escaped.current = true;
							return;
						}
						if (e.key === "Tab" && !e.shiftKey && !escaped.current) {
							e.preventDefault();
							const t = e.currentTarget;
							const next = `${value.slice(0, t.selectionStart)}  ${value.slice(t.selectionEnd)}`;
							const at = t.selectionStart + 2;
							onChange(next);
							requestAnimationFrame(() => t.setSelectionRange(at, at));
						}
						escaped.current = false;
					}}
					className={cn("min-w-0 flex-1 resize-none overflow-auto bg-transparent px-3 py-3 font-mono text-sm leading-relaxed text-foreground outline-none max-md:text-[16px]")}
				/>
			</div>
		</div>
	);
}

const STATUS_WORDS: Record<CodeRun["status"], string> = { passed: "Tests passed", failed: "Tests failed", error: "The tests could not run" };

/** What a test run reported. It describes the tests, not whether the answer is right. */
export function RunResult({ run }: { run: CodeRun }) {
	return (
		<div role="status" className="space-y-2 rounded-xl border border-border bg-secondary px-3.5 py-3">
			<p className={cn("text-base font-medium", run.status === "passed" ? "text-success" : run.status === "failed" ? "text-destructive" : "text-muted-foreground")}>{STATUS_WORDS[run.status]}</p>
			{run.summary ? <p className="text-base">{run.summary}</p> : null}
			{run.output.trim() ? <CodeFrame code={run.output} language="Output" className="my-0" /> : null}
		</div>
	);
}
