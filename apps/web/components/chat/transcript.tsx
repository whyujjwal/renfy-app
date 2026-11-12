"use client";

import { Markdown } from "@/components/ui";
import { OUTCOME_WORDS, type QuestionItem } from "./state";
import { PlanList } from "./plan-list";
import { DrawingThumbs } from "./drawing-pad";
import { CodeFrame } from "@/components/ui/code-frame";
import { RunResult } from "./code-editor";
import { QuestionCard } from "./question-card";
import { ImageCard, LearnerFiles, WorkCard } from "./teaching-cards";
import type { TranscriptItem, TurnInput } from "./types";

type Answer = Extract<TurnInput, { type: "answer" }>;

/** Everything said so far. The open problem is left out: it lives in the dock below. */
export function Transcript({
	chatId = "",
	items,
	pending,
	busy,
	onAnswer,
}: {
	chatId?: string;
	items: TranscriptItem[];
	pending: string | null;
	busy: boolean;
	onAnswer: (a: Answer) => void;
}) {
	return (
		<div className="space-y-5">
			{items.map((item) => {
				switch (item.type) {
					case "learner":
						return (
							<div key={item.id} className="flex justify-end">
								<div className="flex max-w-[85%] flex-col items-end gap-2">
									{item.files?.length ? <LearnerFiles files={item.files} /> : null}
									{item.text ? <p className="whitespace-pre-wrap rounded-2xl bg-secondary px-4 py-2.5 text-lg [overflow-wrap:anywhere]">{item.text}</p> : null}
									<DrawingThumbs chatId={chatId} ids={item.drawings} />
								</div>
							</div>
						);
					case "thinking":
						return (
							<div key={item.id} className="flex justify-end">
								<div className="max-w-[85%] space-y-1 rounded-2xl bg-secondary px-4 py-2.5">
									<div className="font-mono text-xs text-muted-foreground">Your thinking</div>
									<p className="whitespace-pre-wrap text-lg [overflow-wrap:anywhere]">{item.text}</p>
									<DrawingThumbs chatId={chatId} ids={item.drawings} />
								</div>
							</div>
						);
					case "submission":
						return (
							<div key={item.id} className="flex justify-end">
								<div className="w-full max-w-[85%] space-y-2">
									<div className="font-mono text-xs text-muted-foreground">Your code</div>
									<CodeFrame code={item.code} language={item.language || undefined} className="my-0" />
									{item.thinking ? <p className="whitespace-pre-wrap rounded-2xl bg-secondary px-4 py-2.5 text-lg [overflow-wrap:anywhere]">{item.thinking}</p> : null}
									{item.run ? <RunResult run={item.run} /> : null}
									<DrawingThumbs chatId={chatId} ids={item.drawings} />
								</div>
							</div>
						);
					case "tutor":
						return item.markdown.trim() ? <Markdown key={item.id}>{item.markdown}</Markdown> : null;
					case "question": {
						const q: QuestionItem = item;
						return <QuestionCard key={q.id} q={q} chatId={chatId} active={!q.answered && q.id === pending} disabled={busy} onAnswer={onAnswer} />;
					}
					case "plan":
						return <PlanList key={item.id} plan={item} />;
					case "problem":
						if (item.open && item.id === pending) return null;
						return (
							<section key={item.id} className="space-y-2 rounded-2xl border border-border bg-card p-5">
								<div className="font-mono text-xs text-muted-foreground">Problem</div>
								<Markdown>{item.statement}</Markdown>
							</section>
						);
					case "conclusion":
						return (
							<section key={item.id} className="space-y-3 rounded-2xl border border-border bg-card p-5">
								<div className="font-mono text-xs text-muted-foreground">{OUTCOME_WORDS[item.outcome]}</div>
								<Markdown>{item.verdict}</Markdown>
								{item.modelSolution ? (
									<details className="group">
										<summary className="min-h-10 cursor-pointer py-2 text-base font-medium text-primary">See a model solution</summary>
										<Markdown className="pt-2">{item.modelSolution}</Markdown>
									</details>
								) : null}
							</section>
						);
					case "image":
						return <ImageCard key={item.id} item={item} />;
					case "work":
						return <WorkCard key={item.id} item={item} />;
					case "notice":
						return (
							<p key={item.id} className="text-center text-base text-muted-foreground">
								{item.text}
							</p>
						);
				}
			})}
		</div>
	);
}
