"use client";

import { useEffect, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useEndpoint, useMutate } from "@renfy/client/react";
import type { TutorAgent } from "@renfy/core/contract";
import { PROMPT_MAX, type PromptSegmentView } from "@renfy/core/workspace";
import { Button, Chip, Dialog, Spinner } from "@/components/ui";
import { cn } from "@/lib/cn";
import { errorText } from "./helpers";
import { Panel } from "./ui";
import { SwitchRow } from "./switch";

const AGENT_WORDS: Record<TutorAgent, string> = { prober: "the first assessment", teacher: "lessons", practitioner: "practice" };

function usedBy(agents: TutorAgent[]): string {
	if (agents.length === 3) return "Used in every session.";
	return `Used in ${agents.map((a) => AGENT_WORDS[a]).join(" and ")}.`;
}

/** The tutor's instructions, visible and editable. A learner's wording applies only in their own sessions. */
export function TutorSection() {
	const view = useEndpoint("prompts");
	const save = useMutation(useMutate("savePrompt", { invalidates: ["prompts"] }));
	const reset = useMutation(useMutate("resetPrompt", { invalidates: ["prompts"] }));
	const [picked, setPicked] = useState<string | null>(null);
	const [draft, setDraft] = useState("");
	const [message, setMessage] = useState<string | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [confirm, setConfirm] = useState(false);

	const segments = view.data?.segments ?? [];
	const current: PromptSegmentView | undefined = segments.find((s) => s.key === picked);
	const currentOverride = current?.override ?? null;
	useEffect(() => {
		setDraft(currentOverride ?? current?.text ?? "");
		setMessage(null);
		setError(null);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [picked, currentOverride === null]);

	if (view.isPending) {
		return (
			<div className="flex justify-center py-16">
				<Spinner className="size-6" label="Loading the tutor's instructions" />
			</div>
		);
	}
	if (view.isError) {
		return (
			<p role="alert" className="text-base text-destructive">
				The instructions could not load. Check your connection, then reload the page.
			</p>
		);
	}

	async function run(action: Promise<unknown>, done: string) {
		setError(null);
		setMessage(null);
		try {
			await action;
			setMessage(done);
		} catch (e) {
			setError(errorText(e, "That did not save. Please try again."));
		}
	}

	return (
		<div className="space-y-4">
			<Panel title="Tutor instructions" intro="These are the instructions the tutor follows. You can read them, and change the wording for your own sessions. Nobody else sees your changes.">
				<ul className="divide-y divide-border rounded-[10px] border border-border">
					{segments.map((s) => (
						<li key={s.key}>
							<button
								type="button"
								onClick={() => setPicked(s.key === picked ? null : s.key)}
								aria-expanded={s.key === picked}
								className={cn("flex min-h-12 w-full items-center gap-3 px-3.5 py-2 text-left transition-colors hover:bg-accent", s.key === picked && "bg-brand-soft")}
							>
								<span className="min-w-0 flex-1">
									<span className="block text-base font-medium">{s.title}</span>
									<span className="block text-sm text-muted-foreground">{usedBy(s.agents)}</span>
								</span>
								{s.override !== null ? <Chip tone={s.enabled ? "brand" : "neutral"}>{s.enabled ? "Your wording" : "Your wording, off"}</Chip> : <Chip>Default</Chip>}
							</button>
						</li>
					))}
				</ul>
			</Panel>

			{current ? (
				<Panel title={current.title} intro={`${usedBy(current.agents)} Your wording is used only in your own sessions.`}>
					<div className="space-y-1.5">
						<label htmlFor="prompt-text" className="block text-base font-medium">
							Instruction text
						</label>
						<textarea
							id="prompt-text"
							value={draft}
							maxLength={PROMPT_MAX}
							rows={14}
							spellCheck={false}
							onChange={(e) => {
								setDraft(e.target.value);
								setMessage(null);
							}}
							className="max-h-[28rem] min-h-48 w-full resize-y rounded-[10px] border border-input bg-card px-3.5 py-3 font-mono text-sm leading-relaxed text-foreground focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 max-md:text-[16px]"
						/>
						<p className="text-sm text-muted-foreground">
							{draft.length.toLocaleString("en")} of {PROMPT_MAX.toLocaleString("en")} characters. An empty box leaves this instruction out.
						</p>
					</div>
					{current.override !== null ? (
						<SwitchRow
							label="Use my wording"
							hint={current.enabled ? "Your wording is on for your sessions." : "Your wording is saved but off. The default is used."}
							checked={current.enabled}
							disabled={save.isPending}
							onChange={(next) => void run(save.mutateAsync({ params: { key: current.key }, body: { text: current.override!, enabled: next } }), next ? "Your wording is on." : "Your wording is off.")}
						/>
					) : null}
					<div className="flex flex-wrap items-center gap-2">
						<Button disabled={save.isPending || draft === (current.override ?? current.text)} onClick={() => void run(save.mutateAsync({ params: { key: current.key }, body: { text: draft, enabled: true } }), "Saved. Your wording is on.")}>
							{save.isPending ? "Saving" : "Save my wording"}
						</Button>
						{current.override !== null ? (
							<Button variant="secondary" disabled={reset.isPending} onClick={() => setConfirm(true)}>
								Reset to default
							</Button>
						) : null}
					</div>
					{error ? (
						<p role="alert" className="text-sm text-destructive">
							{error}
						</p>
					) : (
						<p role="status" aria-live="polite" className="min-h-5 text-sm text-muted-foreground">
							{message ?? (current.override === null ? "This is the default text." : "")}
						</p>
					)}
				</Panel>
			) : (
				<p className="text-base text-muted-foreground">Pick an instruction to read it.</p>
			)}

			<Dialog open={confirm} onClose={() => setConfirm(false)} title="Reset to the default?" description="Your wording for this instruction is deleted, and the default text is used again.">
				<div className="mt-5 flex justify-end gap-2">
					<Button variant="secondary" onClick={() => setConfirm(false)}>
						Cancel
					</Button>
					<Button
						variant="destructive"
						onClick={() => {
							setConfirm(false);
							if (current) void run(reset.mutateAsync({ params: { key: current.key } }), "Back to the default.");
						}}
					>
						Reset to default
					</Button>
				</div>
			</Dialog>
		</div>
	);
}
