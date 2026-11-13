import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Button, BudgetNotice, Chip, Dialog, PageLoading, ProgressBar, TutoringMeter } from "@/components/ui";
import { budgetNotice } from "@renfy/core/budget";

afterEach(cleanup);

describe("Button", () => {
	it("renders its label and fires onClick", () => {
		const onClick = vi.fn();
		render(<Button onClick={onClick}>Start lesson</Button>);
		fireEvent.click(screen.getByRole("button", { name: "Start lesson" }));
		expect(onClick).toHaveBeenCalledTimes(1);
	});

	it("is a plain flat button on the primary colour", () => {
		render(<Button>Save</Button>);
		const b = screen.getByRole("button", { name: "Save" });
		expect(b.getAttribute("type")).toBe("button");
		expect(b.className).toContain("text-primary-foreground");
		expect(b.className).not.toContain("shadow-[");
		expect(b.className).not.toContain("translate-y");
	});

	it("does not fire when disabled", () => {
		const onClick = vi.fn();
		render(
			<Button disabled onClick={onClick}>
				Save
			</Button>,
		);
		fireEvent.click(screen.getByRole("button", { name: "Save" }));
		expect(onClick).not.toHaveBeenCalled();
	});
});

describe("BudgetNotice", () => {
	it("shows the calm paused copy and the places that still work", () => {
		const notice = budgetNotice({ plan: "steady", ended: false, comesBack: "12 December", ownerName: "Renfy", state: "used" });
		render(<BudgetNotice notice={notice} />);
		expect(screen.getByText("You've used this month's tutoring")).toBeTruthy();
		expect(screen.getByText(/A good use of today: look back over your tracks and your knowledge graph\. Going over what you learned needs no tutor\./)).toBeTruthy();
		for (const [label, href] of [["Tracks", "/tracks"], ["Knowledge graph", "/graph"]] as const) {
			expect(screen.getByRole("link", { name: label }).getAttribute("href")).toBe(href);
		}
		// The hidden pages are not offered.
		for (const name of ["Recall", "Notebook", "Progress"]) expect(screen.queryByRole("link", { name })).toBeNull();
		expect(screen.getByText(notice.ask)).toBeTruthy();
	});

	it("never shows dollars, tokens or exclamation marks", () => {
		const notice = budgetNotice({ plan: "trial", ended: true, comesBack: null, ownerName: "Renfy", state: "used" });
		const { container } = render(<BudgetNotice notice={notice} />);
		expect(container.textContent).not.toMatch(/\$|token|!/i);
	});
});

describe("TutoringMeter", () => {
	const base = { state: "ok" as const, plan: "steady", locked: true, percentUsed: 42, comesBack: "12 December", ownerName: "Renfy" };
	it("says percent used and when it comes back", () => {
		render(<TutoringMeter budget={base} />);
		expect(screen.getByText("Tutoring this month")).toBeTruthy();
		expect(screen.getByText("42% used. Comes back 12 December.")).toBeTruthy();
		expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("42");
	});
	it("speaks of this month's free tutoring, with the date it comes back, and no plan", () => {
		const { container } = render(<TutoringMeter budget={{ ...base, plan: "free", locked: false }} />);
		expect(screen.getByText("This month's free tutoring")).toBeTruthy();
		expect(screen.getByText("42% used. Comes back 12 December.")).toBeTruthy();
		expect(container.textContent).not.toMatch(/trial|plan|upgrade/i);
	});
	it("says when the trial ends", () => {
		render(<TutoringMeter budget={{ ...base, plan: "trial", comesBack: null, trialEnds: "17 November" }} />);
		expect(screen.getByText("42% used. Your trial ends 17 November.")).toBeTruthy();
	});
});

describe("ProgressBar", () => {
	it("clamps to 0 to 100", () => {
		render(<ProgressBar value={140} />);
		expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("100");
	});
	it("fills progress with the brand blue by default", () => {
		render(<ProgressBar value={50} />);
		const fill = screen.getByRole("progressbar").firstElementChild as HTMLElement;
		expect(fill.style.background).toBe("var(--rf-brand)");
	});
});

describe("Chip", () => {
	it("marks what is due now with the now chip", () => {
		render(<Chip tone="now">Now</Chip>);
		expect(screen.getByText("Now").className).toContain("bg-now-soft");
	});
});

describe("Dialog", () => {
	it("closes on Escape and labels itself", () => {
		const onClose = vi.fn();
		render(
			<Dialog open onClose={onClose} title="Delete this track">
				<Button>Cancel</Button>
			</Dialog>,
		);
		expect(screen.getByRole("dialog", { name: "Delete this track" })).toBeTruthy();
		fireEvent.keyDown(document, { key: "Escape" });
		expect(onClose).toHaveBeenCalledTimes(1);
	});
});

/**
 * While a page's data loads, the page already shows its own header, with quiet blocks where the
 * content will be. A lone spinner on an empty page made the whole page pop in afterwards.
 */
describe("PageLoading", () => {
	it("shows the page's real title at once, and says what is loading", () => {
		render(<PageLoading title="Cards" label="Loading your cards" />);
		expect(screen.getByRole("heading", { level: 1, name: "Cards" })).toBeTruthy();
		expect(screen.getByRole("status", { name: "Loading your cards" })).toBeTruthy();
	});

	it("holds the title's place when the title is not known yet", () => {
		render(<PageLoading label="Loading the track" />);
		expect(screen.queryByRole("heading")).toBeNull();
		expect(screen.getByRole("status", { name: "Loading the track" })).toBeTruthy();
	});

	it("keeps the placeholder blocks out of the way of screen readers", () => {
		const { container } = render(<PageLoading title="Notebook" label="Loading your notebook" blocks={2} />);
		const blocks = container.querySelectorAll("[data-placeholder]");
		expect(blocks).toHaveLength(2);
		for (const b of blocks) expect(b.closest("[aria-hidden=true]")).toBeTruthy();
	});
});
