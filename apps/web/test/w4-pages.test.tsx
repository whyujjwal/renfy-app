import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { NotebookView } from "@renfy/core/notebook";
import type { RecallCard } from "@renfy/core/recall";
import type { RecallView } from "@renfy/core/contract";
import { startDrill } from "@renfy/core/recall";
import { NotebookBody } from "@/components/notebook/notebook-view";
import { RecallBody } from "@/components/recall/recall-view";

vi.mock("next/link", () => ({
	default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
		<a href={href} {...rest}>
			{children}
		</a>
	),
}));

afterEach(cleanup);

const view: NotebookView = {
	items: [
		{ id: "py:1", text: "A list is mutable", at: "2026-11-03T10:00:00Z", trackId: "py", trackTitle: "Python", unit: "section", source: "Section 1.1: Lists", kind: "section", href: "/tracks/py" },
		{ id: "log:9", text: "Gradients point uphill", at: "2026-10-03T10:00:00Z", trackId: null, trackTitle: null, unit: null, source: "Read a paper", kind: "log", href: null },
	],
	tracks: [{ id: "py", title: "Python", count: 1 }],
};

describe("NotebookBody", () => {
	const props = { query: "", trackId: null, onQuery: () => {}, onTrack: () => {} };

	it("says what to do next when there is nothing", () => {
		render(<NotebookBody view={{ items: [], tracks: [] }} {...props} />);
		expect(screen.getByTestId("notebook-empty")).toBeTruthy();
		expect(screen.getByText(/write one line you want to remember/i)).toBeTruthy();
	});

	it("groups by month, narrows by search, and offers sharing on section takeaways only", () => {
		const { rerender } = render(<NotebookBody view={view} {...props} shared={new Set(["py:1"])} onShare={() => {}} />);
		expect(screen.getAllByTestId("notebook-item")).toHaveLength(2);
		expect(screen.getAllByTestId("notebook-share")).toHaveLength(1);
		expect((screen.getByTestId("notebook-share") as HTMLInputElement).checked).toBe(true);
		rerender(<NotebookBody view={view} {...props} query="uphill" />);
		expect(screen.getAllByTestId("notebook-item")).toHaveLength(1);
		rerender(<NotebookBody view={view} {...props} query="zzz" />);
		expect(screen.getByTestId("notebook-no-match")).toBeTruthy();
	});

	it("shares through the callback", () => {
		const onShare = vi.fn();
		render(<NotebookBody view={view} {...props} shared={new Set()} onShare={onShare} />);
		fireEvent.click(screen.getByTestId("notebook-share"));
		expect(onShare).toHaveBeenCalledWith("py:1", true);
	});
});

const card = (key: string): RecallCard => ({ key, trackId: "py", trackTitle: "Python", source: `Section ${key}`, text: `Takeaway ${key}`, step: 0, due: "2026-11-12", overdue: 0 });
const data: RecallView = { cards: [card("1.1"), card("1.2")], dueCount: 2, nextDue: null };

describe("RecallBody", () => {
	const noop = () => {};
	it("shows the prompt first and the takeaway only after it is asked for", () => {
		const drill = startDrill(data.cards);
		const onReveal = vi.fn();
		const { rerender } = render(<RecallBody data={data} drill={drill} revealed={false} after={null} today="2026-11-12" onReveal={onReveal} onAnswer={noop} onAgain={noop} />);
		expect(screen.queryByTestId("recall-takeaway")).toBeNull();
		fireEvent.click(screen.getByTestId("recall-show"));
		expect(onReveal).toHaveBeenCalled();
		const onAnswer = vi.fn();
		rerender(<RecallBody data={data} drill={drill} revealed after={null} today="2026-11-12" onReveal={noop} onAnswer={onAnswer} onAgain={noop} />);
		expect(screen.getByTestId("recall-takeaway").textContent).toBe("Takeaway 1.1");
		fireEvent.click(screen.getByTestId("recall-notyet"));
		fireEvent.click(screen.getByTestId("recall-had"));
		expect(onAnswer.mock.calls).toEqual([["not-yet"], ["had"]]);
	});

	it("explains an empty set with and without takeaways", () => {
		const empty: RecallView = { cards: [], dueCount: 0, nextDue: null };
		const { rerender } = render(<RecallBody data={empty} drill={null} revealed={false} after={null} today="2026-11-12" onReveal={noop} onAnswer={noop} onAgain={noop} />);
		expect(screen.getByTestId("recall-none")).toBeTruthy();
		rerender(<RecallBody data={{ ...empty, nextDue: "2026-11-14" }} drill={null} revealed={false} after={null} today="2026-11-12" onReveal={noop} onAnswer={noop} onAgain={noop} />);
		expect(screen.getByTestId("recall-empty").textContent).toContain("in 2 days");
	});

	it("summarises a finished set and offers another when more are due", () => {
		const drill = { ...startDrill(data.cards), pos: 2, results: { "1.1": "had", "1.2": "not-yet" } as const };
		render(<RecallBody data={data} drill={drill} revealed={false} after={{ cards: [], dueCount: 3, nextDue: null }} today="2026-11-12" onReveal={noop} onAnswer={noop} onAgain={noop} />);
		expect(screen.getByTestId("recall-held").textContent).toBe("You had 1 of 2.");
		expect(screen.getByTestId("recall-sooner").textContent).toContain("Section 1.2");
		expect(screen.getByTestId("recall-again")).toBeTruthy();
	});
});

import type { WeekReview } from "@renfy/core/week-review";
import { WeekReviewBody } from "@/components/week/week-view";

describe("WeekReviewBody", () => {
	const week: WeekReview = {
		weekStart: "2026-11-09", weekEnd: "2026-11-15", range: "9 to 15 Nov 2026", isCurrent: false,
		prevHref: "/week?of=2026-11-02", nextHref: "/week?of=2026-11-16", summary: "Nothing this week.",
		days: [], minutes: 0, studyDays: 0, goalMinutes: 300, goalPct: 0, groups: [], takeaways: [], slipping: [], showSlipping: false, empty: true, reflection: "Kept going",
	};
	it("links to the other weeks and shows empty sections in plain words", () => {
		render(<WeekReviewBody review={week} draft="Kept going" onDraft={() => {}} onSave={() => {}} onCopy={() => {}} />);
		expect(screen.getByTestId("week-prev").getAttribute("href")).toBe("/week?of=2026-11-02");
		expect(screen.getByTestId("week-next").getAttribute("href")).toBe("/week?of=2026-11-16");
		expect(screen.getByText("Nothing finished this week.")).toBeTruthy();
		expect(screen.getByText(/No takeaways this week/)).toBeTruthy();
	});
	it("enables save only when the reflection changed", () => {
		const onSave = vi.fn();
		const { rerender } = render(<WeekReviewBody review={week} draft="Kept going" onDraft={() => {}} onSave={onSave} onCopy={() => {}} />);
		expect((screen.getByTestId("week-save") as HTMLButtonElement).disabled).toBe(true);
		rerender(<WeekReviewBody review={week} draft="Kept going, more" onDraft={() => {}} onSave={onSave} onCopy={() => {}} />);
		fireEvent.click(screen.getByTestId("week-save"));
		expect(onSave).toHaveBeenCalled();
	});
});
