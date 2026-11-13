import { afterEach, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { buildCourseView, EMPTY_COURSE_PROGRESS, type CourseDefinition, type CourseProgress } from "@renfy/core/course";
import { buildTodayView } from "@renfy/core/today";
import { todaySets } from "@renfy/core/today-sets";
import { TodayBody, type TodayData } from "@/components/today/today-body";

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

/** The first section finished eleven days ago: a review is due, the next lesson waits, and practice is on the finished one. */
const finishedFirst: CourseProgress = { version: 1, sections: { "1": { done: true, doneAt: "2026-11-01T10:00:00.000Z" } } };

function pageFor(courses: CourseDefinition[], { progress = EMPTY_COURSE_PROGRESS, studied = [] as string[] } = {}): TodayData {
	const views = courses.map((c) => buildCourseView(c, progress, [], "2026-11-12"));
	const view = buildTodayView({
		now: new Date(2026, 10, 12, 10, 0),
		sessions: [],
		activity: new Map(studied.map((d) => [d, 1])),
		courses: views,
		study: { workoutMinutes: 30, reviews: true, focusCourseId: null, weeklyHours: 5 },
	});
	return { ...view, sets: todaySets(view), recallDue: 0 };
}

const noop = () => {};
const handlers = { onStart: noop, onReview: noop, onPractice: noop, onMarkDone: noop };

const stage = () => screen.getByRole("heading", { level: 1 }).closest(".rf-glass") as HTMLElement;

/** Elements painted with the pink: the "now" tokens in any utility, or the raw variable. */
const PINK = /(^|\s)[a-z:-]*(bg|text|border|ring|outline|fill|stroke|decoration)-now(-deep|-soft)?(\/\d+)?(?=\s|$)|--rf-now/;
const pinkIn = (root: HTMLElement) => [...root.querySelectorAll("*")].filter((el) => PINK.test(el.getAttribute("class") ?? ""));

describe("Today as one plan", () => {
	it("opens the set the learner is on, with the Now tag and its actions, the first one primary", () => {
		const view = pageFor([course], { progress: finishedFirst });
		expect(view.sets.current).toBe("warmup");
		render(<TodayBody view={view} {...handlers} />);
		const rack = screen.getByTestId("workout-rack");
		const warm = screen.getByTestId("rack-warmup");
		expect(rack.contains(warm)).toBe(true);
		expect(warm.tagName).toBe("BUTTON");
		expect(warm.getAttribute("aria-expanded")).toBe("true");
		expect(within(warm).getByText("Now")).toBeTruthy();
		expect(within(warm).getByText("Set 1")).toBeTruthy();
		const content = screen.getByTestId("workout-warmup");
		expect(content.hidden).toBe(false);
		// The open set's content sits inside its own row.
		expect(warm.closest("li")?.contains(content)).toBe(true);
		const first = within(content).getAllByRole("button", { name: /Start review/ })[0]!;
		expect(first.className).toContain("bg-primary");
		// "Now" is said once on the page.
		expect(screen.getAllByText("Now")).toHaveLength(1);
	});

	it("makes the other sets buttons that open them, with grey equipment until it is their turn", () => {
		render(<TodayBody view={pageFor([course], { progress: finishedFirst })} {...handlers} />);
		for (const key of ["main", "cooldown"] as const) {
			const row = screen.getByTestId(`rack-${key}`);
			expect(row.tagName).toBe("BUTTON");
			expect(row.getAttribute("aria-expanded")).toBe("false");
			expect(within(row).queryByText("Now")).toBeNull();
			expect(row.querySelector(".grayscale")).toBeTruthy();
			expect(screen.getByTestId(key === "main" ? "workout-main" : "workout-cooldown").hidden).toBe(true);
		}
		expect(screen.getByTestId("rack-warmup").querySelector(".grayscale")).toBeNull();
		fireEvent.click(screen.getByTestId("rack-main"));
		expect(screen.getByTestId("rack-main").getAttribute("aria-expanded")).toBe("true");
		expect(screen.getByTestId("rack-warmup").getAttribute("aria-expanded")).toBe("false");
		expect(screen.getByTestId("workout-main").hidden).toBe(false);
		expect(screen.getByTestId("workout-warmup").hidden).toBe(true);
		expect(within(screen.getByTestId("workout-main")).getByRole("button", { name: /Start lesson/ }).className).toContain("bg-primary");
		// The tag stays with the set the learner is on, not the one they are looking at.
		expect(within(screen.getByTestId("rack-warmup")).getByText("Now")).toBeTruthy();
		expect(screen.getByTestId("rack-main").getAttribute("aria-controls")).toBe(screen.getByTestId("workout-main").id);
	});

	it("shows each set's planned minutes in its row", () => {
		const view = pageFor([course], { progress: finishedFirst });
		render(<TodayBody view={view} {...handlers} />);
		expect(within(screen.getByTestId("rack-warmup")).getByText(`${view.workout.warmup.minutes} min`)).toBeTruthy();
		expect(within(screen.getByTestId("rack-main")).getByText(`${view.workout.main!.minutes} min`)).toBeTruthy();
		expect(within(screen.getByTestId("rack-cooldown")).getByText(`${view.workout.cooldown!.minutes} min`)).toBeTruthy();
	});

	it("counts the stage's ticks in planned minutes of the sets done today, out of the day's planned minutes", () => {
		const view = pageFor([course]);
		expect(view.workout.minutes).toBe(4);
		const { unmount } = render(<TodayBody view={view} {...handlers} />);
		const band = stage();
		expect(within(band).getByRole("heading", { level: 1, name: /Today.s workout/ })).toBeTruthy();
		expect(within(band).getByText("0 of 4 min")).toBeTruthy();
		const ticks = within(band).getByRole("img", { name: "0 of 4 planned minutes done" });
		expect(ticks.closest(".rf-frost")).toBeTruthy();
		expect(ticks.children).toHaveLength(15);
		expect([...ticks.children].filter((i) => i.classList.contains("bg-[var(--rf-on-glass)]"))).toHaveLength(0);
		unmount();

		// The practice set done, the lesson still to go: practice minutes out of the whole day.
		const busy = pageFor([course], { progress: finishedFirst });
		const done = { ...busy, workout: { ...busy.workout, cooldown: { ...busy.workout.cooldown!, done: true } } };
		const planned = done.workout.warmup.minutes + done.workout.main!.minutes + done.workout.cooldown.minutes;
		const doneMinutes = done.workout.cooldown.minutes;
		render(<TodayBody view={{ ...done, sets: todaySets(done) }} {...handlers} />);
		expect(within(stage()).getByText(`${doneMinutes} of ${planned} min`)).toBeTruthy();
		const filled = [...within(stage()).getByRole("img", { name: `${doneMinutes} of ${planned} planned minutes done` }).children].filter((i) => i.classList.contains("bg-[var(--rf-on-glass)]"));
		expect(filled).toHaveLength(Math.round((15 * doneMinutes) / planned));
	});

	it("gives a learner with no tracks the stage and one panel that explains the three sets", () => {
		render(<TodayBody view={pageFor([])} {...handlers} />);
		expect(within(stage()).getByRole("heading", { level: 1, name: "Your daily workout" })).toBeTruthy();
		const panel = screen.getByTestId("today-first-track");
		for (const name of ["Warm up", "Learn", "Practise"]) expect(within(panel).getByText(name)).toBeTruthy();
		expect(within(panel).getByRole("link", { name: /Add a track/ }).getAttribute("href")).toBe("/tracks/new");
		expect(within(panel).getByRole("link", { name: "Import a list" }).getAttribute("href")).toBe("/tracks/import");
		expect(screen.queryByTestId("workout-rack")).toBeNull();
		expect(document.querySelector(".rf-stage")).toBeNull();
	});

	it("shows the week as seven boxes: studied days filled, today dashed until it is studied", () => {
		const { unmount } = render(<TodayBody view={pageFor([course], { studied: ["2026-11-10", "2026-11-11"] })} {...handlers} />);
		const days = screen.getByTestId("today-week").querySelectorAll("li");
		expect(days).toHaveLength(7);
		const box = (li: Element) => li.querySelector("[data-box]") as HTMLElement;
		expect(box(days[4]!).className).toContain("bg-brand");
		expect(box(days[5]!).className).toContain("bg-brand");
		expect(box(days[6]!).className).toMatch(/border-dashed/);
		expect(box(days[6]!).className).toMatch(/border-now/);
		expect(box(days[3]!).className).not.toMatch(/bg-brand|border-now/);
		unmount();
		render(<TodayBody view={pageFor([course], { studied: ["2026-11-12"] })} {...handlers} />);
		const today = screen.getByTestId("today-week").querySelectorAll("li")[6]!;
		expect(box(today).className).toContain("bg-brand");
		expect(box(today).className).not.toMatch(/border-now/);
	});

	it("lists tracks with their cover, a count and a brand bar", () => {
		render(<TodayBody view={pageFor([course], { progress: finishedFirst })} {...handlers} />);
		const tracks = screen.getByTestId("today-courses");
		expect(tracks.querySelector('svg[preserveAspectRatio="xMidYMid slice"]')).toBeTruthy();
		expect(within(tracks).getByText("1 of 3")).toBeTruthy();
		const bar = within(tracks).getByRole("progressbar");
		expect((bar.firstElementChild as HTMLElement).style.background).toBe("var(--rf-brand)");
		expect(within(tracks).getByRole("link", { name: /Demo track/ }).getAttribute("href")).toBe("/tracks/demo");
	});

	it("keeps pink to the Now tag and today's box, and draws no stage, kettlebells or edge bars", () => {
		const { container } = render(<TodayBody view={pageFor([course], { progress: finishedFirst })} {...handlers} />);
		const pink = pinkIn(container);
		expect(pink.length).toBeLessThanOrEqual(2);
		expect(pink.some((el) => el.textContent === "Now")).toBe(true);
		expect(pink.some((el) => el.hasAttribute("data-box"))).toBe(true);
		expect(container.querySelector(".rf-stage")).toBeNull();
		expect([...screen.getByTestId("workout-rack").querySelectorAll("*")].some((el) => /(^|\s)border-l(-|\s|$)/.test(el.getAttribute("class") ?? ""))).toBe(false);
		for (const file of ["today-body.tsx", "rack.tsx"]) {
			const src = readFileSync(resolve(__dirname, "../components/today", file), "utf8");
			expect(src).not.toMatch(/rf-stage|kettlebell/);
		}
	});
});
