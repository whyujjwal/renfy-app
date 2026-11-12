"use client";

import { useRef, useState, type ReactNode } from "react";
import { SendHorizontal } from "lucide-react";
import { Button, Markdown, Textarea } from "@/components/ui";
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
}: {
	label: string;
	placeholder: string;
	button: string;
	disabled: boolean;
	rows: number;
	onSend: (text: string) => void;
	hint?: string;
}) {
	const [text, setText] = useState("");
	const wrap = useRef<HTMLSpanElement>(null);
	const send = () => {
		const t = text.trim();
		if (!t || disabled) return;
		setText("");
		onSend(t);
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
			<div className="flex items-center justify-between gap-3">
				<DictateButton disabled={disabled} onText={(spoken) => setText((cur) => joinDictation(cur, spoken))} />
				<span className="hidden text-sm text-muted-foreground lg:inline">{hint ?? "Enter sends. Shift and Enter starts a new line."}</span>
				<Button type="submit" className="ml-auto" disabled={disabled || text.trim().length === 0}>
					<SendHorizontal aria-hidden="true" />
					{button}
				</Button>
			</div>
		</form>
	);
}

/** Free text to the tutor, when nothing is waiting for an answer. */
export function Composer({ disabled, busyLabel, onSend }: { disabled: boolean; busyLabel?: string | null; onSend: (text: string) => void }) {
	return <SendField label="Message the tutor" placeholder={busyLabel ?? "Ask a question, or say what you think."} button="Send" disabled={disabled} rows={2} onSend={onSend} />;
}

/** Practice: the open problem, and a field for how you are thinking about it. */
export function ProblemDock({ statement, disabled, onSend }: { statement: string; disabled: boolean; onSend: (text: string) => void }) {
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
