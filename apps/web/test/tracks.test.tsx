import { LIBRARY_ID, OTHER_LIBRARY_ID } from "./ids";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { buildCourseView, type CourseDefinition, type CourseProgress, type CourseSummary } from "@renfy/core/course";
import type { LibraryEntry } from "@renfy/core/course-library";
import type { DesignView } from "@renfy/core/contract";
import { TracksBody } from "@/components/tracks/tracks-page";
import { OverviewBody, recentSessions, type OverviewBodyProps } from "@/components/tracks/track-overview";
import { CurriculumBody } from "@/components/tracks/track-curriculum";
import { LibraryBody, materialGroups } from "@/components/tracks/track-library";
import { DesignerBody, type DesignerBodyProps } from "@/components/tracks/designer";
import { ImportBody, summarizeList } from "@/components/tracks/import";
import { EMPTY_FORM, designBody, minutesText, designUrl, formReady, isCopyOf, phaseForDesign, safeUrl, sectionContext, sectionName, shelfColor, timeLeft, trackArt } from "@/components/tracks/track-utils";

afterEach(cleanup);

const def: CourseDefinition = {
	id: "demo-ab12",
	code: "DM",
	title: "Demo track",
	summary: "A small track for testing.",
	origin: "library",
	materials: [{ id: "m1", title: "The book", url: "https://example.com/book", kind: "book", free: true, why: "It is clear." }],
	sections: [
		{ id: "1", chapter: 1, chapterTitle: "Basics", title: "Basics", isIntro: true, words: 400, minutes: 10 },
		{ id: "1.1", chapter: 1, chapterTitle: "Basics", title: "Vectors", isIntro: false, words: 800, minutes: 20, url: "https://example.com/vectors" },
		{ id: "2.1", chapter: 2, chapterTitle: "Next", title: "Matrices", isIntro: false, words: 800, minutes: 25 },
	],
};
const noProgress: CourseProgress = { version: 1, sections: {} };
const TODAY = "2026-11-12";

function bodyProps(over: Partial<OverviewBodyProps> = {}): OverviewBodyProps {
	return {
		view: buildCourseView(def, noProgress, [], TODAY),
		today: TODAY,
		busyId: null,
		error: null,
		notice: null,
		takeawayId: null,
		takeawayInStage: false,
		onToggle: vi.fn(),
		onStart: vi.fn(),
		onOpen: vi.fn(),
		onPractice: vi.fn(),
		onOpenPractice: vi.fn(),
		onEdit: vi.fn(),
		onDelete: vi.fn(),
		onTakeaway: vi.fn(),
		onTakeawayEdit: vi.fn(),
		...over,
	};
}

describe("track helpers", () => {
	it("says time in plain words", () => {
		expect(timeLeft(35)).toBe("about 35 minutes");
		expect(timeLeft(1)).toBe("about 1 minute");
		expect(timeLeft(120)).toBe("about 2 hours");
	});

	it("names sections and where they sit", () => {
		expect(sectionName({ id: "1", chapter: 1, title: "Basics", isIntro: true })).toBe("Chapter 1, Basics");
		expect(sectionName({ id: "2.1", chapter: 2, title: "Matrices", isIntro: false })).toBe("2.1 Matrices");
		expect(sectionContext({ chapter: 2, chapterTitle: "Next", isIntro: false, minutes: 25 }, false)).toBe("Part of unit 2, Next. About 25 minutes.");
	});

	it("says a long section is studied over several sittings", () => {
		const long = { chapter: 2, chapterTitle: "Next", isIntro: false, minutes: 116 };
		expect(sectionContext(long, false)).toBe("Part of unit 2, Next. About 2 hours of material, studied over several sittings.");
		expect(sectionContext(long, true)).toBe("Part of chapter 2, Next. About 2 hours of reading, studied over several sittings.");
		expect(sectionContext({ ...long, minutes: 60 }, false)).toBe("Part of unit 2, Next. About 1 hour of material, studied over several sittings.");
		expect(sectionContext({ ...long, minutes: 59 }, true)).toBe("Part of chapter 2, Next. About 59 minutes of reading.");
	});

	it("writes a long section's row time in hours", () => {
		expect(minutesText(116)).toBe("1 hour 56 min");
		const long: CourseDefinition = { ...def, sections: [{ ...def.sections[0]!, minutes: 116 }, ...def.sections.slice(1)] };
		render(<CurriculumBody {...bodyProps({ view: buildCourseView(long, noProgress, [], TODAY) })} />);
		expect(screen.getAllByText("1 hour 56 min").length).toBeGreaterThan(0);
		expect(screen.queryByText("116 min")).toBeNull();
	});

	it("only opens web links", () => {
		expect(safeUrl("https://example.com/a")).toBe("https://example.com/a");
		expect(safeUrl("javascript:alert(1)")).toBeNull();
		expect(safeUrl(undefined)).toBeNull();
	});

	it("tells a copy of a curated track from another track", () => {
		expect(isCopyOf(`${LIBRARY_ID}-4k2x`, LIBRARY_ID)).toBe(true);
		expect(isCopyOf(LIBRARY_ID, LIBRARY_ID)).toBe(true);
		expect(isCopyOf(`${LIBRARY_ID}-advanced`, LIBRARY_ID)).toBe(false);
		expect(isCopyOf(`${LIBRARY_ID}ic`, LIBRARY_ID)).toBe(false);
	});

	it("still draws a learner's copy of a retired track, from its own id", () => {
		const art = trackArt("python-3k9x", "section");
		expect(art.kind).toBe(`book-closed-${art.color}`);
		expect(trackArt("python-3k9x", "section")).toEqual(art);
	});

	it("gives problem tracks a cube and reading tracks a closed book, in the track's colour", () => {
		expect(trackArt("x", "problem").kind).toBe("cube");
		const a = trackArt("d2l", "section");
		expect(a.color).toBe("cobalt");
		expect(a.kind).toBe("book-closed-cobalt");
		expect(shelfColor(5)).toBe("cobalt");
	});
});

describe("designer helpers", () => {
	it("picks the view a design belongs on", () => {
		expect(phaseForDesign(null, false)).toBe("form");
		expect(phaseForDesign({ status: "running" }, false)).toBe("working");
		expect(phaseForDesign({ status: "ready" }, false)).toBe("review");
		expect(phaseForDesign({ status: "error" }, false)).toBe("failed");
		expect(phaseForDesign({ status: "cancelled" }, false)).toBe("form");
	});

	it("keeps the design and the track being changed in the address", () => {
		expect(designUrl(null, null)).toBe("/tracks/new");
		expect(designUrl("d1", null)).toBe("/tracks/new?design=d1");
		expect(designUrl("d1", "t 1")).toBe("/tracks/new?revise=t%201&design=d1");
	});

	it("leaves empty optional fields out of the request", () => {
		expect(designBody({ ...EMPTY_FORM, goal: "  linear algebra " })).toEqual({ goal: "linear algebra", hoursPerWeek: 4 });
		expect(designBody({ ...EMPTY_FORM, goal: "abc", why: "to learn" }, "t1")).toMatchObject({ why: "to learn", reviseTrackId: "t1" });
		expect(formReady({ ...EMPTY_FORM, goal: "ab" })).toBe(false);
		expect(formReady({ ...EMPTY_FORM, goal: "abc" })).toBe(true);
	});
});

function summary(over: Partial<CourseSummary>): CourseSummary {
	return { id: "t1", code: "T", title: "Linear algebra", origin: "library", done: 3, total: 12, nextId: "1.4", nextTitle: "Matrices", minutesLeft: 90, dueReviews: 2, lastActive: null, archived: false, unit: "section", ...over };
}
const entry: LibraryEntry = { id: LIBRARY_ID, title: "JavaScript", summary: "Write real programs.", sections: 20, hours: 6, unit: "section", level: "intermediate", area: "programming", prerequisites: "You have written a little code." };

describe("TracksBody", () => {
	const base = { busyId: null, error: null, onAdd: vi.fn(), onRestore: vi.fn() };

	it("shows what to do next when there are no tracks", () => {
		render(<TracksBody {...base} active={[]} archived={[]} library={[entry]} />);
		expect(screen.getByText("Start with one track")).toBeTruthy();
		expect(screen.getByRole("link", { name: /Plan a track/ })).toBeTruthy();
		expect(screen.getByRole("link", { name: "Import a list" })).toBeTruthy();
		expect(screen.getByRole("button", { name: "Add JavaScript" })).toBeTruthy();
	});

	it("lists tracks with progress and what is next, and no review count even when reviews are due", () => {
		const { container } = render(<TracksBody {...base} active={[summary({})]} archived={[]} library={[]} />);
		expect(screen.getByText("3 of 12")).toBeTruthy();
		expect(container.textContent).not.toMatch(/review|due/i);
		expect(screen.getByText("Next: Matrices")).toBeTruthy();
		expect(screen.getByRole("link", { name: /Linear algebra/ }).getAttribute("href")).toBe("/tracks/t1");
		expect(screen.getByText("1 track, about 2 hours of study left.")).toBeTruthy();
	});

	it("puts one generated cover on each track card, and no due chips at all", () => {
		render(<TracksBody {...base} active={[summary({ id: "a1", title: "Alpha", dueReviews: 1 }), summary({ id: "b2", title: "Beta", dueReviews: 4 }), summary({ id: "c3", title: "Gamma", dueReviews: 0 })]} archived={[summary({ id: "d4", title: "Delta", dueReviews: 3, archived: true })]} library={[]} />);
		const cards = within(screen.getByRole("list", { name: "Your tracks" })).getAllByRole("listitem");
		expect(cards).toHaveLength(3);
		for (const card of cards) expect(card.querySelectorAll(".rf-grain svg")).toHaveLength(1);
		expect(document.querySelectorAll(".bg-now-soft")).toHaveLength(0);
		expect(screen.queryByText(/reviews? due/)).toBeNull();
	});

	it("adds a ready-made track and hides one the learner already has", () => {
		const onAdd = vi.fn();
		render(<TracksBody {...base} onAdd={onAdd} active={[summary({ id: `${LIBRARY_ID}-9x2z` })]} archived={[]} library={[entry, { ...entry, id: OTHER_LIBRARY_ID, title: "Algorithms" }]} />);
		expect(screen.queryByRole("button", { name: "Add JavaScript" })).toBeNull();
		fireEvent.click(screen.getByRole("button", { name: "Add Algorithms" }));
		expect(onAdd).toHaveBeenCalledWith(OTHER_LIBRARY_ID);
	});

	it("groups the curated tracks by subject with level and size, and narrows them", () => {
		const lib: LibraryEntry[] = [
			entry,
			{ ...entry, id: "os", title: "Operating systems", area: "systems", level: "advanced", prerequisites: "You can write C." },
			{ ...entry, id: "calc", title: "Calculus", area: "maths", level: "foundations", prerequisites: undefined },
		];
		render(<TracksBody {...base} active={[]} archived={[]} library={lib} />);
		const heads = screen.getAllByRole("heading", { level: 3 }).filter((h) => ["Computer systems", "Maths", "Programming"].includes(h.textContent ?? ""));
		expect(heads.map((h) => h.textContent)).toEqual(["Computer systems", "Maths", "Programming"]);
		expect(screen.getByText("Advanced, computer systems")).toBeTruthy();
		expect(screen.getAllByText("20 sections, about 6 hours").length).toBe(3);
		fireEvent.change(screen.getByRole("combobox", { name: "Narrow by level" }), { target: { value: "advanced" } });
		expect(screen.queryByRole("button", { name: "Add Calculus" })).toBeNull();
		expect(screen.getByRole("button", { name: "Add Operating systems" })).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Maths" }));
		expect(screen.getByText(/No tracks match/)).toBeTruthy();
	});

	it("narrows by subject with one row of tabs and by level with one select beside them", () => {
		const lib: LibraryEntry[] = [
			entry,
			{ ...entry, id: "os", title: "Operating systems", area: "systems", level: "advanced" },
			{ ...entry, id: "calc", title: "Calculus", area: "maths", level: "foundations" },
		];
		render(<TracksBody {...base} active={[]} archived={[]} library={lib} />);
		const subjects = screen.getByRole("group", { name: "Narrow by subject" });
		const tabs = within(subjects).getAllByRole("button");
		expect(tabs.map((t) => t.textContent)).toEqual(["All", "Computer systems", "Maths", "Programming"]);
		expect(within(subjects).getByRole("button", { name: "All subjects" }).getAttribute("aria-pressed")).toBe("true");
		const level = screen.getByRole("combobox", { name: "Narrow by level" }) as HTMLSelectElement;
		expect(Array.from(level.options).map((o) => o.textContent)).toEqual(["All levels", "Foundations", "Intermediate", "Advanced"]);
		expect(level.value).toBe("all");

		fireEvent.click(within(subjects).getByRole("button", { name: "Maths" }));
		expect(within(subjects).getByRole("button", { name: "Maths" }).getAttribute("aria-pressed")).toBe("true");
		expect(within(subjects).getByRole("button", { name: "All subjects" }).getAttribute("aria-pressed")).toBe("false");
		expect(screen.getByRole("button", { name: "Add Calculus" })).toBeTruthy();
		expect(screen.queryByRole("button", { name: "Add Operating systems" })).toBeNull();
		// One shelf is showing, and its tab already names it.
		expect(screen.queryByRole("heading", { level: 3, name: "Maths" })).toBeNull();

		fireEvent.click(within(subjects).getByRole("button", { name: "All subjects" }));
		fireEvent.change(level, { target: { value: "foundations" } });
		expect(screen.getByRole("button", { name: "Add Calculus" })).toBeTruthy();
		expect(screen.queryByRole("button", { name: "Add JavaScript" })).toBeNull();
	});

	it("keeps each curated card calm: cover, title, level and subject, size; the card opens the track's preview", () => {
		render(<TracksBody {...base} active={[]} archived={[]} library={[{ ...entry, sections: 30, hours: 28 }]} />);
		const card = screen.getByRole("link", { name: "JavaScript" }).closest("li")!;
		expect(screen.getByRole("link", { name: "JavaScript" }).getAttribute("href")).toBe(`/tracks/curated/${LIBRARY_ID}`);
		expect(card.querySelectorAll(".rf-grain svg")).toHaveLength(1);
		expect(within(card).getByText("Intermediate, programming")).toBeTruthy();
		expect(within(card).getByText("30 sections")).toBeTruthy();
		expect(within(card).getByText("about 28 h")).toBeTruthy();
		expect(within(card).getByText("30 sections, about 28 hours").className).toContain("sr-only");
		// The summary and what to know first live on the preview page, not on the card.
		expect(within(card).queryByText("Write real programs.")).toBeNull();
		expect(within(card).queryByText(/Know first/)).toBeNull();
		const add = within(card).getByRole("button", { name: "Add JavaScript" });
		expect(screen.getByRole("link", { name: "JavaScript" }).contains(add)).toBe(false);
	});

	it("lists the learner's tracks as rows that open the track, each with its own Continue", () => {
		render(<TracksBody {...base} active={[summary({}), summary({ id: "t2", title: "Calculus", origin: "designed", done: 0, dueReviews: 0, nextTitle: "Limits" })]} archived={[]} library={[]} />);
		const rows = within(screen.getByRole("list", { name: "Your tracks" })).getAllByRole("listitem");
		expect(rows).toHaveLength(2);
		const title = within(rows[0]!).getByRole("link", { name: "Linear algebra" });
		const go = within(rows[0]!).getByRole("link", { name: "Continue" });
		expect(title.getAttribute("href")).toBe("/tracks/t1");
		expect(go.getAttribute("href")).toBe("/tracks/t1");
		expect(title.contains(go) || go.contains(title)).toBe(false);
		expect(within(rows[0]!).getByText("Curated track")).toBeTruthy();
		expect(within(rows[0]!).getByRole("progressbar").getAttribute("aria-valuenow")).toBe("25");
		expect(within(rows[1]!).getByText("Planned for you")).toBeTruthy();
		expect(within(rows[1]!).getByText("0 of 12")).toBeTruthy();
		expect(within(rows[1]!).getByText("Next: Limits")).toBeTruthy();
		expect(within(rows[1]!).queryByText(/due/)).toBeNull();
		expect(within(rows[1]!).getByRole("link", { name: "Continue" }).getAttribute("href")).toBe("/tracks/t2");
	});

	it("offers Open instead of Continue on a finished track", () => {
		render(<TracksBody {...base} active={[summary({ done: 12, dueReviews: 0 })]} archived={[]} library={[]} />);
		expect(screen.getByText("Finished")).toBeTruthy();
		expect(screen.queryByRole("link", { name: "Continue" })).toBeNull();
		expect(screen.getByRole("link", { name: "Open" }).getAttribute("href")).toBe("/tracks/t1");
	});

	it("calls the stage Tracks until the learner has one, then Your tracks", () => {
		const { rerender } = render(<TracksBody {...base} active={[]} archived={[]} library={[entry]} />);
		expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Tracks");
		rerender(<TracksBody {...base} active={[summary({})]} archived={[]} library={[entry]} />);
		expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Your tracks");
	});

	it("brings an archived track back", () => {
		const onRestore = vi.fn();
		render(<TracksBody {...base} onRestore={onRestore} active={[]} archived={[summary({ id: "old", title: "Old track", archived: true })]} library={[]} />);
		fireEvent.click(screen.getByText(/Archived \(1\)/));
		expect(screen.getByRole("link", { name: "Old track" }).getAttribute("href")).toBe("/tracks/old");
		expect(screen.queryByRole("link", { name: "Continue" })).toBeNull();
		fireEvent.click(screen.getByRole("button", { name: "Bring back" }));
		expect(onRestore).toHaveBeenCalledWith("old");
	});

	it("keeps clicks on Bringing back from opening the track while it comes back", () => {
		const onRestore = vi.fn();
		render(<TracksBody {...base} busyId="old" onRestore={onRestore} active={[]} archived={[summary({ id: "old", title: "Old track", archived: true })]} library={[]} />);
		fireEvent.click(screen.getByText(/Archived \(1\)/));
		const back = screen.getByRole("button", { name: "Bringing back" }) as HTMLButtonElement;
		expect(back.disabled).toBe(true);
		expect(back.className).toContain("disabled:pointer-events-auto");
		expect(back.className).not.toContain("disabled:pointer-events-none");
		fireEvent.click(back);
		expect(onRestore).not.toHaveBeenCalled();
		expect(fireEvent.click(screen.getByRole("link", { name: "Old track" }))).toBe(false);
	});
});

describe("a track's Overview", () => {
	it("leads with the first section and one blue action on a fresh track", () => {
		const props = bodyProps();
		render(<OverviewBody {...props} />);
		expect(screen.getByRole("heading", { level: 1, name: "Demo track" })).toBeTruthy();
		expect(screen.getByText("0 of 3 sections done", { exact: false })).toBeTruthy();
		expect(screen.getByText("0 of 3 sections")).toBeTruthy();
		expect(screen.getByRole("heading", { name: "Chapter 1, Basics" })).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: /Start the first section/ }));
		expect(props.onStart).toHaveBeenCalledWith(props.view.next);
		fireEvent.click(screen.getByRole("button", { name: "Practice" }));
		expect(props.onPractice).toHaveBeenCalledWith(props.view.next);
		expect(screen.getByRole("link", { name: /curriculum/ }).getAttribute("href")).toBe("/tracks/demo-ab12/curriculum");
	});

	it("continues where the learner is once they have started", () => {
		const view = buildCourseView(def, { version: 1, sections: { "1": { done: true, doneAt: "2026-11-12T08:00:00.000Z" } } }, [], TODAY);
		const props = bodyProps({ view });
		render(<OverviewBody {...props} />);
		expect(screen.getByText("Next in your track")).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: /Start lesson/ }));
		expect(props.onStart).toHaveBeenCalledWith(expect.objectContaining({ id: "1.1" }));
		expect(screen.queryByRole("button", { name: /Start the first section/ })).toBeNull();
	});

	it("offers Continue lesson and Continue practice on a section already under way", () => {
		const chats = [
			{ id: "lesson-1", title: "DM 1: Basics", updatedAt: "2026-11-10T08:00:00.000Z", kind: "teach" },
			{ id: "practice-1", title: "Practice: DM 1: Basics", updatedAt: "2026-11-11T08:00:00.000Z", kind: "practice" },
		];
		const props = bodyProps({ view: buildCourseView(def, noProgress, chats, TODAY) });
		render(<OverviewBody {...props} />);
		fireEvent.click(screen.getByRole("button", { name: /Continue lesson/ }));
		expect(props.onOpen).toHaveBeenCalledTimes(1);
		fireEvent.click(screen.getByRole("button", { name: "Continue practice" }));
		expect(props.onOpenPractice).toHaveBeenCalledTimes(1);
	});

	it("shows two main actions and keeps Start a new lesson and Mark as done in a More menu", () => {
		const chats = [{ id: "lesson-1", title: "DM 1: Basics", updatedAt: "2026-11-10T08:00:00.000Z", kind: "teach" }];
		const props = bodyProps({ view: buildCourseView(def, noProgress, chats, TODAY) });
		render(<OverviewBody {...props} />);
		const shown = screen.getAllByRole("button").map((b) => b.getAttribute("aria-label") ?? b.textContent);
		expect(shown).toContain("Continue lesson");
		expect(shown).toContain("Practice");
		expect(screen.queryByRole("button", { name: "Start a new lesson" })).toBeNull();
		expect(screen.queryByRole("button", { name: "Mark as done" })).toBeNull();
		expect(screen.getByRole("button", { name: "Continue lesson" }).querySelector("svg")).toBeNull();
		const more = screen.getByRole("button", { name: "More for this section" });
		fireEvent.click(more);
		const menu = screen.getByRole("menu");
		fireEvent.click(within(menu).getByRole("menuitem", { name: "Start a new lesson" }));
		expect(props.onStart).toHaveBeenCalledWith(props.view.next);
		expect(screen.queryByRole("menu")).toBeNull();
		fireEvent.click(more);
		fireEvent.click(within(screen.getByRole("menu")).getByRole("menuitem", { name: "Mark as done" }));
		expect(props.onToggle).toHaveBeenCalledWith(props.view.next, "stage");
	});

	it("closes the More menu with Escape and puts focus back on its button", () => {
		render(<OverviewBody {...bodyProps()} />);
		const more = screen.getByRole("button", { name: "More for this section" });
		fireEvent.click(more);
		expect(screen.getByRole("menu")).toBeTruthy();
		fireEvent.keyDown(screen.getByRole("menuitem", { name: "Mark as done" }), { key: "Escape" });
		expect(screen.queryByRole("menu")).toBeNull();
		expect(document.activeElement).toBe(more);
	});

	it("says what the track is for, what to know first, and lists up to three recent sessions", () => {
		const chats = [1, 2, 3, 4].map((n) => ({ id: `c${n}`, title: `DM 1.1: Vectors (${n})`, updatedAt: `2026-11-0${n}T08:00:00.000Z`, kind: "teach" }));
		const progress: CourseProgress = { version: 1, sections: { "1.1": { chatIds: chats.map((c) => c.id) } } };
		const view = buildCourseView({ ...def, goal: "Read a matrix like a sentence", prerequisites: "School algebra." }, progress, chats, TODAY);
		render(<OverviewBody {...bodyProps({ view })} />);
		const outcome = screen.getByRole("region", { name: "What you'll be able to do" });
		expect(outcome.textContent).toContain("Read a matrix like a sentence");
		expect(outcome.textContent).toContain("A small track for testing.");
		expect(screen.getByRole("region", { name: "Before you start" }).textContent).toContain("School algebra.");
		const recent = within(screen.getByRole("region", { name: "Recent sessions" })).getAllByRole("link");
		expect(recent.map((a) => a.getAttribute("href"))).toEqual(["/chat/c4", "/chat/c3", "/chat/c2"]);
		expect(recentSessions(view, 10)).toHaveLength(4);
	});

	it("uses the summary as what the track is for when there is no goal, and leaves out what is missing", () => {
		render(<OverviewBody {...bodyProps()} />);
		expect(screen.getByRole("region", { name: "What you'll be able to do" }).textContent).toContain("A small track for testing.");
		expect(screen.queryByRole("region", { name: "Before you start" })).toBeNull();
		expect(screen.queryByRole("region", { name: "Recent sessions" })).toBeNull();
	});

	it("offers a takeaway where the next section was finished", () => {
		const props = bodyProps();
		const done = buildCourseView(def, { version: 1, sections: { "1": { done: true, doneAt: "2026-11-12T08:00:00.000Z" } } }, [], TODAY);
		render(<OverviewBody {...props} view={done} takeawayId="1" takeawayInStage />);
		expect(screen.getByText("Marked as done")).toBeTruthy();
		const field = screen.getByLabelText(/Your takeaway/) as HTMLInputElement;
		fireEvent.change(field, { target: { value: "A vector has size and direction" } });
		fireEvent.click(screen.getByRole("button", { name: "Save" }));
		expect(props.onTakeaway).toHaveBeenCalledWith(expect.objectContaining({ id: "1" }), "A vector has size and direction");
	});

	it("uses problem wording for a practice track", () => {
		const problems: CourseDefinition = { ...def, sections: def.sections.map((s) => ({ ...s, kind: "problem" as const, difficulty: "easy" as const })) };
		const { unmount } = render(<OverviewBody {...bodyProps({ view: buildCourseView(problems, noProgress, [], TODAY) })} />);
		expect(screen.getByText("0 of 3 problems solved", { exact: false })).toBeTruthy();
		expect(screen.getByRole("button", { name: /Start the first problem/ })).toBeTruthy();
		unmount();
		const started = buildCourseView(problems, { version: 1, sections: { "1": { done: true, doneAt: "2026-11-12T08:00:00.000Z" } } }, [], TODAY);
		render(<OverviewBody {...bodyProps({ view: started })} />);
		expect(screen.getByText("Next problem")).toBeTruthy();
		expect(screen.getByRole("button", { name: "Solve with the tutor" })).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "More for this section" }));
		expect(screen.getByRole("menuitem", { name: "Mark as solved" })).toBeTruthy();
		expect(screen.queryByRole("button", { name: "Practice" })).toBeNull();
	});

	it("says the track is finished, and an empty track is empty", () => {
		const all = buildCourseView(def, { version: 1, sections: Object.fromEntries(def.sections.map((s) => [s.id, { done: true, doneAt: "2026-11-12T08:00:00.000Z" }])) }, [], TODAY);
		const { unmount } = render(<OverviewBody {...bodyProps({ view: all })} />);
		expect(screen.getByText("You have finished the track.")).toBeTruthy();
		unmount();
		render(<OverviewBody {...bodyProps({ view: buildCourseView({ ...def, sections: [] }, noProgress, [], TODAY) })} />);
		expect(screen.getByText("This track has nothing in it yet.")).toBeTruthy();
	});

	it("shows the calm notice instead of an error when tutoring is used up", () => {
		const notice = { title: "You've used this month's tutoring", body: "It comes back on 12 December.", ask: "Want more? You can upgrade.", state: "used" as const };
		render(<OverviewBody {...bodyProps({ notice } as never)} />);
		expect(screen.getByText("You've used this month's tutoring")).toBeTruthy();
		expect(screen.queryByRole("alert")).toBeNull();
	});

	it("only offers Change the plan on a designed track, and asks before deleting", () => {
		const { unmount } = render(<OverviewBody {...bodyProps()} />);
		expect(screen.queryByRole("link", { name: "Change the plan" })).toBeNull();
		unmount();
		const props = bodyProps({ view: buildCourseView({ ...def, origin: "designed" }, noProgress, [], TODAY) });
		render(<OverviewBody {...props} />);
		expect(screen.getByRole("link", { name: "Change the plan" }).getAttribute("href")).toBe("/tracks/new?revise=demo-ab12");
		fireEvent.click(screen.getByRole("button", { name: "Delete track" }));
		expect(props.onDelete).toHaveBeenCalledTimes(1);
	});

	it("keeps sharing on the Overview", () => {
		render(<OverviewBody {...bodyProps({ share: <section aria-label="Share with the community" /> })} />);
		expect(screen.getByRole("region", { name: "Share with the community" })).toBeTruthy();
	});
});

describe("a track's Curriculum", () => {
	it("names itself and lists the units with their progress", () => {
		render(<CurriculumBody {...bodyProps()} />);
		expect(screen.getByRole("heading", { level: 1, name: "Curriculum" })).toBeTruthy();
		expect(screen.getByText("0 of 3 sections done", { exact: false })).toBeTruthy();
		const units = screen.getByRole("region", { name: "Units" });
		expect(within(units).getByRole("button", { name: /Basics/, expanded: true })).toBeTruthy();
		expect(within(units).getByRole("button", { name: /Next/, expanded: false })).toBeTruthy();
	});

	it("marks the next section", () => {
		render(<CurriculumBody {...bodyProps()} />);
		const now = screen.getByRole("region", { name: "Units" }).querySelector('[aria-current="step"]')!;
		expect(now.textContent).toContain("Introduction");
		expect(now.className).toContain("bg-accent");
	});

	it("ticks a section and offers a takeaway in its row", () => {
		const props = bodyProps();
		const { rerender } = render(<CurriculumBody {...props} />);
		fireEvent.click(screen.getByRole("checkbox", { name: /Section 1.1: Vectors: not done yet/ }));
		expect(props.onToggle).toHaveBeenCalledTimes(1);
		const done = buildCourseView(def, { version: 1, sections: { "1.1": { done: true, doneAt: "2026-11-12T08:00:00.000Z" } } }, [], TODAY);
		rerender(<CurriculumBody {...props} view={done} takeawayId="1.1" />);
		expect(screen.getByRole("checkbox", { name: /Section 1.1: Vectors: done/ }).getAttribute("aria-checked")).toBe("true");
		fireEvent.change(screen.getByLabelText(/Your takeaway/), { target: { value: "Arrows" } });
		fireEvent.click(screen.getByRole("button", { name: "Save" }));
		expect(props.onTakeaway).toHaveBeenCalledWith(expect.objectContaining({ id: "1.1" }), "Arrows");
	});

	it("offers Learn and Practice on each section: a teaching session and a practice session", () => {
		const props = bodyProps();
		render(<CurriculumBody {...props} />);
		const units = screen.getByRole("region", { name: "Units" });
		fireEvent.click(within(units).getByRole("button", { name: "Learn Section 1.1: Vectors" }));
		expect(props.onStart).toHaveBeenCalledWith(expect.objectContaining({ id: "1.1" }));
		fireEvent.click(within(units).getByRole("button", { name: "Practice Section 1.1: Vectors" }));
		expect(props.onPractice).toHaveBeenCalledWith(expect.objectContaining({ id: "1.1" }));
		expect(props.onStart).toHaveBeenCalledTimes(1);
	});

	it("keeps Learn and Practice apart when a section has both a lesson and a newer practice session", () => {
		const chats = [
			{ id: "lesson-1", title: "DM 1.1: Vectors", updatedAt: "2026-11-10T08:00:00.000Z", kind: "teach" },
			{ id: "practice-1", title: "Practice: DM 1.1: Vectors", updatedAt: "2026-11-11T08:00:00.000Z", kind: "practice" },
			// Only practice on 2.1: its lesson is still to start.
			{ id: "practice-2", title: "Practice: DM 2.1: Matrices", updatedAt: "2026-11-12T08:00:00.000Z", kind: "practice" },
		];
		const view = buildCourseView({ ...def, code: "DM" }, noProgress, chats, TODAY);
		const props = bodyProps({ view });
		render(<CurriculumBody {...props} />);
		const units = screen.getByRole("region", { name: "Units" });

		fireEvent.click(within(units).getByRole("button", { name: "Continue learning Section 1.1: Vectors" }));
		expect(props.onOpen).toHaveBeenCalledTimes(1);
		expect(vi.mocked(props.onOpen).mock.calls[0]![0].sessions.map((c) => c.id)).toEqual(["lesson-1"]);

		fireEvent.click(within(units).getByRole("button", { name: "Continue practice Section 1.1: Vectors" }));
		expect(props.onOpenPractice).toHaveBeenCalledTimes(1);
		expect(vi.mocked(props.onOpenPractice).mock.calls[0]![0].practiceSessions.map((c) => c.id)).toEqual(["practice-1"]);

		fireEvent.click(units.querySelector('button[aria-controls="chapter-2"]')!);
		fireEvent.click(within(units).getByRole("button", { name: "Learn Section 2.1: Matrices" }));
		expect(props.onStart).toHaveBeenCalledWith(expect.objectContaining({ id: "2.1" }));
		expect(within(units).getByRole("button", { name: "Continue practice Section 2.1: Matrices" })).toBeTruthy();
		expect(props.onPractice).not.toHaveBeenCalled();
	});

	it("keeps Learn and Practice on a finished section", () => {
		const view = buildCourseView(def, { version: 1, sections: { "1.1": { done: true, doneAt: "2026-11-12T08:00:00.000Z" } } }, [], TODAY);
		render(<CurriculumBody {...bodyProps({ view })} />);
		const units = screen.getByRole("region", { name: "Units" });
		expect(within(units).getByRole("button", { name: "Learn Section 1.1: Vectors" })).toBeTruthy();
		expect(within(units).getByRole("button", { name: "Practice Section 1.1: Vectors" })).toBeTruthy();
	});

	it("opens a section's material in a new tab", () => {
		render(<CurriculumBody {...bodyProps()} />);
		const link = screen.getByRole("link", { name: /Section 1.1: Vectors: open the material/ });
		expect(link.getAttribute("target")).toBe("_blank");
		expect(link.getAttribute("rel")).toBe("noopener noreferrer");
	});
});

describe("a track's Library", () => {
	it("lists each material with its kind, author, why and a link that opens in a new tab", () => {
		render(<LibraryBody view={{ title: "Demo track", materials: [{ id: "m1", title: "The book", author: "A. Writer", url: "https://example.com/book", kind: "book", free: true, why: "It is clear." }] }} />);
		expect(screen.getByRole("heading", { level: 1, name: "Library" })).toBeTruthy();
		const link = screen.getByRole("link", { name: /The book/ });
		expect(link.getAttribute("href")).toBe("https://example.com/book");
		expect(link.getAttribute("target")).toBe("_blank");
		expect(link.getAttribute("rel")).toBe("noopener noreferrer");
		expect(link.textContent).toContain("Book, A. Writer, free");
		expect(link.textContent).toContain("It is clear.");
		expect(link.textContent).toContain("(opens in a new tab)");
	});

	it("groups materials by kind when there is more than one kind", () => {
		const materials = [
			{ id: "b", title: "The book", url: "https://example.com/b", kind: "book" as const, free: true, why: "Clear." },
			{ id: "v", title: "Lectures", url: "https://example.com/v", kind: "video" as const, free: false, why: "Watch." },
			{ id: "b2", title: "Another book", url: "https://example.com/b2", kind: "book" as const, free: true, why: "More." },
		];
		expect(materialGroups(materials).map((g) => [g.label, g.items.map((m) => m.id)])).toEqual([
			["Books", ["b", "b2"]],
			["Videos", ["v"]],
		]);
		render(<LibraryBody view={{ title: "Demo track", materials }} />);
		expect(within(screen.getByRole("region", { name: "Books" })).getAllByRole("link")).toHaveLength(2);
		expect(within(screen.getByRole("region", { name: "Videos" })).getByRole("link", { name: /Lectures/ }).textContent).toContain("may cost money");
	});

	it("does not link a material without a web address", () => {
		render(<LibraryBody view={{ title: "Demo track", materials: [{ id: "m", title: "Notes", url: "file:///x", kind: "other", free: true, why: "Mine." }] }} />);
		expect(screen.getByText("Notes")).toBeTruthy();
		expect(screen.queryByRole("link")).toBeNull();
	});

	it("says when the track lists no materials", () => {
		render(<LibraryBody view={{ title: "Demo track", materials: [] }} />);
		expect(screen.getByText("This track lists no materials yet.")).toBeTruthy();
	});
});

describe("the track's pages together", () => {
	it("show no review list, due label, review button or pink chip, even when finished sections are due", () => {
		const view = buildCourseView(def, { version: 1, sections: { "1": { done: true, doneAt: "2026-10-01T08:00:00.000Z" }, "1.1": { done: true, doneAt: "2026-10-02T08:00:00.000Z" } } }, [], TODAY);
		expect(view.dueReviews.length).toBeGreaterThan(0);
		for (const page of [<OverviewBody key="o" {...bodyProps({ view })} />, <CurriculumBody key="c" {...bodyProps({ view })} />, <LibraryBody key="l" view={view} />]) {
			const { container, unmount } = render(page);
			expect(screen.queryByRole("button", { name: /review/i })).toBeNull();
			expect(container.textContent).not.toMatch(/review|due/i);
			expect(container.querySelector(".bg-now-soft")).toBeNull();
			unmount();
		}
	});

	it("never show dollars, tokens, exclamation marks or arrows in the copy", () => {
		for (const page of [<OverviewBody key="o" {...bodyProps()} />, <CurriculumBody key="c" {...bodyProps()} />, <LibraryBody key="l" view={bodyProps().view} />]) {
			const { container, unmount } = render(page);
			expect(container.textContent).not.toMatch(/\$|token|!|→/i);
			unmount();
		}
	});
});

describe("ImportBody", () => {
	const props = { text: "", name: "", kind: "problem" as const, busy: false, error: null, onText: vi.fn(), onName: vi.fn(), onKind: vi.fn(), onCreate: vi.fn() };

	it("waits for a list", () => {
		render(<ImportBody {...props} />);
		expect(screen.getByText("Your list will show up here.")).toBeTruthy();
		expect((screen.getByRole("button", { name: "Create track" }) as HTMLButtonElement).disabled).toBe(true);
	});

	it("previews units and items in the browser and asks for a name", () => {
		render(<ImportBody {...props} text={"# Arrays\n- [x] Two Sum - Easy\n- Valid Anagram\n# Graphs\n- Number of Islands (Medium)"} />);
		expect(screen.getByText("2 units, 3 items, 1 already done")).toBeTruthy();
		expect(screen.getByText("Give your track a name.")).toBeTruthy();
		expect((screen.getByRole("button", { name: "Create track" }) as HTMLButtonElement).disabled).toBe(true);
	});

	it("creates once there are items and a name", () => {
		const onCreate = vi.fn();
		render(<ImportBody {...props} onCreate={onCreate} name="Arrays" text={"- Two Sum\n- Valid Anagram"} />);
		fireEvent.click(screen.getByRole("button", { name: "Create track" }));
		expect(onCreate).toHaveBeenCalledTimes(1);
	});

	it("says when nothing could be read", () => {
		render(<ImportBody {...props} text="----" />);
		expect(screen.getByText("Renfy found nothing to import. Paste one item per line.")).toBeTruthy();
	});

	it("words the summary", () => {
		expect(summarizeList(1, 1, 0)).toBe("1 unit, 1 item");
	});
});

function design(over: Partial<DesignView> = {}): DesignView {
	return {
		id: "d1",
		status: "ready",
		input: { goal: "Linear algebra" },
		activity: [],
		plan: buildCourseView({ ...def, origin: "designed" }, noProgress, [], TODAY),
		minutes: 55,
		weeks: 2,
		error: null,
		trackId: null,
		...over,
	};
}

function designerProps(over: Partial<DesignerBodyProps> = {}): DesignerBodyProps {
	return {
		phase: "form",
		revise: null,
		form: EMPTY_FORM,
		onForm: vi.fn(),
		onStart: vi.fn(),
		design: null,
		feedback: "",
		onFeedback: vi.fn(),
		showFeedback: false,
		onShowFeedback: vi.fn(),
		onRevise: vi.fn(),
		onAccept: vi.fn(),
		onCancel: vi.fn(),
		onStartOver: vi.fn(),
		busy: false,
		error: null,
		notice: null,
		...over,
	};
}

describe("DesignerBody", () => {
	it("starts from a goal of at least three letters", () => {
		const p = designerProps();
		const { rerender } = render(<>{DesignerBody(p)}</>);
		const start = screen.getByRole("button", { name: "Plan my track" }) as HTMLButtonElement;
		expect(start.disabled).toBe(true);
		rerender(<>{DesignerBody({ ...p, form: { ...EMPTY_FORM, goal: "Linear algebra" } })}</>);
		expect((screen.getByRole("button", { name: "Plan my track" }) as HTMLButtonElement).disabled).toBe(false);
		fireEvent.click(screen.getByRole("radio", { name: "10" }));
		expect(p.onForm).toHaveBeenCalledWith({ hours: 10 });
	});

	it("shows the latest activity while Renfy works, and can be cancelled", () => {
		const p = designerProps({ phase: "working", design: design({ status: "running", plan: null, activity: [{ at: "1", text: "Looking for books" }, { at: "2", text: "Checking the links" }] }) });
		render(<>{DesignerBody(p)}</>);
		expect(screen.getByText("Looking for books")).toBeTruthy();
		expect(screen.getByText("Checking the links")).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
		expect(p.onCancel).toHaveBeenCalled();
	});

	it("shows the plan to review and starts the track", () => {
		const p = designerProps({ phase: "review", design: design() });
		render(<>{DesignerBody(p)}</>);
		expect(screen.getByText("Your track is ready")).toBeTruthy();
		expect(screen.getByText("Unit 1: Basics")).toBeTruthy();
		expect(screen.getByText("Matrices")).toBeTruthy();
		expect(screen.getByText("The book").closest("a")?.getAttribute("href")).toBe("https://example.com/book");
		fireEvent.click(screen.getByRole("button", { name: "Start this track" }));
		expect(p.onAccept).toHaveBeenCalled();
		fireEvent.click(screen.getByRole("button", { name: "Change something" }));
		expect(p.onShowFeedback).toHaveBeenCalled();
	});

	it("saves changes when it is changing a plan, and sends feedback", () => {
		const p = designerProps({ phase: "review", revise: { trackId: "t1", title: "Demo" }, showFeedback: true, feedback: "Fewer videos", design: design() });
		render(<>{DesignerBody(p)}</>);
		expect(screen.getByRole("button", { name: "Save these changes" })).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Update the plan" }));
		expect(p.onRevise).toHaveBeenCalled();
	});

	it("says what went wrong and offers another try", () => {
		const p = designerProps({ phase: "failed", design: design({ status: "error", plan: null, error: "No good material was found." }) });
		render(<>{DesignerBody(p)}</>);
		expect(screen.getByRole("alert").textContent).toBe("No good material was found.");
		fireEvent.click(screen.getByRole("button", { name: "Try again" }));
		expect(p.onStartOver).toHaveBeenCalled();
	});

	it("shows the calm notice when the tutoring budget is used up", () => {
		const notice = { title: "You've used this month's tutoring", body: "It comes back soon.", ask: "", state: "used" as const };
		render(<>{DesignerBody(designerProps({ notice } as never))}</>);
		expect(screen.getByText("You've used this month's tutoring")).toBeTruthy();
	});

	it("asks only what should change when changing a plan", () => {
		render(<>{DesignerBody(designerProps({ revise: { trackId: "t1", title: "Demo track" } }))}</>);
		expect(screen.getByText("Change the plan")).toBeTruthy();
		expect(screen.getByLabelText("What should change?")).toBeTruthy();
		expect(screen.queryByLabelText("What do you already know?")).toBeNull();
	});
});
