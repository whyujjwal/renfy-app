import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { SetCompleteDialog, SetCompleteView, pieceFor, setCompleteButtons, setCompleteWords, statsSentence, whenPhrase, type SetFacts } from "@/components/set-complete";

afterEach(cleanup);

const lesson: SetFacts = { role: "lesson", problem: false, label: "Section 1.1: Vectors", today: "2026-11-12", workoutDone: false };
const week = Array.from({ length: 7 }, (_, i) => ({ day: `2026-11-${String(6 + i).padStart(2, "0")}`, letter: "MTWTFSS"[i]!, studied: i === 6, isToday: i === 6 }));

describe("set complete words", () => {
	it("says when a section comes back", () => {
		expect(whenPhrase("2026-11-12", "2026-11-12")).toBe("today");
		expect(whenPhrase("2026-11-13", "2026-11-12")).toBe("tomorrow");
		expect(whenPhrase("2026-11-15", "2026-11-12")).toBe("in 3 days");
		expect(whenPhrase("2026-12-25", "2026-11-12")).toBe("on Friday 25 December");
	});

	it("leaves out numbers it does not have", () => {
		expect(statsSentence({})).toBeNull();
		expect(statsSentence({ minutes: 18, checks: 5, rightFirst: 4 })).toBe("About 18 minutes and 5 checks, 4 right first time.");
		expect(statsSentence({ checks: 1, rightFirst: 9 })).toBe("1 check, 1 right first time.");
	});

	it("tells a lesson, a problem, a review and a practice apart", () => {
		expect(setCompleteWords(lesson).sentences[0]).toBe("You finished Section 1.1: Vectors. It comes back for a short review tomorrow, before it fades.");
		expect(setCompleteWords({ ...lesson, problem: true }).sentences[0]).toContain("You solved");
		expect(setCompleteWords({ ...lesson, role: "review", nextReviewOn: "2026-11-19" }).sentences[0]).toBe("Section 1.1: Vectors is fresh again. It comes back in 7 days.");
		expect(setCompleteWords({ ...lesson, role: "practice" }).sentences[0]).toBe("Practice done on Section 1.1: Vectors.");
		expect(setCompleteWords({ ...lesson, firstEver: true }).sentences.at(-1)).toMatch(/your first one/);
	});

	it("calls the last set of the day a workout", () => {
		expect(setCompleteWords(lesson).title).toBe("Set complete");
		expect(setCompleteWords({ ...lesson, workoutDone: true }).title).toBe("Workout complete");
		expect(setCompleteButtons({ next: "practise", workoutDone: false }).main).toBe("Next set: Practise");
		expect(setCompleteButtons({ next: null, workoutDone: true }).main).toBe("Done for today");
		expect(setCompleteButtons({ next: null, workoutDone: false }).main).toBe("Back to today");
	});

	it("picks the piece for the kind of set", () => {
		expect(pieceFor("review", false)).toBe("cards");
		expect(pieceFor("practice", false)).toBe("dumbbell");
		expect(pieceFor("lesson", true)).toBe("cube");
		expect(pieceFor("lesson", false)).toBe("book");
	});
});

describe("SetCompleteView", () => {
	it("shows the words, the takeaway, the week and two buttons", () => {
		const onMain = vi.fn();
		const onStay = vi.fn();
		render(
			<SetCompleteView
				facts={{ ...lesson, minutes: 20 }}
				takeaway={{ text: "A vector has size and direction.", source: "Section 1.1: Vectors", trackTitle: "Linear algebra", gear: "book-closed-mint", day: "Thu 12 Nov" }}
				week={week}
				streak="1 day in a row. Your longest is 1."
				next="practise"
				onMain={onMain}
				onStay={onStay}
			/>,
		);
		expect(screen.getByTestId("set-complete-title").textContent).toBe("Set complete");
		expect(screen.getByTestId("set-complete-takeaway").textContent).toContain("A vector has size and direction.");
		expect(screen.getByTestId("week-row").querySelectorAll("li").length).toBe(7);
		expect(screen.getByTestId("set-complete-streak").textContent).toContain("1 day in a row");
		fireEvent.click(screen.getByRole("button", { name: "Next set: Practise" }));
		fireEvent.click(screen.getByRole("button", { name: "Keep going here" }));
		expect(onMain).toHaveBeenCalledTimes(1);
		expect(onStay).toHaveBeenCalledTimes(1);
	});

	it("sits on ribbed glass inside a frosted panel, with a white pill for the next set", () => {
		const { container } = render(<SetCompleteView facts={lesson} week={week} streak={null} next="practise" />);
		expect(container.querySelector(".rf-glass")).toBeTruthy();
		expect(container.querySelector(".rf-glass .rf-frost [data-testid='set-complete-title']")).toBeTruthy();
		expect(container.querySelector(".rf-stage")).toBeNull();
		expect(screen.getByTestId("set-complete-main").className).toContain("bg-white");
	});

	it("marks studied days and today in the week without kettlebells", () => {
		render(<SetCompleteView facts={lesson} week={week} streak={null} next={null} />);
		const days = screen.getByTestId("week-row").querySelectorAll("li");
		expect(screen.getByTestId("week-row").querySelectorAll("[data-studied]").length).toBe(1);
		expect(days[6]!.hasAttribute("data-today")).toBe(true);
		expect(screen.getByTestId("week-row").querySelector("svg, img")).toBeNull();
	});

	it("holds space for the numbers while they load", () => {
		render(<SetCompleteView facts={lesson} week={null} streak={null} next={null} ready={false} />);
		expect(screen.getByTestId("set-complete-later")).toBeTruthy();
		expect(screen.getByTestId("set-complete-week")).toBeTruthy();
		expect(screen.queryByTestId("week-row")).toBeNull();
	});

	it("shows a plain line for a failed next set", () => {
		render(<SetCompleteView facts={lesson} week={null} streak={null} next="learn" error="That did not start. Try again in a moment." />);
		expect(screen.getByRole("alert").textContent).toContain("did not start");
	});
});

describe("SetCompleteDialog", () => {
	it("closes with Escape and focuses the main button", async () => {
		const onClose = vi.fn();
		render(<SetCompleteDialog facts={lesson} week={week} streak={null} next={null} onClose={onClose} />);
		expect(await screen.findByRole("dialog")).toBeTruthy();
		expect(document.activeElement).toBe(screen.getByTestId("set-complete-main"));
		fireEvent.keyDown(window, { key: "Escape" });
		expect(onClose).toHaveBeenCalledTimes(1);
		fireEvent.click(screen.getByTestId("set-complete-stay"));
		expect(onClose).toHaveBeenCalledTimes(2);
	});
});
