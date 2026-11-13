import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiProvider } from "@renfy/client/react";
import type { ApiClient } from "@renfy/client";
import { budgetNotice } from "@renfy/core/budget";
import type { ChatView, TranscriptItem, TutorStreamEvent } from "@renfy/core/contract";
import { ChatView as ChatPage } from "@/components/chat";
import { PlanList } from "@/components/chat/plan-list";
import { QuestionCard } from "@/components/chat/question-card";
import { Composer, ProblemDock } from "@/components/chat/docks";
import { TopBarProvider } from "@/components/shell/top-bar";
import type { QuestionItem } from "@/components/chat/state";

// Dictation has its own tests (dictation.test.tsx); these tests are about the chat itself.
vi.mock("@/components/workspace/dictate-button", () => ({ DictateButton: () => null }));
vi.mock("@/components/workspace/side-question", () => ({ SideQuestions: () => null }));
vi.mock("@/components/workspace/session-find", () => ({ FindBar: () => null }));
const router = vi.hoisted(() => ({ push: (() => {}) as (to: string) => void }));
vi.mock("next/navigation", () => ({ useRouter: () => router, usePathname: () => "/chat/c1" }));

afterEach(cleanup);
const at = "2026-11-12T10:00:00.000Z";

const quiz = (over: Partial<QuestionItem> = {}): QuestionItem => ({
	type: "question",
	id: "q1",
	tool: "quiz",
	stage: "predict",
	question: "What happens next?",
	options: [
		{ label: "It grows", value: "grow" },
		{ label: "It shrinks", value: "shrink" },
	],
	at,
	...over,
});

describe("QuestionCard", () => {
	it("sends a single choice with how sure the learner is", () => {
		const onAnswer = vi.fn();
		render(<QuestionCard q={quiz()} active disabled={false} onAnswer={onAnswer} />);
		const answer = screen.getByRole("button", { name: "Answer" }) as HTMLButtonElement;
		expect(answer.disabled).toBe(true);
		fireEvent.click(screen.getByLabelText("It grows"));
		fireEvent.click(screen.getByRole("button", { name: "Very sure" }));
		fireEvent.click(answer);
		expect(onAnswer).toHaveBeenCalledWith({ type: "answer", toolUseId: "q1", answer: "grow", confidence: 3 });
	});

	it("sends several values for a multi-select", () => {
		const onAnswer = vi.fn();
		render(<QuestionCard q={quiz({ tool: "ask", multiSelect: true })} active disabled={false} onAnswer={onAnswer} />);
		fireEvent.click(screen.getByLabelText("It grows"));
		fireEvent.click(screen.getByLabelText("It shrinks"));
		fireEvent.click(screen.getByRole("button", { name: "Answer" }));
		expect(onAnswer).toHaveBeenCalledWith({ type: "answer", toolUseId: "q1", answer: ["grow", "shrink"] });
		expect(screen.queryByText("How sure are you?")).toBeNull();
	});

	it("lets a graded question be skipped with I don't know", () => {
		const onAnswer = vi.fn();
		render(<QuestionCard q={quiz({ tool: "probe" })} active disabled={false} onAnswer={onAnswer} />);
		fireEvent.click(screen.getByRole("button", { name: "I don't know" }));
		expect(onAnswer).toHaveBeenCalledWith({ type: "answer", toolUseId: "q1", answer: "", dontKnow: true });
	});

	it("takes free text for a recall question and has no I don't know", () => {
		const onAnswer = vi.fn();
		render(<QuestionCard q={quiz({ tool: "recall", options: undefined })} active disabled={false} onAnswer={onAnswer} />);
		expect(screen.queryByRole("button", { name: "I don't know" })).toBeNull();
		fireEvent.change(screen.getByLabelText("Your answer"), { target: { value: "  from memory " } });
		fireEvent.click(screen.getByRole("button", { name: "Answer" }));
		expect(onAnswer).toHaveBeenCalledWith({ type: "answer", toolUseId: "q1", answer: "from memory" });
	});

	it("keeps a check question behind a button until it is opened", () => {
		render(<QuestionCard q={quiz({ stage: "check" })} active disabled={false} onAnswer={vi.fn()} />);
		expect(screen.queryByText("What happens next?")).toBeNull();
		fireEvent.click(screen.getByRole("button", { name: /Check your understanding/ }));
		expect(screen.getByText("What happens next?")).toBeTruthy();
	});

	it("says plainly whether an answer was right and shows the explanation", () => {
		const { rerender } = render(
			<QuestionCard
				q={quiz({ answered: { answer: "shrink", correct: false, correctAnswer: "It grows", explanation: "Growth wins here." } })}
				active={false}
				disabled={false}
				onAnswer={vi.fn()}
			/>,
		);
		expect(screen.getByText("Not quite.")).toBeTruthy();
		expect(screen.getByText("It shrinks")).toBeTruthy();
		expect(screen.getByText("It grows")).toBeTruthy();
		expect(screen.getByText("Growth wins here.")).toBeTruthy();
		rerender(<QuestionCard q={quiz({ answered: { answer: "grow", correct: true, explanation: "Yes." } })} active={false} disabled={false} onAnswer={vi.fn()} />);
		expect(screen.getByText("Correct.")).toBeTruthy();
	});
});

describe("PlanList", () => {
	it("marks the current step", () => {
		render(<PlanList plan={{ type: "plan", id: "p", mermaid: "", at, current: "b", nodes: [{ id: "a", title: "Warm up" }, { id: "b", title: "The idea" }, { id: "c", title: "Try it" }] }} />);
		const items = screen.getAllByRole("listitem");
		expect(items).toHaveLength(3);
		expect(items[1]!.getAttribute("aria-current")).toBe("step");
		expect(items[0]!.getAttribute("aria-current")).toBeNull();
	});
});

describe("docks", () => {
	it("sends thinking on Enter and keeps Shift and Enter for a new line", () => {
		const onSend = vi.fn();
		render(<ProblemDock statement="Find x." disabled={false} onSend={onSend} />);
		const box = screen.getByLabelText("Your thinking");
		fireEvent.change(box, { target: { value: "Try x = 2" } });
		fireEvent.keyDown(box, { key: "Enter", shiftKey: true });
		expect(onSend).not.toHaveBeenCalled();
		fireEvent.keyDown(box, { key: "Enter" });
		expect(onSend).toHaveBeenCalledWith("Try x = 2");
		expect((box as HTMLTextAreaElement).value).toBe("");
	});

	it("does not send while the tutor is answering", () => {
		const onSend = vi.fn();
		render(<Composer disabled onSend={onSend} />);
		const box = screen.getByLabelText("Message the tutor");
		fireEvent.change(box, { target: { value: "hello" } });
		fireEvent.keyDown(box, { key: "Enter" });
		expect(onSend).not.toHaveBeenCalled();
	});
});

// ---------------------------------------------------------------- the whole page, with a scripted API

function chatView(over: Partial<ChatView> = {}): ChatView {
	return {
		id: "c1",
		title: "Lesson one",
		purpose: "free",
		trackId: null,
		sectionKey: null,
		updatedAt: at,
		agent: "teacher",
		running: false,
		items: [],
		pending: null,
		review: null,
		section: null,
		...over,
	};
}

function mount(opts: { today?: () => unknown; chat: () => ChatView; script?: (input: unknown, emit: (e: TutorStreamEvent) => void) => void; other?: (name: string) => unknown }) {
	const streamTurn = vi.fn(async (_id: string, input: unknown, onEvent: (e: TutorStreamEvent) => void) => {
		opts.script?.(input, onEvent);
	});
	const call = vi.fn(async (name: string) => {
		if (name === "chat") return opts.chat();
		if (name === "today" && opts.today) return opts.today();
		const answer = opts.other?.(name);
		if (answer !== undefined) return answer;
		throw new Error(`unexpected ${name}`);
	});
	const client = { call, streamTurn, options: {} } as unknown as ApiClient;
	const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
	render(
		<QueryClientProvider client={qc}>
			<ApiProvider client={client}>
				<TopBarProvider>
					<ChatPage chatId="c1" />
				</TopBarProvider>
			</ApiProvider>
		</QueryClientProvider>,
	);
	return { streamTurn, call };
}

describe("ChatView", () => {
	it("shows the track's cover, the section and Finish section, with no set count or ticks", async () => {
		const { call } = mount({
			chat: () => chatView({ purpose: "lesson", section: { trackId: "t1", trackTitle: "Linear algebra", key: "s1", title: "Vectors", kind: "lesson", done: false } }),
			script: (_i, emit) => emit({ type: "done", agent: "teacher", pending: null }),
		});
		expect(await screen.findByRole("button", { name: /^Finish/ })).toBeTruthy();
		expect(screen.getByRole("link", { name: "Linear algebra" }).getAttribute("href")).toBe("/tracks/t1");
		expect(screen.getAllByText("Vectors").length).toBeGreaterThan(0);
		expect(screen.queryByText(/Set \d of 3/)).toBeNull();
		expect(screen.queryByRole("img", { name: /Set \d of 3/ })).toBeNull();
		// The day's plan is not asked for.
		expect(call.mock.calls.some(([name]) => name === "today")).toBe(false);
	});

	it("finishes a section in place: no Set complete, and a way back to the track", async () => {
		let done = false;
		const { call } = mount({
			chat: () => chatView({ purpose: "lesson", section: { trackId: "t1", trackTitle: "Linear algebra", key: "s1", title: "Vectors", kind: "lesson", done } }),
			script: (_i, emit) => emit({ type: "done", agent: "teacher", pending: null }),
			other: (name) => {
				if (name === "updateSection") {
					done = true;
					return {};
				}
				return undefined;
			},
		});
		fireEvent.click(await screen.findByRole("button", { name: /^Finish/ }));
		fireEvent.click(screen.getByRole("button", { name: "Skip" }));
		expect(await screen.findByRole("link", { name: "Back to the track" })).toBeTruthy();
		expect(screen.getByRole("link", { name: "Back to the track" }).getAttribute("href")).toBe("/tracks/t1");
		expect(screen.getByText("Finished")).toBeTruthy();
		expect(call).toHaveBeenCalledWith("updateSection", expect.objectContaining({ params: { id: "t1", key: "s1" }, body: { done: true } }));
		expect(screen.queryByRole("dialog")).toBeNull();
		expect(screen.queryByText(/Set complete|Workout complete|Next set/i)).toBeNull();
	});

	it("finishes practice back on the track's page, with no Set complete", async () => {
		const pushed: string[] = [];
		router.push = (to: string) => void pushed.push(to);
		mount({
			chat: () => chatView({ purpose: "workout", agent: "practitioner", section: { trackId: "t1", trackTitle: "Linear algebra", key: "s1", title: "Vectors", kind: "lesson", done: true } }),
			script: (_i, emit) => emit({ type: "done", agent: "practitioner", pending: null }),
		});
		fireEvent.click(await screen.findByRole("button", { name: "Finish practice" }));
		expect(pushed).toEqual(["/tracks/t1"]);
		expect(screen.queryByRole("dialog")).toBeNull();
	});

	it("opens an empty chat by asking the tutor to start", async () => {
		const { streamTurn } = mount({
			chat: () => chatView(),
			script: (_i, emit) => emit({ type: "done", agent: "teacher", pending: null }),
		});
		await waitFor(() => expect(streamTurn).toHaveBeenCalledTimes(1));
		expect(streamTurn.mock.calls[0]![1]).toEqual({ type: "start" });
	});

	it("shows the learner's words at once and the tutor's reply as it streams", async () => {
		let saved = chatView({ items: [{ type: "tutor", id: "t0", markdown: "Welcome.", at }] });
		const { streamTurn } = mount({
			chat: () => saved,
			script: (_i, emit) => {
				emit({ type: "status", status: "writing" });
				emit({ type: "text", itemId: "t1", delta: "Good " });
				emit({ type: "text", itemId: "t1", delta: "question." });
				saved = chatView({
					items: [
						{ type: "tutor", id: "t0", markdown: "Welcome.", at },
						{ type: "learner", id: "l1", text: "Why is the sky blue?", at },
						{ type: "tutor", id: "t1", markdown: "Good question.", at },
					],
				});
				emit({ type: "done", agent: "teacher", pending: null });
			},
		});
		const box = await screen.findByLabelText("Message the tutor");
		fireEvent.change(box, { target: { value: "Why is the sky blue?" } });
		fireEvent.keyDown(box, { key: "Enter" });
		await waitFor(() => expect(streamTurn).toHaveBeenCalledTimes(1));
		expect(streamTurn.mock.calls[0]![1]).toEqual({ type: "text", text: "Why is the sky blue?" });
		expect(await screen.findByText("Good question.")).toBeTruthy();
		expect(screen.getByText("Why is the sky blue?")).toBeTruthy();
	});

	it("answers the open question and then shows how it went", async () => {
		const open = quiz({ stage: "predict" });
		let saved = chatView({ items: [open], pending: "q1" });
		const { streamTurn } = mount({
			chat: () => saved,
			script: (_i, emit) => {
				saved = chatView({ items: [{ ...open, answered: { answer: "grow", correct: true, explanation: "Right." } }], pending: null });
				emit({ type: "done", agent: "teacher", pending: null });
			},
		});
		fireEvent.click(await screen.findByLabelText("It grows"));
		fireEvent.click(screen.getByRole("button", { name: "Answer" }));
		await waitFor(() => expect(streamTurn).toHaveBeenCalled());
		expect(streamTurn.mock.calls[0]![1]).toEqual({ type: "answer", toolUseId: "q1", answer: "grow" });
		expect(await screen.findByText("Correct.")).toBeTruthy();
		expect(screen.getByText("Right.")).toBeTruthy();
	});

	it("shows the calm notice, not an error, when the budget is used", async () => {
		const notice = budgetNotice({ plan: "steady", ended: false, comesBack: "12 December", ownerName: "Renfy", state: "used" });
		const saved = chatView({ items: [{ type: "tutor", id: "t0", markdown: "Hi.", at }] });
		mount({ chat: () => saved, script: (_i, emit) => emit({ type: "error", message: "refused", code: "budget_used", notice }) });
		const box = await screen.findByLabelText("Message the tutor");
		fireEvent.change(box, { target: { value: "More please" } });
		fireEvent.keyDown(box, { key: "Enter" });
		const status = await screen.findByRole("status");
		expect(within(status).getByText("You've used this month's tutoring")).toBeTruthy();
		expect(screen.queryByRole("alert")).toBeNull();
	});

	it("says the tutor is still answering after a reload", async () => {
		const { streamTurn } = mount({ chat: () => chatView({ running: true, items: [{ type: "learner", id: "l", text: "Hello", at }] }) });
		expect(await screen.findByText(/The tutor is still answering/)).toBeTruthy();
		expect(streamTurn).not.toHaveBeenCalled();
		const box = screen.getByLabelText("Message the tutor");
		fireEvent.change(box, { target: { value: "hello" } });
		fireEvent.keyDown(box, { key: "Enter" });
		expect((screen.getByRole("button", { name: "Send" }) as HTMLButtonElement).disabled).toBe(true);
		expect(streamTurn).not.toHaveBeenCalled();
	});

	it("asks for the next problem after a conclusion in practice", async () => {
		const items: TranscriptItem[] = [
			{ type: "problem", id: "p1", statement: "Find x.", mode: "recall", at, open: false },
			{ type: "conclusion", id: "c1", outcome: "solved", verdict: "Well done.", at },
			{ type: "tutor", id: "t9", markdown: "That is done.", at },
		];
		const { streamTurn } = mount({ chat: () => chatView({ agent: "practitioner", purpose: "workout", items }), script: (_i, emit) => emit({ type: "done", agent: "practitioner", pending: null }) });
		fireEvent.click(await screen.findByRole("button", { name: "Next problem" }));
		await waitFor(() => expect(streamTurn).toHaveBeenCalled());
		expect(streamTurn.mock.calls[0]![1]).toEqual({ type: "next" });
	});

	it("says a session could not be opened, in words that fit any session, and offers ways on", async () => {
		mount({
			chat: () => {
				throw new Error("not found");
			},
		});
		expect(await screen.findByRole("heading", { name: "We could not open this session" })).toBeTruthy();
		expect(screen.getByRole("link", { name: "See your tracks" }).getAttribute("href")).toBe("/tracks");
		expect(screen.queryByRole("link", { name: /Today/ })).toBeNull();
	});

	it("puts an open problem in the dock, not the transcript", async () => {
		const items: TranscriptItem[] = [{ type: "problem", id: "p1", statement: "Find x in 2x = 4.", mode: "recall", at, open: true }];
		mount({ chat: () => chatView({ agent: "practitioner", purpose: "workout", items, pending: "p1" }) });
		expect(await screen.findByLabelText("Your thinking")).toBeTruthy();
		expect(screen.getAllByText("Find x in 2x = 4.")).toHaveLength(1);
	});
});
