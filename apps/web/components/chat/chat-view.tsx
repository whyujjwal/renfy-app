"use client";

import { useEffect, useRef } from "react";
import { Spinner, BudgetNotice, Button, LinkButton } from "@/components/ui";
import { Equipment } from "@/components/ui/equipment";
import { PageTitle } from "@/components/shell/top-bar";
import { FindBar } from "@/components/workspace/session-find";
import { SideQuestions } from "@/components/workspace/side-question";
import { ModelBar } from "@/components/models/model-bar";
import { AttachComposer } from "./attachments";
import { CodeProblemDock, Dock, ProblemDock } from "./docks";
import { LessonBar } from "./lesson-bar";
import { betweenProblems, lessonTitle, pendingOf, type ProblemItem } from "./state";
import { GraphContextCard } from "@/components/graph/graph-context-card";
import { Transcript } from "./transcript";
import type { TurnInput } from "./types";
import { useLessonChat } from "./use-lesson-chat";

const STATUS_WORDS = { thinking: "The tutor is thinking", searching: "The tutor is looking something up", writing: "The tutor is writing" } as const;

/** The lesson: transcript, the tutor's live answer, and the one thing it needs from you next. */
export function ChatView({ chatId }: { chatId: string }) {
	const lesson = useLessonChat(chatId);
	const { chat, items, pending, streaming, elsewhere, status, error, notice, contextNote, send } = lesson;
	const busy = streaming || elsewhere;
	const end = useRef<HTMLDivElement>(null);
	const started = useRef(false);

	// A brand-new chat has nothing in it yet: the tutor opens it.
	useEffect(() => {
		if (!chat || started.current) return;
		if (chat.items.length === 0 && !chat.running && !streaming) {
			started.current = true;
			void send({ type: "start" });
		}
	}, [chat, streaming, send]);

	// Keep the newest line in view, unless the learner scrolled up to read.
	const stick = useRef(true);
	useEffect(() => {
		const main = document.getElementById("main");
		if (!main) return;
		const onScroll = () => {
			stick.current = main.scrollHeight - main.scrollTop - main.clientHeight < 240;
		};
		main.addEventListener("scroll", onScroll, { passive: true });
		return () => main.removeEventListener("scroll", onScroll);
	}, []);
	useEffect(() => {
		const main = document.getElementById("main");
		if (main && stick.current) main.scrollTo({ top: main.scrollHeight });
	});

	if (lesson.loading) {
		return (
			<div className="flex justify-center py-24">
				<Spinner className="size-6" label="Loading the lesson" />
			</div>
		);
	}
	if (lesson.loadError || !chat) {
		return (
			<div className="mx-auto flex max-w-md flex-col items-center px-2 py-16 text-center">
				<Equipment kind="kettlebell-ghost" size={96} />
				<h1 className="mt-5 text-balance text-[28px] leading-[1.15]">We could not open this session</h1>
				<p className="mt-3 text-lg text-muted-foreground">It may have been deleted, or it may belong to another account.</p>
				<div className="mt-6 flex flex-wrap items-center justify-center gap-3">
					<LinkButton href="/today">Go to Today</LinkButton>
					<LinkButton href="/tracks" variant="secondary">
						See your tracks
					</LinkButton>
				</div>
			</div>
		);
	}

	const answer = (a: Extract<TurnInput, { type: "answer" }>) => void send(a);
	const open = pendingOf(items, pending);
	const practice = chat.agent === "practitioner";
	const problem: ProblemItem | null = open?.type === "problem" && open.open ? open : null;
	const waitingOnQuestion = open?.type === "question" && !open.answered;
	const afterConclusion = practice && !open && betweenProblems(items);

	return (
		<div className="flex min-h-[calc(100dvh-8.5rem)] flex-col md:min-h-[calc(100dvh-9.5rem)]">
			<PageTitle title={lessonTitle(chat)} />
			<FindBar />
			<LessonBar chat={chat} items={items} busy={busy} />
			<div className="mx-auto flex w-full max-w-3xl justify-end pt-2">
				<SideQuestions chatId={chatId} />
			</div>

			<div data-find-scope className="mx-auto w-full max-w-3xl flex-1 space-y-5 pt-6">
				{chat.graphContext ? <GraphContextCard data={chat.graphContext} /> : null}
				<Transcript chatId={chatId} items={items} pending={pending} busy={busy} onAnswer={answer} />

				{streaming ? (
					<p role="status" className="flex items-center gap-2 text-base text-muted-foreground">
						<Spinner className="size-4" label="Working" />
						{STATUS_WORDS[status ?? "thinking"]}
					</p>
				) : null}
				{elsewhere ? (
					<p role="status" className="flex items-center gap-2 text-base text-muted-foreground">
						<Spinner className="size-4" label="Working" />
						The tutor is still answering. This page will fill in when it is done.
					</p>
				) : null}
				{notice ? <BudgetNotice notice={notice} /> : null}
				{contextNote ? (
					<p role="status" className="text-base text-muted-foreground">
						{contextNote}
					</p>
				) : null}
				{error ? (
					<p role="alert" className="text-base text-destructive">
						{error}
					</p>
				) : null}
				<div ref={end} />
			</div>

			{problem?.code ? (
				<Dock>
					<CodeProblemDock chatId={chatId} problemId={problem.id} statement={problem.statement} code={problem.code} disabled={busy} onSend={(c) => void send({ type: "code", ...c })} />
				</Dock>
			) : problem ? (
				<Dock>
					<ProblemDock statement={problem.statement} disabled={busy} onSend={(text, images) => void send({ type: "thinking", text, ...(images ? { images } : {}) })} />
				</Dock>
			) : waitingOnQuestion ? null : (
				<Dock>
					{afterConclusion ? (
						<div className="mb-3 flex flex-wrap items-center justify-between gap-3">
							<p className="text-base text-muted-foreground">Ready for another one?</p>
							<Button size="lg" disabled={busy} onClick={() => void send({ type: "next" })}>
								Next problem
							</Button>
						</div>
					) : null}
					<AttachComposer disabled={busy} busyLabel={busy ? "The tutor is answering. You can write once it is done." : null} onSend={(text, fileIds, images) => void send({ type: "text", text, ...(fileIds.length ? { fileIds } : {}), ...(images?.length ? { images } : {}) })} footer={<ModelBar chatId={chatId} busy={busy} />} />
				</Dock>
			)}
		</div>
	);
}
