import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import type { RecallCard } from "@renfy/core/recall";
import { startDrill } from "@renfy/core/recall";
import { RecallBody } from "@/components/recall/recall-view";

vi.mock("next/link", () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));
afterEach(cleanup);

const card: RecallCard = { key: "card:1", trackId: "cards", trackTitle: "Python basics", source: "What is a list?", text: "What is a list?", answer: "An ordered collection.", kind: "card", step: 0, due: "2026-11-10", overdue: 0 };
const props = { revealed: false, after: null, today: "2026-11-10", onReveal: () => {}, onAnswer: () => {}, onAgain: () => {} };
const data = { cards: [card], dueCount: 1, nextDue: null };

describe("a flashcard in the Recall drill", () => {
	it("asks the front first and keeps the back hidden", () => {
		render(<RecallBody data={data} drill={startDrill([card])} {...props} />);
		expect(screen.getByTestId("recall-prompt").textContent).toContain("What is a list?");
		expect(screen.getByTestId("recall-show").textContent).toContain("Show the answer");
		expect(screen.queryByText(/ordered collection/)).toBeNull();
		expect(screen.getByTestId("recall-track").textContent).toBe("Python basics");
	});
	it("shows the back and the two answers once revealed", () => {
		render(<RecallBody data={data} drill={startDrill([card])} {...props} revealed />);
		expect(screen.getByTestId("recall-takeaway").textContent).toContain("An ordered collection.");
		expect(screen.getByTestId("recall-had")).toBeTruthy();
		expect(screen.getByTestId("recall-notyet")).toBeTruthy();
	});
	it("still asks takeaways the old way", () => {
		const t: RecallCard = { ...card, key: "a:1", kind: undefined, answer: undefined, text: "Lists are mutable", source: "Section 1.1" };
		render(<RecallBody data={data} drill={startDrill([t])} {...props} />);
		expect(screen.getByTestId("recall-prompt").textContent).toBe("What did you take away from Section 1.1?");
		expect(screen.getByTestId("recall-show").textContent).toContain("Show my takeaway");
	});
});
