import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiProvider } from "@renfy/client/react";
import { ApiError } from "@renfy/client";
import type { ApiClient } from "@renfy/client";
import type { FlashcardList } from "@renfy/core/contract";
import { CardsPage } from "@/components/cards/cards-view";

vi.mock("next/link", () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));
afterEach(cleanup);

const card = (id: string, front: string, back: string, due = "2999-01-01") => ({ id, front, back, source: "Python basics", day: "2026-11-01", createdAt: "2026-11-01T10:00:00Z", due, step: 0 });

function setup(handlers: Record<string, (o?: { body?: unknown; params?: Record<string, string> }) => unknown>) {
	const call = vi.fn(async (name: string, o?: { body?: unknown; params?: Record<string, string> }) => {
		const h = handlers[name];
		if (!h) throw new Error(`unexpected ${name}`);
		return h(o);
	});
	const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
	render(
		<QueryClientProvider client={qc}>
			<ApiProvider client={{ call } as unknown as ApiClient}>
				<CardsPage />
			</ApiProvider>
		</QueryClientProvider>,
	);
	return call;
}

describe("the Cards page", () => {
	it("says what a card is and offers the first one when there are none", async () => {
		setup({ flashcards: () => ({ cards: [], dueCount: 0 }), chats: () => [] });
		expect(await screen.findByText("No cards yet.")).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Write your first card" }));
		expect(screen.getByLabelText("Question")).toBeTruthy();
	});

	it("lists cards and leads to Recall when some are due", async () => {
		const data: FlashcardList = { cards: [card("1", "What is a list?", "An ordered collection.", "2000-01-01")], dueCount: 1 };
		setup({ flashcards: () => data, chats: () => [] });
		expect(await screen.findByText("What is a list?")).toBeTruthy();
		expect(screen.getByRole("link", { name: "Review 1 card" }).getAttribute("href")).toBe("/recall");
		expect(screen.getByText("Due now")).toBeTruthy();
	});

	it("marks only the most overdue card pink; the other due cards say Due on a pale chip", async () => {
		const data: FlashcardList = {
			cards: [card("1", "Newer?", "a", "2000-03-01"), card("2", "Oldest?", "b", "2000-01-01"), card("3", "Middle?", "c", "2000-02-01"), card("4", "Later?", "d", "2999-01-01")],
			dueCount: 3,
		};
		setup({ flashcards: () => data, chats: () => [] });
		await screen.findByText("Oldest?");
		const urgent = screen.getAllByText("Due now");
		expect(urgent).toHaveLength(1);
		expect(urgent[0]!.className).toContain("now");
		expect(urgent[0]!.closest("li")!.textContent).toContain("Oldest?");
		const calm = screen.getAllByText("Due");
		expect(calm).toHaveLength(2);
		for (const c of calm) expect(c.className).not.toContain("now");
	});

	it("adds a card with the words the learner wrote, and says Adding while it works", async () => {
		let release: () => void = () => {};
		const call = setup({
			flashcards: () => ({ cards: [], dueCount: 0 }),
			chats: () => [],
			addFlashcard: () => new Promise((r) => (release = () => r({}))),
		});
		fireEvent.click(await screen.findByRole("button", { name: "Write a card" }));
		expect((screen.getByRole("button", { name: "Add card" }) as HTMLButtonElement).disabled).toBe(true);
		fireEvent.change(screen.getByLabelText("Question"), { target: { value: " What is a tuple? " } });
		fireEvent.change(screen.getByLabelText("Answer"), { target: { value: "Ordered and fixed." } });
		fireEvent.click(screen.getByRole("button", { name: "Add card" }));
		await screen.findByRole("button", { name: "Adding" });
		expect(call).toHaveBeenCalledWith("addFlashcard", { body: { front: "What is a tuple?", back: "Ordered and fixed." } });
		release();
	});

	it("asks before deleting and then deletes", async () => {
		const data = { cards: [card("1", "What is a list?", "x")], dueCount: 0 };
		const call = setup({ flashcards: () => data, chats: () => [], deleteFlashcard: () => ({ ok: true }) });
		fireEvent.click(await screen.findByRole("button", { name: "Delete the card: What is a list?" }));
		const dialog = screen.getByRole("dialog");
		expect(within(dialog).getByText("Delete this card?")).toBeTruthy();
		expect(call).not.toHaveBeenCalledWith("deleteFlashcard", expect.anything());
		fireEvent.click(within(dialog).getByRole("button", { name: "Delete card" }));
		await waitFor(() => expect(call).toHaveBeenCalledWith("deleteFlashcard", { params: { id: "1" } }));
	});

	it("makes cards from a session, lets the learner drop some, and adds the rest", async () => {
		const call = setup({
			flashcards: () => ({ cards: [], dueCount: 0 }),
			chats: () => [{ id: "c1", title: "Lists in Python", purpose: "free", agent: "teacher", trackId: null, sectionKey: null, updatedAt: "2026-11-11T10:00:00Z" }],
			generateFlashcards: () => ({ cards: [{ front: "Q1?", back: "A1" }, { front: "Q2?", back: "A2" }] }),
			addFlashcards: () => ({ added: 1 }),
		});
		fireEvent.click(await screen.findByRole("button", { name: "Make cards from a lesson" }));
		await screen.findByRole("option", { name: "Lists in Python" });
		fireEvent.change(screen.getByLabelText("A session you had"), { target: { value: "c1" } });
		fireEvent.click(screen.getByRole("button", { name: "Make cards" }));
		await screen.findByText("Q1?");
		expect(call).toHaveBeenCalledWith("generateFlashcards", { body: { chatId: "c1" } });
		fireEvent.click(screen.getAllByRole("checkbox")[1]!);
		fireEvent.click(screen.getByRole("button", { name: "Add 1 card" }));
		await waitFor(() => expect(call).toHaveBeenCalledWith("addFlashcards", { body: { cards: [{ front: "Q1?", back: "A1" }], source: "Lists in Python" } }));
	});

	it("tells the learner what to do when making cards fails", async () => {
		setup({
			flashcards: () => ({ cards: [], dueCount: 0 }),
			chats: () => [],
			generateFlashcards: () => {
				throw new ApiError("Making cards needs the AI tutor, which is not available right now. You can still write cards by hand.", 503);
			},
		});
		fireEvent.click(await screen.findByRole("button", { name: "Make cards from a lesson" }));
		fireEvent.change(screen.getByLabelText("Text to learn from"), { target: { value: "x".repeat(60) } });
		fireEvent.click(screen.getByRole("button", { name: "Make cards" }));
		expect((await screen.findByRole("alert")).textContent).toMatch(/write cards by hand/);
	});
});
