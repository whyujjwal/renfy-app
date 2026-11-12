"use client";

import { useEffect, useState } from "react";
import { MessageCircleQuestion } from "lucide-react";
import { useApi, useEndpoint } from "@renfy/client/react";
import { ApiError } from "@renfy/client";
import { keyEventName } from "@renfy/core/keyboard";
import { SIDE_QUESTION_MAX, SIDE_QUOTE_MAX, type SideQuestionView } from "@renfy/core/workspace";
import { useQueryClient } from "@tanstack/react-query";
import { Button, Dialog, Markdown, Spinner, Textarea } from "@/components/ui";

/** The words selected inside the lesson right now, if any. */
function selectedLessonText(): string {
	const sel = window.getSelection();
	const text = sel?.toString().trim() ?? "";
	if (!text || !sel?.anchorNode) return "";
	const el = sel.anchorNode instanceof Element ? sel.anchorNode : sel.anchorNode.parentElement;
	return el?.closest("[data-find-scope]") ? text.slice(0, SIDE_QUOTE_MAX) : "";
}

/**
 * Ask a question on the side. The answer is kept apart from the lesson: the lesson, its plan and the question the
 * tutor is waiting on stay exactly as they were. Select words in the lesson first to ask about them.
 */
export function SideQuestions({ chatId }: { chatId: string }) {
	const api = useApi();
	const qc = useQueryClient();
	const [open, setOpen] = useState(false);
	const [question, setQuestion] = useState("");
	const [quote, setQuote] = useState("");
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [notice, setNotice] = useState<{ title: string; body: string } | null>(null);
	const list = useEndpoint("sideQuestions", { params: { id: chatId } }, { enabled: open });

	useEffect(() => {
		const show = () => {
			setQuote(selectedLessonText());
			setError(null);
			setNotice(null);
			setOpen(true);
		};
		window.addEventListener(keyEventName("side-question"), show);
		return () => window.removeEventListener(keyEventName("side-question"), show);
	}, []);

	async function ask() {
		const q = question.trim();
		if (!q || busy) return;
		setBusy(true);
		setError(null);
		setNotice(null);
		try {
			await api.call("askSideQuestion", { params: { id: chatId }, body: { question: q, ...(quote ? { quote } : {}) } });
			setQuestion("");
			setQuote("");
			await qc.invalidateQueries({ queryKey: ["sideQuestions"] });
		} catch (e) {
			if (e instanceof ApiError && e.notice) setNotice({ title: e.notice.title, body: e.notice.body });
			else setError(e instanceof Error && e.message ? e.message : "The tutor could not answer that. Try again in a moment.");
		} finally {
			setBusy(false);
		}
	}

	const earlier: SideQuestionView[] = list.data ?? [];
	return (
		<>
			<Button variant="ghost" size="sm" onClick={() => window.dispatchEvent(new Event(keyEventName("side-question")))}>
				<MessageCircleQuestion aria-hidden="true" />
				Ask a side question
			</Button>
			<Dialog open={open} onClose={() => setOpen(false)} title="Side question" description="Ask about something in the lesson. It does not change the lesson, and the tutor will not mark it." className="sm:max-w-xl">
				<div className="space-y-4">
					{list.isPending ? (
						<div className="flex justify-center py-3">
							<Spinner className="size-5" label="Loading earlier side questions" />
						</div>
					) : earlier.length > 0 ? (
						<ul className="max-h-[40dvh] space-y-4 overflow-y-auto" aria-label="Earlier side questions">
							{earlier.map((s) => (
								<li key={s.id} className="space-y-1.5">
									{s.quote ? <p className="border-l-2 border-border pl-3 text-sm text-muted-foreground">{s.quote}</p> : null}
									<p className="text-base font-medium">{s.question}</p>
									<Markdown>{s.answer}</Markdown>
								</li>
							))}
						</ul>
					) : (
						<p className="text-base text-muted-foreground">Nothing asked yet. Type a question below.</p>
					)}
					<form
						className="space-y-3"
						onSubmit={(e) => {
							e.preventDefault();
							void ask();
						}}
					>
						{quote ? (
							<p className="flex items-start gap-2 rounded-xl bg-secondary px-3 py-2 text-sm">
								<span className="min-w-0 flex-1 text-muted-foreground">
									About: <span className="text-foreground">{quote.length > 160 ? `${quote.slice(0, 160)}...` : quote}</span>
								</span>
								<button type="button" onClick={() => setQuote("")} className="min-h-8 shrink-0 font-medium text-primary hover:underline">
									Clear
								</button>
							</p>
						) : null}
						<div className="space-y-1.5">
							<label htmlFor="side-question-text" className="block text-base font-medium">
								Your question
							</label>
							<Textarea
								id="side-question-text"
								data-autofocus
								rows={3}
								maxLength={SIDE_QUESTION_MAX}
								value={question}
								onChange={(e) => setQuestion(e.target.value)}
								onKeyDown={(e) => {
									if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
										e.preventDefault();
										void ask();
									}
								}}
								placeholder="What does this word mean here?"
							/>
						</div>
						{error ? (
							<p role="alert" className="text-sm text-destructive">
								{error}
							</p>
						) : null}
						{notice ? (
							<div role="status" className="space-y-1 rounded-xl bg-secondary px-3 py-2.5">
								<p className="text-base font-medium">{notice.title}</p>
								<p className="text-sm text-muted-foreground">{notice.body}</p>
							</div>
						) : null}
						<div className="flex justify-end gap-2">
							<Button type="button" variant="secondary" onClick={() => setOpen(false)}>
								Close
							</Button>
							<Button type="submit" disabled={busy || question.trim().length === 0}>
								{busy ? "Asking" : "Ask"}
							</Button>
						</div>
					</form>
				</div>
			</Dialog>
		</>
	);
}
