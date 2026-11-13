import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { buildCourseView, EMPTY_COURSE_PROGRESS, type CourseDefinition } from "@renfy/core/course";
import { buildTodayView } from "@renfy/core/today";
import { todaySets } from "@renfy/core/today-sets";
import { budgetNotice } from "@renfy/core/budget";
import type { PublicBudget } from "@renfy/core/budget";
import { TodayBody, type TodayData } from "@/components/today/today-body";
import { greetingLine, readingLeft, sectionName, timeAgo, trackGear, weekLine, workoutLine } from "@/components/today/lines";

afterEach(cleanup);

const course: CourseDefinition = {
	id: "demo",
	code: "DM",
	title: "Demo track",
	origin: "library",
	materials: [],
	sections: [
		{ id: "1", chapter: 1, chapterTitle: "Start", title: "Start", isIntro: true, words: 800 },
		{ id: "1.1", chapter: 1, chapterTitle: "Start", title: "Vectors", isIntro: false, words: 1600 },
		{ id: "1.2", chapter: 1, chapterTitle: "Start", title: "Matrices", isIntro: false, words: 1600 },
	],
};

function pageFor(courses: CourseDefinition[], recallDue = 0): TodayData {
	const views = courses.map((c) => buildCourseView(c, EMPTY_COURSE_PROGRESS, [], "2026-11-12"));
	const view = buildTodayView({
		now: new Date(2026, 10, 12, 10, 0),
		sessions: [],
		activity: new Map(),
		courses: views,
		study: { workoutMinutes: 30, reviews: true, focusCourseId: null, weeklyHours: 5 },
		recallDue,
	});
	return { ...view, sets: todaySets(view), recallDue };
}

const noop = () => {};
const handlers = { onStart: noop, onReview: noop, onPractice: noop, onMarkDone: noop };

describe("Today copy helpers", () => {
	it("says minutes and hours plainly", () => {
		expect(readingLeft(1)).toBe("about 1 minute");
		expect(readingLeft(45)).toBe("about 45 minutes");
		expect(readingLeft(120)).toBe("about 2 hours");
		expect(workoutLine(0)).toBe("Nothing planned yet.");
		expect(workoutLine(45)).toBe("About 45 minutes today.");
	});

	it("greets by name, and only gives the date with no name", () => {
		expect(greetingLine("Maya", 9, "Thursday 12 November")).toBe("Good morning, Maya. Thursday 12 November.");
		expect(greetingLine("Maya", 20, "Thursday 12 November")).toContain("Good evening");
		expect(greetingLine("  ", 9, "Thursday 12 November")).toBe("Thursday 12 November");
	});

	it("tells the week without shaming a gap", () => {
		expect(weekLine({ current: 0, longest: 0, studiedToday: false, lastSevenDays: 0 })).toMatch(/starts a streak/);
		expect(weekLine({ current: 3, longest: 3, studiedToday: false, lastSevenDays: 3 })).toContain("Study today to keep it going");
		expect(weekLine({ current: 1, longest: 1, studiedToday: true, lastSevenDays: 2 })).toBe("You studied 2 of the last 7 days.");
	});

	it("names sections and track gear", () => {
		expect(sectionName({ id: "2.1", chapter: 2, title: "Data", isIntro: false })).toBe("2.1 Data");
		expect(sectionName({ id: "2", chapter: 2, title: "Basics", isIntro: true })).toBe("Chapter 2, Basics");
		expect(trackGear({ id: "d2l", unit: "section" })).toEqual({ kind: "book-closed-cobalt", color: "cobalt" });
		expect(trackGear({ id: "x", unit: "problem" }).kind).toBe("cube");
	});

	it("shows how long ago", () => {
		const now = new Date("2026-11-12T12:00:00Z");
		expect(timeAgo("2026-11-12T11:59:40Z", now)).toBe("just now");
		expect(timeAgo("2026-11-12T11:30:00Z", now)).toBe("30m ago");
		expect(timeAgo("2026-11-12T07:00:00Z", now)).toBe("5h ago");
		expect(timeAgo("2026-11-10T12:00:00Z", now)).toBe("2d ago");
		// Older sessions read the same way as the sidebar's list, never as a raw date like 2026-11-03.
		expect(timeAgo("2026-11-03T12:00:00Z", now)).toBe("1w ago");
		expect(timeAgo("2026-09-01T12:00:00Z", now)).toBe("2mo ago");
		expect(timeAgo("not a date", now)).toBe("just now");
	});
});

describe("TodayBody", () => {
	it("invites a learner with no tracks to add one, instead of showing an empty rack", () => {
		render(<TodayBody view={pageFor([])} {...handlers} />);
		expect(screen.getByRole("heading", { name: "Your daily workout" })).toBeTruthy();
		expect(screen.getByRole("link", { name: /Add a track/ }).getAttribute("href")).toBe("/tracks/new");
		expect(screen.getByRole("link", { name: "Import a list" }).getAttribute("href")).toBe("/tracks/import");
		expect(screen.queryByTestId("workout-rack")).toBeNull();
		expect(screen.getByText("None yet. Add one and it shows up here.")).toBeTruthy();
		expect(screen.getByText("Your earlier sessions will show up here.")).toBeTruthy();
	});

	it("shows the three sets and starts the main lesson", () => {
		const onStart = vi.fn();
		const view = pageFor([course]);
		render(<TodayBody view={view} {...handlers} onStart={onStart} />);
		expect(screen.getByRole("heading", { name: /Today.s workout/ })).toBeTruthy();
		expect(screen.getByTestId("rack-warmup")).toBeTruthy();
		expect(screen.getByTestId("rack-main").getAttribute("aria-expanded")).toBe("true");
		fireEvent.click(screen.getByRole("button", { name: /Start lesson/ }));
		expect(onStart).toHaveBeenCalledWith("demo", expect.objectContaining({ id: view.workout.main!.section.id }));
	});

	it("plans one sitting of a long section, and says the section takes several", () => {
		// A paper of about two hours, for a learner whose workout is 30 minutes.
		const paper: CourseDefinition = { ...course, id: "papers", title: "Deep learning, paper by paper", sections: [{ id: "1.1", chapter: 1, chapterTitle: "The transformer", title: "Attention Is All You Need", isIntro: false, words: 0, minutes: 116 }] };
		render(<TodayBody view={pageFor([paper])} {...handlers} />);
		const main = within(screen.getByTestId("workout-main"));
		expect(main.getByText(/About 29 minutes today\./)).toBeTruthy();
		expect(main.getByText(/A long section: about 2 hours in all, over about 4 sittings\./)).toBeTruthy();
		expect(main.queryByText(/116 minutes/)).toBeNull();
		// The day's total, in the page's header, is the sitting too, not the whole paper.
		expect(screen.getAllByText(/About 29 minutes today\./).length).toBeGreaterThanOrEqual(2);
	});

	it("says nothing about sittings for a section that fits a day", () => {
		render(<TodayBody view={pageFor([course])} {...handlers} />);
		expect(within(screen.getByTestId("workout-main")).queryByText(/sittings/)).toBeNull();
	});

	it("switches set when a piece of equipment is chosen", () => {
		render(<TodayBody view={pageFor([course])} {...handlers} />);
		expect(screen.getByTestId("workout-main").hidden).toBe(false);
		fireEvent.click(screen.getByTestId("rack-warmup"));
		expect(screen.getByTestId("workout-warmup").hidden).toBe(false);
		expect(screen.getByTestId("workout-main").hidden).toBe(true);
		expect(within(screen.getByTestId("workout-warmup")).getByText("Nothing to review today")).toBeTruthy();
		fireEvent.click(screen.getByTestId("rack-cooldown"));
		expect(within(screen.getByTestId("workout-cooldown")).getByText("Practice comes after a lesson")).toBeTruthy();
	});

	it("asks for an optional takeaway when something is marked as read", () => {
		const onSaveDone = vi.fn();
		const view = pageFor([course]);
		const id = view.workout.main!.section.id;
		const { rerender } = render(<TodayBody view={view} {...handlers} takeawayFor={null} onSaveDone={onSaveDone} />);
		expect(screen.getByRole("button", { name: "Mark as read" })).toBeTruthy();
		rerender(<TodayBody view={view} {...handlers} takeawayFor={id} onSaveDone={onSaveDone} />);
		fireEvent.change(screen.getByPlaceholderText("One line you want to remember"), { target: { value: "  a vector has size and direction " } });
		fireEvent.click(screen.getByRole("button", { name: "Save" }));
		expect(onSaveDone).toHaveBeenCalledWith("demo", expect.objectContaining({ id }), "a vector has size and direction");
		fireEvent.click(screen.getByRole("button", { name: "Skip" }));
		expect(onSaveDone).toHaveBeenLastCalledWith("demo", expect.objectContaining({ id }), "");
	});

	it("shows the recall banner only when takeaways are due", () => {
		const { rerender } = render(<TodayBody view={pageFor([course], 0)} {...handlers} />);
		expect(screen.queryByTestId("today-recall")).toBeNull();
		rerender(<TodayBody view={pageFor([course], 3)} {...handlers} />);
		expect(screen.getByTestId("today-recall").textContent).toContain("3 takeaways to recall");
	});

	it("shows the tutoring meter for a limited plan and never dollars", () => {
		const budget: PublicBudget = { state: "ok", plan: "steady", locked: false, percentUsed: 40, comesBack: "12 December", ownerName: "Renfy" };
		const { container } = render(<TodayBody view={pageFor([course])} budget={budget} {...handlers} />);
		expect(screen.getByText("Tutoring this month")).toBeTruthy();
		expect(screen.getByText(/40% used\. Comes back 12 December\./)).toBeTruthy();
		expect(container.textContent).not.toMatch(/\$|token/i);
	});

	it("shows the calm notice when tutoring is paused, and the same for a refused start", () => {
		const notice = budgetNotice({ plan: "steady", ended: false, comesBack: "12 December", ownerName: "Renfy", state: "used" });
		const paused: PublicBudget = { state: "used", plan: "steady", locked: false, percentUsed: 100, comesBack: "12 December", ownerName: "Renfy", notice };
		const { unmount } = render(<TodayBody view={pageFor([course])} budget={paused} {...handlers} />);
		expect(screen.getByText(notice.title)).toBeTruthy();
		expect(screen.getByText(/A good use of today/)).toBeTruthy();
		unmount();
		render(<TodayBody view={pageFor([course])} errorNotice={notice} {...handlers} />);
		expect(screen.getByText(notice.title)).toBeTruthy();
	});

	it("keeps the page free of banned words", () => {
		const { container } = render(<TodayBody view={pageFor([course], 2)} {...handlers} />);
		const text = container.textContent ?? "";
		expect(text).not.toMatch(/\bcourse\b|XP|badge|confetti|!|→|•/i);
	});
});
