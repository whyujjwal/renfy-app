import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { ApiError } from "@renfy/client";
import { keyEventName } from "@renfy/core/keyboard";
import { FindBar } from "@/components/workspace/session-find";
import { SideQuestions } from "@/components/workspace/side-question";
import { renderWithApi } from "./workspace-helpers";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => "/chat/c1" }));
afterEach(() => {
	cleanup();
	delete (globalThis as { Highlight?: unknown }).Highlight;
	delete (globalThis as { CSS?: unknown }).CSS;
	window.getSelection()?.removeAllRanges();
});

const openFind = () => act(() => void window.dispatchEvent(new Event(keyEventName("find"))));

function lesson() {
	return (
		<>
			<div data-find-scope>
				<p>The derivative is a slope.</p>
				<p>
					A <strong>slope</strong> needs two points. SLOPE again.
				</p>
				<details>
					<summary>Hint</summary>
					<p>Hidden slope inside a closed hint.</p>
				</details>
				<textarea defaultValue="slope typed by the learner" />
			</div>
			<FindBar />
		</>
	);
}

describe("find in session", () => {
	beforeEach(() => {
		Element.prototype.scrollIntoView = vi.fn();
	});

	it("does nothing until its shortcut is pressed", () => {
		renderWithApi(lesson(), () => ({}));
		expect(screen.queryByRole("search")).toBeNull();
	});

	it("counts matches in the lesson text, ignoring case, hidden hints and what the learner typed", async () => {
		renderWithApi(lesson(), () => ({}));
		openFind();
		const input = await screen.findByLabelText("Find in this session");
		fireEvent.change(input, { target: { value: "slope" } });
		expect((await screen.findByRole("status")).textContent).toBe("1 of 3");
	});

	it("steps with Enter and Shift+Enter, wrapping round", async () => {
		renderWithApi(lesson(), () => ({}));
		openFind();
		const input = await screen.findByLabelText("Find in this session");
		fireEvent.change(input, { target: { value: "slope" } });
		fireEvent.keyDown(input, { key: "Enter" });
		expect(screen.getByRole("status").textContent).toBe("2 of 3");
		fireEvent.keyDown(input, { key: "Enter" });
		fireEvent.keyDown(input, { key: "Enter" });
		expect(screen.getByRole("status").textContent).toBe("1 of 3");
		fireEvent.keyDown(input, { key: "Enter", shiftKey: true });
		expect(screen.getByRole("status").textContent).toBe("3 of 3");
		expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
	});

	it("finds a phrase that runs through bold or code, and across a line break in the markup", async () => {
		renderWithApi(lesson(), () => ({}));
		openFind();
		const input = await screen.findByLabelText("Find in this session");
		// The bar focuses and selects its box on the next frame; wait for that, or it can clear the match's selection after we look.
		await waitFor(() => expect(document.activeElement).toBe(input));
		// "A <strong>slope</strong> needs two points" is three pieces of text on the page.
		fireEvent.change(input, { target: { value: "a slope needs" } });
		expect((await screen.findByRole("status")).textContent).toBe("1 of 1");
		// The match is one stretch from "A" to "needs", selected where the browser has no page highlights.
		expect(window.getSelection()?.toString().replace(/\s+/g, " ")).toBe("A slope needs");
	});

	it("does not join the end of one paragraph to the start of the next", async () => {
		renderWithApi(lesson(), () => ({}));
		openFind();
		// "...is a slope." ends one paragraph and "A slope needs..." starts the next.
		fireEvent.change(await screen.findByLabelText("Find in this session"), { target: { value: "slope.A" } });
		expect((await screen.findByRole("status")).textContent).toBe("No matches");
	});

	it("says plainly when there is no match", async () => {
		renderWithApi(lesson(), () => ({}));
		openFind();
		fireEvent.change(await screen.findByLabelText("Find in this session"), { target: { value: "zebra" } });
		expect((await screen.findByRole("status")).textContent).toBe("No matches");
	});

	it("marks matches with the page highlights when the browser has them, and clears them on Escape", async () => {
		const highlights = new Map<string, unknown>();
		(globalThis as { CSS?: unknown }).CSS = { highlights };
		(globalThis as { Highlight?: unknown }).Highlight = class {
			ranges: Range[];
			constructor(...r: Range[]) {
				this.ranges = r;
			}
		};
		renderWithApi(lesson(), () => ({}));
		openFind();
		const input = await screen.findByLabelText("Find in this session");
		fireEvent.change(input, { target: { value: "slope" } });
		await waitFor(() => expect((highlights.get("renfy-find") as { ranges: Range[] }).ranges).toHaveLength(3));
		expect((highlights.get("renfy-find-active") as { ranges: Range[] }).ranges).toHaveLength(1);
		fireEvent.keyDown(input, { key: "Escape" });
		await waitFor(() => expect(screen.queryByRole("search")).toBeNull());
		expect(highlights.size).toBe(0);
	});

	it("keeps the question when it is closed and opened again, and gives focus back", async () => {
		renderWithApi(
			<>
				<button>Before</button>
				{lesson()}
			</>,
			() => ({}),
		);
		screen.getByText("Before").focus();
		openFind();
		const input = await screen.findByLabelText("Find in this session");
		fireEvent.change(input, { target: { value: "slope" } });
		fireEvent.keyDown(input, { key: "Escape" });
		await waitFor(() => expect(document.activeElement).toBe(screen.getByText("Before")));
		openFind();
		expect(((await screen.findByLabelText("Find in this session")) as HTMLInputElement).value).toBe("slope");
	});

	it("can be closed with its button", async () => {
		renderWithApi(lesson(), () => ({}));
		openFind();
		await screen.findByLabelText("Find in this session");
		fireEvent.click(screen.getByRole("button", { name: "Close find" }));
		expect(screen.queryByRole("search")).toBeNull();
	});
});

describe("side questions", () => {
	const earlier = { id: "s0", question: "What is a limit?", quote: null, answer: "A value a function approaches.", createdAt: "2026-11-12T10:00:00Z" };

	function setup(ask?: (body: unknown) => unknown) {
		const saved = [earlier];
		return renderWithApi(<SideQuestions chatId="c1" />, (name, o) => {
			if (name === "sideQuestions") return [...saved];
			if (name === "askSideQuestion") {
				const made = ask ? ask(o?.body) : { id: "s1", question: "Why?", quote: null, answer: "Because.", createdAt: "2026-11-12T11:00:00Z" };
				saved.push(made as typeof earlier);
				return made;
			}
			return {};
		});
	}

	it("opens from its button and shows the earlier side questions", async () => {
		setup();
		fireEvent.click(screen.getByRole("button", { name: "Ask a side question" }));
		const dialog = await screen.findByRole("dialog", { name: "Side question" });
		expect(dialog.textContent).toMatch(/does not change the lesson/i);
		await within(dialog).findByText("What is a limit?");
		expect(within(dialog).getByText("A value a function approaches.")).toBeTruthy();
	});

	it("asks, and shows the answer under the question without leaving the lesson", async () => {
		const { client } = setup();
		fireEvent.click(screen.getByRole("button", { name: "Ask a side question" }));
		const dialog = await screen.findByRole("dialog");
		fireEvent.change(within(dialog).getByLabelText("Your question"), { target: { value: "  Why?  " } });
		fireEvent.click(within(dialog).getByRole("button", { name: "Ask" }));
		await within(dialog).findByText("Because.");
		expect(client.call).toHaveBeenCalledWith("askSideQuestion", expect.objectContaining({ params: { id: "c1" }, body: { question: "Why?" } }));
		expect((within(dialog).getByLabelText("Your question") as HTMLTextAreaElement).value).toBe("");
	});

	it("carries the words the learner had selected in the lesson", async () => {
		const { client } = renderWithApi(
			<>
				<div data-find-scope>
					<p id="p">The derivative is a slope.</p>
				</div>
				<SideQuestions chatId="c1" />
			</>,
			(name) => (name === "sideQuestions" ? [] : { id: "s1", question: "q", quote: "derivative", answer: "a", createdAt: "2026-11-12T11:00:00Z" }),
		);
		const text = document.getElementById("p")!.firstChild!;
		const range = document.createRange();
		range.setStart(text, 4);
		range.setEnd(text, 14);
		window.getSelection()!.removeAllRanges();
		window.getSelection()!.addRange(range);
		act(() => void window.dispatchEvent(new Event(keyEventName("side-question"))));
		const dialog = await screen.findByRole("dialog");
		expect(dialog.textContent).toContain("derivative");
		fireEvent.change(within(dialog).getByLabelText("Your question"), { target: { value: "What does it mean?" } });
		fireEvent.click(within(dialog).getByRole("button", { name: "Ask" }));
		await waitFor(() => expect(client.call).toHaveBeenCalledWith("askSideQuestion", expect.objectContaining({ body: { question: "What does it mean?", quote: "derivative" } })));
	});

	it("says what went wrong and what to do", async () => {
		setup(() => {
			throw new ApiError("The tutor could not answer that. Try again in a moment.", 409);
		});
		fireEvent.click(screen.getByRole("button", { name: "Ask a side question" }));
		const dialog = await screen.findByRole("dialog");
		fireEvent.change(within(dialog).getByLabelText("Your question"), { target: { value: "Why?" } });
		fireEvent.click(within(dialog).getByRole("button", { name: "Ask" }));
		expect((await within(dialog).findByRole("alert")).textContent).toMatch(/Try again in a moment/);
	});

	it("shows the calm budget notice when tutoring is used up", async () => {
		setup(() => {
			throw new ApiError("You've used this month's tutoring", 402, "budget_used", { title: "You've used this month's tutoring", body: "It comes back on 12 December.", ask: "" } as never);
		});
		fireEvent.click(screen.getByRole("button", { name: "Ask a side question" }));
		const dialog = await screen.findByRole("dialog");
		fireEvent.change(within(dialog).getByLabelText("Your question"), { target: { value: "Why?" } });
		fireEvent.click(within(dialog).getByRole("button", { name: "Ask" }));
		expect((await within(dialog).findByRole("status")).textContent).toContain("You've used this month's tutoring");
	});

	it("opens from its shortcut", async () => {
		setup();
		act(() => void window.dispatchEvent(new Event(keyEventName("side-question"))));
		await screen.findByRole("dialog", { name: "Side question" });
	});
});
