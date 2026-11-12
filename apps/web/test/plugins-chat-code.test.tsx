import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiProvider } from "@renfy/client/react";
import type { ApiClient } from "@renfy/client";
import type { TranscriptItem } from "@renfy/core/contract";
import { AnsweredCard, QuestionCard } from "@/components/chat/question-card";
import { CodeProblemDock, Composer } from "@/components/chat/docks";
import { Transcript } from "@/components/chat/transcript";
import { withLearnerInput } from "@/components/chat/state";
// The composer also holds the Dictate button, which talks to the API; these tests are about drawing.
vi.mock("@/components/workspace/dictate-button", () => ({ DictateButton: () => null }));

const sandbox = vi.hoisted(() => ({ run: vi.fn() }));
vi.mock("@/lib/code-sandbox", () => ({ runInSandbox: sandbox.run }));
afterEach(() => {
	cleanup();
	sandbox.run.mockReset();
});

type Q = Extract<TranscriptItem, { type: "question" }>;
const base: Q = { type: "question", id: "cq1", tool: "code", stage: "predict", question: "Write `square(x)`.", code: { language: "javascript", starterCode: "function square(x) {\n}", runnable: true }, at: "2026-11-12T10:00:00Z" };

function wrap(ui: React.ReactNode, call = vi.fn(async () => ({ language: "javascript", code: "assertEqual(1, 1)" }))) {
	const qc = new QueryClient();
	render(
		<QueryClientProvider client={qc}>
			<ApiProvider client={{ call } as unknown as ApiClient}>{ui}</ApiProvider>
		</QueryClientProvider>,
	);
	return call;
}

describe("a coding question", () => {
	it("opens an editor with the starter code and says the tests run in this browser", () => {
		wrap(<QuestionCard q={base} chatId="c1" active disabled={false} onAnswer={() => {}} />);
		expect((screen.getByLabelText("Your code") as HTMLTextAreaElement).value).toBe("function square(x) {\n}");
		expect(screen.getByText("Write some code")).toBeTruthy();
		expect(screen.getByText(/run in your own browser/)).toBeTruthy();
		expect(screen.getByRole("button", { name: "Run tests" })).toBeTruthy();
	});
	it("fetches the tests and runs them on Run tests, then shows the result", async () => {
		sandbox.run.mockResolvedValue({ status: "failed", summary: "1 of 2 tests passed", output: "Failed: squares 0" });
		const call = wrap(<QuestionCard q={base} chatId="c1" active disabled={false} onAnswer={() => {}} />);
		fireEvent.click(screen.getByRole("button", { name: "Run tests" }));
		expect(await screen.findByText("Tests failed")).toBeTruthy();
		expect(call).toHaveBeenCalledWith("codeTests", { params: { id: "c1", toolUseId: "cq1" } });
		expect(sandbox.run).toHaveBeenCalledWith("function square(x) {\n}", "assertEqual(1, 1)");
		expect(screen.getByText("1 of 2 tests passed")).toBeTruthy();
	});
	it("runs the tests first when sending, and sends the code with the run", async () => {
		const run = { status: "passed", summary: "The tests passed.", output: "" };
		sandbox.run.mockResolvedValue(run);
		const onAnswer = vi.fn();
		wrap(<QuestionCard q={base} chatId="c1" active disabled={false} onAnswer={onAnswer} />);
		fireEvent.change(screen.getByLabelText("Your code"), { target: { value: "function square(x) { return x * x; }" } });
		fireEvent.click(screen.getByRole("button", { name: "Send code" }));
		await waitFor(() => expect(onAnswer).toHaveBeenCalledWith({ type: "answer", toolUseId: "cq1", answer: "function square(x) { return x * x; }", run }));
	});
	it("still sends when the tests cannot be loaded, with an error result the tutor can read", async () => {
		const onAnswer = vi.fn();
		wrap(<QuestionCard q={base} chatId="c1" active disabled={false} onAnswer={onAnswer} />, vi.fn(async () => { throw new Error("404"); }));
		fireEvent.click(screen.getByRole("button", { name: "Send code" }));
		await waitFor(() => expect(onAnswer).toHaveBeenCalled());
		expect(onAnswer.mock.calls[0]![0].run).toMatchObject({ status: "error", summary: expect.stringContaining("could not be loaded") });
		expect(sandbox.run).not.toHaveBeenCalled();
	});
	it("has no run button, and sends no run, when the tutor wrote no tests", async () => {
		const onAnswer = vi.fn();
		wrap(<QuestionCard q={{ ...base, code: { language: "python", runnable: false } }} chatId="c1" active disabled={false} onAnswer={onAnswer} />);
		expect(screen.queryByRole("button", { name: "Run tests" })).toBeNull();
		expect(screen.getByText(/no tests/i)).toBeTruthy();
		fireEvent.change(screen.getByLabelText("Your code"), { target: { value: "x = 1" } });
		fireEvent.click(screen.getByRole("button", { name: "Send code" }));
		await waitFor(() => expect(onAnswer).toHaveBeenCalledWith({ type: "answer", toolUseId: "cq1", answer: "x = 1" }));
	});
	it("will not send an empty editor and offers I don't know", () => {
		const onAnswer = vi.fn();
		wrap(<QuestionCard q={{ ...base, code: { language: "c", runnable: false } }} chatId="c1" active disabled={false} onAnswer={onAnswer} />);
		expect((screen.getByRole("button", { name: "Send code" }) as HTMLButtonElement).disabled).toBe(true);
		fireEvent.click(screen.getByRole("button", { name: "I don't know" }));
		expect(onAnswer).toHaveBeenCalledWith({ type: "answer", toolUseId: "cq1", answer: "", dontKnow: true });
	});
	it("shows the answered question with the code, the run and the model solution behind a button", () => {
		const answered: Q = { ...base, answered: { answer: "const a = 1;", run: { status: "passed", summary: "ok", output: "" }, modelSolution: "SOLUTION-TEXT" } };
		render(<AnsweredCard q={answered} chatId="c1" />);
		expect(screen.getByText("const a = 1;")).toBeTruthy();
		expect(screen.getByText("Tests passed")).toBeTruthy();
		expect(screen.getByText("See a model solution")).toBeTruthy();
	});
});

describe("a coding problem", () => {
	const code = { language: "javascript", starterCode: "function double(x) {}", runnable: true };
	it("sends the code, the thinking and the run together", async () => {
		const run = { status: "passed", summary: "The tests passed.", output: "" };
		sandbox.run.mockResolvedValue(run);
		const onSend = vi.fn();
		wrap(<CodeProblemDock chatId="c1" problemId="cp1" statement="Write double." code={code} disabled={false} onSend={onSend} />);
		fireEvent.change(screen.getByLabelText("Your code"), { target: { value: "function double(x) { return x * 2; }" } });
		fireEvent.change(screen.getByLabelText("Your thinking"), { target: { value: "Multiply" } });
		fireEvent.click(screen.getByRole("button", { name: "Send code" }));
		await waitFor(() => expect(onSend).toHaveBeenCalledWith({ code: "function double(x) { return x * 2; }", text: "Multiply", run }));
	});
});

describe("the transcript", () => {
	it("shows a submitted piece of code with its run, and drawings with the learner's message", () => {
		const items: TranscriptItem[] = [
			{ type: "submission", id: "s1", language: "javascript", code: "let z = 1;", run: { status: "failed", summary: "bad", output: "" }, at: "2026-11-12T10:00:00Z" },
			{ type: "learner", id: "l1", text: "Here is my sketch", at: "2026-11-12T10:01:00Z", drawings: ["m1.2"] },
		];
		render(<Transcript chatId="c1" items={items} pending={null} busy={false} onAnswer={() => {}} />);
		expect(screen.getByText("let z = 1;")).toBeTruthy();
		expect(screen.getByText("Tests failed")).toBeTruthy();
		expect(screen.getByAltText("Your drawing 1").getAttribute("src")).toBe("/api/v1/chats/c1/drawings/m1.2");
	});
	it("shows a sent piece of code at once, before the server answers", () => {
		const out = withLearnerInput([], { type: "code", code: "let a;", text: "tried" }, "local-1");
		expect(out).toMatchObject([{ type: "submission", code: "let a;", thinking: "tried" }]);
	});
});

describe("the message box", () => {
	it("offers a drawing and sends plain text the old way", () => {
		const onSend = vi.fn();
		render(<Composer disabled={false} onSend={onSend} />);
		expect(screen.getByRole("button", { name: "Draw an answer" })).toBeTruthy();
		fireEvent.change(screen.getByLabelText("Message the tutor"), { target: { value: "hello" } });
		fireEvent.click(screen.getByRole("button", { name: "Send" }));
		expect(onSend).toHaveBeenCalledWith("hello");
	});
	it("opens the pad from the button", () => {
		render(<Composer disabled={false} onSend={() => {}} />);
		fireEvent.click(screen.getByRole("button", { name: "Draw an answer" }));
		expect(screen.getByRole("button", { name: "Pen" })).toBeTruthy();
	});
});
