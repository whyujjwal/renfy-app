import { LIBRARY_ID } from "./ids";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { ApiError } from "@renfy/client";
import { libraryTrackViewOf, type LibraryEntry, type LibraryTrackView } from "@renfy/core/course-library";
import { parseCourseDefinition } from "@renfy/core/course";
import { CuratedBody, CuratedTrackPage, splitSummary } from "@/components/tracks/curated-page";
import { TracksBody } from "@/components/tracks/tracks-page";
import { WelcomePanel } from "@/components/welcome";
import { crumbsFor } from "@/components/shell/nav";
import { TopBarProvider } from "@/components/shell/top-bar";
import { renderWithApi } from "./workspace-helpers";

const nav = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: nav.push, replace: vi.fn() }), usePathname: () => "/tracks/curated/js" }));
vi.mock("next/link", () => ({
	default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
		<a href={href} {...rest}>
			{children}
		</a>
	),
}));

afterEach(() => {
	cleanup();
	nav.push.mockClear();
});

const def = parseCourseDefinition({
	id: LIBRARY_ID,
	code: "JS",
	title: "JavaScript from the ground up",
	url: "https://example.org/js",
	summary: "Write real programs.",
	origin: "library",
	level: "intermediate",
	area: "programming",
	prerequisites: "You have written a little code.",
	materials: [
		{ id: "b", title: "Eloquent JavaScript", author: "Marijn Haverbeke", url: "https://example.org/ejs", kind: "book", free: true, why: "Clear and free." },
		{ id: "x", title: "Odd source", url: "https://example.org/odd", kind: "video", free: false, why: "Not a web link." },
	],
	sections: [
		{ id: "1", chapter: 1, chapterTitle: "Values", title: "Values", isIntro: true, words: 400, minutes: 10, url: "https://example.org/js/1" },
		{ id: "1.1", chapter: 1, chapterTitle: "Values", title: "Numbers", isIntro: false, words: 800, minutes: 90, where: "Chapter 1, part 2", url: "https://example.org/js/1.1" },
		{ id: "2.1", chapter: 2, chapterTitle: "Functions", title: "Closures", isIntro: false, words: 800, minutes: 25, url: "https://example.org/js/2.1" },
	],
});
const made = libraryTrackViewOf(def);
// The parser only lets web links through; a view from elsewhere could carry any link, and the page must not render it.
const view: LibraryTrackView = {
	...made,
	materials: made.materials.map((m) => (m.id === "x" ? { ...m, url: "javascript:alert(1)" } : m)),
	chapters: made.chapters.map((c) => ({ ...c, sections: c.sections.map((s) => (s.id === "2.1" ? { ...s, url: "javascript:alert(2)" } : s)) })),
};

function body(over: Partial<React.ComponentProps<typeof CuratedBody>> = {}) {
	return <CuratedBody view={view} copyId={null} adding={false} error={null} notice={null} onAdd={() => {}} {...over} />;
}

/** The value beside a label in the facts table. */
function fact(label: string): HTMLElement {
	const term = screen.getAllByRole("term").find((t) => t.textContent === label);
	if (!term?.nextElementSibling) throw new Error(`no fact called ${label}`);
	return term.nextElementSibling as HTMLElement;
}

describe("splitSummary", () => {
	it("puts the first sentence in the stage and the rest under the facts", () => {
		expect(splitSummary("For people who code. You will be able to build things. And more.")).toEqual({ lead: "For people who code.", rest: "You will be able to build things. And more." });
		expect(splitSummary("Write real programs.")).toEqual({ lead: "Write real programs.", rest: "" });
		// A full stop inside a name or a number is not the end of a sentence.
		expect(splitSummary("The open book from d2l.ai: ideas, maths and code. You will build models.")).toEqual({ lead: "The open book from d2l.ai: ideas, maths and code.", rest: "You will build models." });
		expect(splitSummary("Read MIT 6.5840 papers.")).toEqual({ lead: "Read MIT 6.5840 papers.", rest: "" });
		expect(splitSummary("")).toEqual({ lead: "", rest: "" });
	});
});

describe("CuratedBody", () => {
	it("heads the page with the track and one sentence, then the cover beside a table of facts", () => {
		const { container } = render(body());
		expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("JavaScript from the ground up");
		expect(screen.getByText("Write real programs.")).toBeTruthy();
		expect(container.querySelectorAll(".rf-grain svg")).toHaveLength(1);
		expect(fact("Level").textContent).toBe("Intermediate");
		expect(fact("Subject").textContent).toBe("Programming");
		expect(fact("Sections").textContent).toBe("3");
		expect(fact("Length").textContent).toBe("about 2 hours");
		expect(fact("Know first").textContent).toBe("You have written a little code.");
		expect(screen.getByRole("link", { name: "Back to tracks" }).getAttribute("href")).toBe("/tracks");
	});

	it("names the source with its link, and the rest of the summary under the facts", () => {
		const two = { ...view, entry: { ...view.entry, summary: "For people who want to code. You will write real programs." } };
		render(body({ view: two }));
		expect(screen.getByText("For people who want to code.")).toBeTruthy();
		expect(screen.getByText("You will write real programs.")).toBeTruthy();
		const source = within(fact("Source")).getByRole("link", { name: /Eloquent JavaScript/ });
		expect(source.getAttribute("href")).toBe("https://example.org/ejs");
		expect(source.getAttribute("target")).toBe("_blank");
		expect(source.getAttribute("rel")).toBe("noopener noreferrer");
		expect(fact("Source").textContent).toContain("and 1 more, listed below");
		// With several sources, why each one is in the Built on list.
		expect(within(fact("Source")).queryByText("Clear and free.")).toBeNull();
		expect(within(screen.getByRole("region", { name: "Built on" })).getByText("Clear and free.")).toBeTruthy();
	});

	it("puts a single source's details in the facts and leaves out the Built on list", () => {
		const one = { ...view, materials: view.materials.slice(0, 1) };
		render(body({ view: one }));
		expect(fact("Source").textContent).toContain("Book, Marijn Haverbeke, free");
		// Why this source, which the Built on list showed before.
		expect(within(fact("Source")).getByText("Clear and free.")).toBeTruthy();
		expect(fact("Source").textContent).not.toContain("more");
		expect(screen.queryByRole("region", { name: "Built on" })).toBeNull();
		expect(screen.getByRole("region", { name: "What you will study" })).toBeTruthy();
	});

	it("leaves out the facts a track does not have", () => {
		const bare = { ...view, entry: { ...view.entry, level: undefined, area: undefined, prerequisites: undefined }, materials: [] };
		render(body({ view: bare }));
		expect(screen.getAllByRole("term").map((t) => t.textContent)).toEqual(["Sections", "Length"]);
	});

	it("adds the track, and says Adding while it works", () => {
		const onAdd = vi.fn();
		const { rerender } = render(body({ onAdd }));
		fireEvent.click(screen.getByRole("button", { name: "Add to my tracks" }));
		expect(onAdd).toHaveBeenCalled();
		rerender(body({ adding: true }));
		expect((screen.getByRole("button", { name: "Adding" }) as HTMLButtonElement).disabled).toBe(true);
	});

	it("offers the learner's copy instead of adding another", () => {
		render(body({ copyId: `${LIBRARY_ID}-4k2x` }));
		expect(screen.queryByRole("button", { name: "Add to my tracks" })).toBeNull();
		expect(screen.getByRole("link", { name: "Open your copy" }).getAttribute("href")).toBe(`/tracks/${LIBRARY_ID}-4k2x`);
	});

	it("shows what it is built on, with web links that open in a new tab", () => {
		render(body());
		const built = screen.getByRole("region", { name: "Built on" });
		const link = within(built).getByRole("link", { name: /Eloquent JavaScript/ });
		expect(link.getAttribute("href")).toBe("https://example.org/ejs");
		expect(link.getAttribute("target")).toBe("_blank");
		expect(link.getAttribute("rel")).toBe("noopener noreferrer");
		expect(within(built).getByText("Book, Marijn Haverbeke, free")).toBeTruthy();
		expect(within(built).getByText("Clear and free.")).toBeTruthy();
		// A link that is not http or https is text, not a link.
		expect(within(built).getByText("Odd source")).toBeTruthy();
		expect(within(built).getByText("Video series, may cost money")).toBeTruthy();
		expect(within(built).queryByRole("link", { name: /Odd source/ })).toBeNull();
	});

	it("lists chapters that open and close, the first open", () => {
		render(body());
		const study = screen.getByRole("region", { name: "What you will study" });
		const first = within(study).getByRole("button", { name: /Values/ });
		const second = within(study).getByRole("button", { name: /Functions/ });
		expect(first.getAttribute("aria-expanded")).toBe("true");
		expect(second.getAttribute("aria-expanded")).toBe("false");
		expect(first.textContent).toContain("2 sections");
		expect(within(study).getByText("Numbers")).toBeTruthy();
		expect(within(study).getByText("1 hour 30 min")).toBeTruthy();
		expect(within(study).getByText("Chapter 1, part 2")).toBeTruthy();
		expect(within(study).queryByText("Closures")).toBeNull();
		fireEvent.click(second);
		expect(second.getAttribute("aria-expanded")).toBe("true");
		expect(within(study).getByText("Closures")).toBeTruthy();
		fireEvent.click(first);
		expect(within(study).queryByText("Numbers")).toBeNull();
	});

	it("gives each section an Open link in a new tab, only when its link is a web link", () => {
		render(body());
		const open = screen.getByRole("link", { name: /Open material: Numbers/ });
		expect(open.getAttribute("href")).toBe("https://example.org/js/1.1");
		expect(open.getAttribute("target")).toBe("_blank");
		expect(open.getAttribute("rel")).toBe("noopener noreferrer");
		fireEvent.click(screen.getByRole("button", { name: /Functions/ }));
		expect(screen.queryByRole("link", { name: /Closures/ })).toBeNull();
	});

	it("shows problems with their difficulty", () => {
		const practice = libraryTrackViewOf(
			parseCourseDefinition({
				...def,
				id: "dsa",
				sections: [{ id: "1.1", chapter: 1, chapterTitle: "Arrays", title: "Two Sum", isIntro: false, words: 0, minutes: 20, kind: "problem", difficulty: "easy", url: "https://example.org/p" }],
			}),
		);
		render(body({ view: practice }));
		expect(screen.getByText("Easy")).toBeTruthy();
		expect(fact("Problems").textContent).toBe("1");
		expect(fact("Length").textContent).toBe("about 1 hour");
		expect(screen.getByRole("link", { name: /Open problem: Two Sum/ })).toBeTruthy();
	});

	it("shows an error line or the calm notice when adding fails", () => {
		const { rerender } = render(body({ error: "That track was not added. Try again." }));
		expect(screen.getByRole("alert").textContent).toBe("That track was not added. Try again.");
		rerender(body({ notice: { title: "Tutoring is paused for today", body: "You have used today's tutoring.", ask: null } as never }));
		expect(screen.getByRole("status").textContent).toContain("Tutoring is paused for today");
	});
});

describe("CuratedTrackPage", () => {
	const lists = { active: [], archived: [] };
	const handler = (extra: Record<string, unknown> = {}) => (name: string) => {
		if (name === "libraryTrack") return view;
		if (name === "tracks") return lists;
		if (name === "addTrack") return { trackId: `${LIBRARY_ID}-9x9x` };
		return extra[name];
	};

	it("shows a loading state, then the track, and names the tab", async () => {
		renderWithApi(<TopBarProvider><CuratedTrackPage id={LIBRARY_ID} /></TopBarProvider>, handler());
		expect(screen.getByRole("status", { name: "Loading the track" })).toBeTruthy();
		await screen.findByRole("heading", { level: 1, name: "JavaScript from the ground up" });
		await waitFor(() => expect(document.title).toContain("JavaScript from the ground up"));
	});

	it("adds the track and opens the learner's new one", async () => {
		const { client } = renderWithApi(<TopBarProvider><CuratedTrackPage id={LIBRARY_ID} /></TopBarProvider>, handler());
		const add = await screen.findByRole("button", { name: "Add to my tracks" });
		await waitFor(() => expect((add as HTMLButtonElement).disabled).toBe(false));
		fireEvent.click(add);
		await waitFor(() => expect(nav.push).toHaveBeenCalledWith(`/tracks/${LIBRARY_ID}-9x9x`));
		expect(client.call).toHaveBeenCalledWith("addTrack", expect.objectContaining({ body: { libraryId: LIBRARY_ID } }));
	});

	it("offers Open your copy when the learner already has one, archived or not", async () => {
		renderWithApi(<TopBarProvider><CuratedTrackPage id={LIBRARY_ID} /></TopBarProvider>, (name) => (name === "tracks" ? { active: [], archived: [{ id: `${LIBRARY_ID}-ab12`, origin: "library" }] } : name === "libraryTrack" ? view : undefined));
		const link = await screen.findByRole("link", { name: "Open your copy" });
		expect(link.getAttribute("href")).toBe(`/tracks/${LIBRARY_ID}-ab12`);
	});

	it("says so, with a way back, when the track is not on the shelf", async () => {
		renderWithApi(<TopBarProvider><CuratedTrackPage id="nope" /></TopBarProvider>, (name) => {
			if (name === "libraryTrack") throw new ApiError("That track is not in the library", 404);
			return lists;
		});
		await screen.findByText("That track was not found");
		expect(screen.getByRole("link", { name: "Back to tracks" }).getAttribute("href")).toBe("/tracks");
	});

	it("offers Try again when it did not load", async () => {
		let fail = true;
		renderWithApi(<TopBarProvider><CuratedTrackPage id={LIBRARY_ID} /></TopBarProvider>, (name) => {
			if (name === "libraryTrack") {
				if (fail) throw new ApiError("Request failed (500)", 500);
				return view;
			}
			return lists;
		});
		await screen.findByText("The track did not load");
		fail = false;
		fireEvent.click(screen.getByRole("button", { name: "Try again" }));
		await screen.findByRole("heading", { level: 1, name: "JavaScript from the ground up" });
	});

	it("keeps the learner here with a plain line when adding fails", async () => {
		renderWithApi(<TopBarProvider><CuratedTrackPage id={LIBRARY_ID} /></TopBarProvider>, (name) => {
			if (name === "addTrack") throw new ApiError("Request failed (500)", 500);
			return handler()(name);
		});
		const add = await screen.findByRole("button", { name: "Add to my tracks" });
		await waitFor(() => expect((add as HTMLButtonElement).disabled).toBe(false));
		fireEvent.click(add);
		await screen.findByText("That track was not added. Try again.");
		expect(nav.push).not.toHaveBeenCalled();
		expect((screen.getByRole("button", { name: "Add to my tracks" }) as HTMLButtonElement).disabled).toBe(false);
	});
});

describe("the track's name in the breadcrumb", () => {
	it("is the title, under Tracks", () => {
		expect(crumbsFor("/tracks/curated/js", "JavaScript")).toEqual([{ label: "Tracks", href: "/tracks" }, { label: "JavaScript" }]);
	});
});

describe("ways in", () => {
	const entry: LibraryEntry = view.entry;

	it("keeps a second click on Add from opening the preview while the track is being added", () => {
		const onAdd = vi.fn();
		render(<TracksBody active={[]} archived={[]} library={[entry]} busyId={`library:${LIBRARY_ID}`} error={null} onAdd={onAdd} onRestore={() => {}} />);
		const add = screen.getByRole("button", { name: `Add ${entry.title}` }) as HTMLButtonElement;
		expect(add.disabled).toBe(true);
		expect(add.textContent).toBe("Adding");
		// A disabled button lets clicks through to the card's link under it; this one keeps them.
		expect(add.className).toContain("disabled:pointer-events-auto");
		expect(add.className).not.toContain("disabled:pointer-events-none");
		fireEvent.click(add);
		expect(onAdd).not.toHaveBeenCalled();
		// And should a click reach the card's link while adding, it goes nowhere.
		const link = screen.getByRole("link", { name: entry.title });
		expect(fireEvent.click(link)).toBe(false);
		expect(nav.push).not.toHaveBeenCalled();
	});
	it("opens the page from the card on the Tracks page, while Add still adds", () => {
		const onAdd = vi.fn();
		render(<TracksBody active={[]} archived={[]} library={[entry]} busyId={null} error={null} onAdd={onAdd} onRestore={() => {}} />);
		const link = screen.getByRole("link", { name: "JavaScript from the ground up" });
		expect(link.getAttribute("href")).toBe(`/tracks/curated/${LIBRARY_ID}`);
		const add = screen.getByRole("button", { name: `Add ${entry.title}` });
		expect(link.contains(add)).toBe(false);
		fireEvent.click(add);
		expect(onAdd).toHaveBeenCalledWith(LIBRARY_ID);
	});

	it("shows the contents in a dialog from the welcome picker, without choosing the track", async () => {
		const onPick = vi.fn();
		const props = { step: 2 as const, name: "", onName: () => {}, shelf: [entry], pickedId: null, onPick, minutes: 30, onMinutes: () => {}, busy: false, error: null, canGoBack: true, onBack: () => {}, onNext: () => {}, onFinish: () => {} };
		renderWithApi(<WelcomePanel {...props} />, (name) => (name === "libraryTrack" ? view : undefined));
		const see = screen.getByRole("button", { name: `See what is in ${entry.title}` });
		expect(screen.getByTestId(`shelf-${LIBRARY_ID}`).contains(see)).toBe(false);
		fireEvent.click(see);
		const dialog = await screen.findByRole("dialog");
		await within(dialog).findByRole("region", { name: "Built on" });
		expect(within(dialog).getByRole("region", { name: "What you will study" })).toBeTruthy();
		expect(onPick).not.toHaveBeenCalled();
		fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
		expect(screen.queryByRole("dialog")).toBeNull();
	});
});
