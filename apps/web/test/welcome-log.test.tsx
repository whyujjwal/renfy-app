import { LIBRARY_ID } from "./ids";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { LibraryEntry } from "@renfy/core/course-library";
import { WelcomePanel, shelfSize, welcomeTitle, LENGTH_LINE, type WelcomePanelProps } from "@/components/welcome";
import { LogFormBody, bodyOf, draftOf, EMPTY_LOG_DRAFT } from "@/components/log-dialog";

afterEach(cleanup);

const shelf: LibraryEntry[] = [
	{ id: LIBRARY_ID, title: "JavaScript", summary: "Learn JavaScript.", sections: 16, hours: 6, unit: "section" },
	{ id: "dsa", title: "Problems", summary: "Solve things.", sections: 30, hours: 15, unit: "problem" },
];

function panel(over: Partial<WelcomePanelProps> = {}): WelcomePanelProps {
	return { step: 1, name: "", onName: () => {}, shelf, pickedId: null, onPick: () => {}, busy: false, error: null, canGoBack: false, onBack: () => {}, onNext: () => {}, onFinish: () => {}, ...over };
}

describe("welcome words", () => {
	it("titles and sizes", () => {
		expect(welcomeTitle("")).toBe("Welcome to Renfy");
		expect(welcomeTitle(" Maya ")).toBe("Welcome, Maya");
		expect(shelfSize(shelf[0]!)).toBe("16 sections, about 6 hours of material");
		expect(shelfSize(shelf[1]!)).toBe("30 problems, about 15 hours");
		expect(Object.keys(LENGTH_LINE)).toEqual(["15", "30", "45", "60"]);
	});
});

describe("WelcomePanel", () => {
	it("step 1 asks for an optional name and continues", () => {
		const onNext = vi.fn();
		const onName = vi.fn();
		render(<WelcomePanel {...panel({ onNext, onName })} />);
		expect(screen.getByTestId("welcome-title").textContent).toBe("Welcome to Renfy");
		fireEvent.change(screen.getByTestId("welcome-name"), { target: { value: "Maya" } });
		expect(onName).toHaveBeenCalledWith("Maya");
		fireEvent.click(screen.getByTestId("welcome-continue"));
		expect(onNext).toHaveBeenCalled();
	});

	it("step 1 says what Renfy is without the three sets a day or their row of equipment", () => {
		const { container } = render(<WelcomePanel {...panel()} />);
		expect(screen.getByTestId("welcome-steps").getAttribute("aria-label")).toBe("Step 1 of 2");
		expect(container.textContent).not.toMatch(/workout|warm up|three sets|gym/i);
		expect(screen.queryByTestId("welcome-workout-pieces")).toBeNull();
		expect(screen.getByTestId("welcome-book")).toBeTruthy();
	});

	it("has no stage behind it, and step 2 shows each track's cover", () => {
		const { container } = render(<WelcomePanel {...panel({ step: 2 })} />);
		expect(container.querySelector(".rf-stage")).toBeNull();
		expect(screen.getByTestId(`shelf-${LIBRARY_ID}`).querySelector("svg")).toBeTruthy();
	});

	it("step 2 stands the chosen track's cover beside the title, not a closed book", () => {
		for (const id of [LIBRARY_ID, "dsa"]) {
			const { unmount } = render(<WelcomePanel {...panel({ step: 2, pickedId: id })} />);
			const picture = screen.getByTestId("welcome-picked-cover").firstElementChild as HTMLElement;
			expect(picture.querySelector("svg")?.getAttribute("preserveAspectRatio")).toBe("xMidYMid slice");
			// Equipment sits on a rounded square tile; a cover stands as a portrait paperback.
			expect(picture.className).not.toContain("rounded-[25%]");
			expect(picture.style.width).toBe("114px");
			expect(picture.style.height).toBe("150px");
			expect(screen.queryByTestId("welcome-books")).toBeNull();
			unmount();
		}
	});

	it("step 2 lists the shelf and needs a pick before finishing", () => {
		const onPick = vi.fn();
		const { rerender } = render(<WelcomePanel {...panel({ step: 2, onPick, canGoBack: true })} />);
		expect(screen.getByTestId("welcome-shelf").querySelectorAll("li").length).toBe(2);
		expect((screen.getByTestId("welcome-finish") as HTMLButtonElement).disabled).toBe(true);
		fireEvent.click(screen.getByTestId("shelf-dsa"));
		expect(onPick).toHaveBeenCalledWith("dsa");
		rerender(<WelcomePanel {...panel({ step: 2, pickedId: "dsa", onPick })} />);
		expect((screen.getByTestId("welcome-finish") as HTMLButtonElement).disabled).toBe(false);
		expect(screen.getByTestId("shelf-dsa").getAttribute("aria-pressed")).toBe("true");
	});

	it("step 2 shows foundations before advanced, with the level and what to know first", () => {
		const mixed: LibraryEntry[] = [
			{ id: "hard", title: "Hard one", summary: "s", sections: 40, hours: 20, unit: "section", level: "advanced", area: "systems", prerequisites: "You know C." },
			{ id: "easy", title: "Easy one", summary: "s", sections: 10, hours: 4, unit: "section", level: "foundations", area: "maths" },
		];
		render(<WelcomePanel {...panel({ step: 2, shelf: mixed })} />);
		const titles = screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
		expect(titles.indexOf("Foundations")).toBeLessThan(titles.indexOf("Advanced"));
		expect(screen.getByText("Advanced, computer systems")).toBeTruthy();
		expect(screen.getByText("Know first: You know C.")).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Advanced" }));
		expect(screen.queryByTestId("shelf-easy")).toBeNull();
		expect(screen.getByTestId("shelf-hard")).toBeTruthy();
	});

	it("step 2 says so when the shelf fails to load", () => {
		const onRetryShelf = vi.fn();
		render(<WelcomePanel {...panel({ step: 2, shelf: [], shelfFailed: true, onRetryShelf })} />);
		fireEvent.click(screen.getByRole("button", { name: "Try again" }));
		expect(onRetryShelf).toHaveBeenCalled();
	});

	it("step 2 is the last: it adds the picked track, with no workout length to choose", () => {
		const onFinish = vi.fn();
		render(<WelcomePanel {...panel({ step: 2, pickedId: LIBRARY_ID, onFinish, canGoBack: true })} />);
		expect(screen.getByTestId("welcome-steps").getAttribute("aria-label")).toBe("Step 2 of 2");
		expect(screen.queryByRole("radiogroup", { name: "Workout length" })).toBeNull();
		fireEvent.click(screen.getByRole("button", { name: /Add it to my tracks/ }));
		expect(onFinish).toHaveBeenCalled();
	});

	it("step 2 says plainly when the track could not be added, and never offers Today", () => {
		render(<WelcomePanel {...panel({ step: 2, pickedId: LIBRARY_ID, error: "That did not work. Try again in a moment." })} />);
		expect(screen.getByRole("alert")).toBeTruthy();
		expect(screen.queryByText(/Today/)).toBeNull();
	});
});

describe("log learning", () => {
	it("sends only what was filled in when adding", () => {
		expect(bodyOf({ ...EMPTY_LOG_DRAFT, what: "  Read chapter 3 " })).toEqual({ kind: "read", what: "Read chapter 3" });
		expect(bodyOf({ what: "Built a thing", kind: "build", minutes: "45", trackId: "demo", takeaway: " it works " })).toEqual({ kind: "build", what: "Built a thing", minutes: 45, trackId: "demo", takeaway: "it works" });
	});

	it("clears optional fields when editing", () => {
		expect(bodyOf({ ...EMPTY_LOG_DRAFT, what: "x" }, true)).toEqual({ kind: "read", what: "x", trackId: "", takeaway: "" });
	});

	it("starts an edit from the entry", () => {
		expect(draftOf({ id: "1", at: "2026-11-12T10:00:00Z", day: "2026-11-12", kind: "watch", what: "A lecture", minutes: 60, trackId: "t", takeaway: "k" })).toEqual({ what: "A lecture", kind: "watch", minutes: "60", trackId: "t", takeaway: "k" });
		expect(draftOf(undefined)).toEqual(EMPTY_LOG_DRAFT);
	});

	it("will not save an empty entry, and shows errors plainly", () => {
		const onSubmit = vi.fn();
		const { rerender } = render(<LogFormBody draft={EMPTY_LOG_DRAFT} tracks={[]} error={null} busy={false} editing={false} onChange={() => {}} onSubmit={onSubmit} onCancel={() => {}} />);
		expect((screen.getByTestId("log-save") as HTMLButtonElement).disabled).toBe(true);
		rerender(<LogFormBody draft={{ ...EMPTY_LOG_DRAFT, what: "Read" }} tracks={[{ id: "a", title: "Alpha" }]} error="That was not saved. Try again." busy={false} editing={false} onChange={() => {}} onSubmit={onSubmit} onCancel={() => {}} />);
		expect(screen.getByRole("alert").textContent).toContain("not saved");
		fireEvent.submit(screen.getByTestId("log-form"));
		expect(onSubmit).toHaveBeenCalled();
		expect(screen.getByRole("option", { name: "Alpha" })).toBeTruthy();
	});
});
