import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ChatSummary } from "@renfy/core/contract";
import type { CourseSummary } from "@renfy/core/course";
import { keyEventName } from "@renfy/core/keyboard";
import { ScopeProvider } from "@/components/shell/scope";
import { Sidebar } from "@/components/shell/sidebar";
import { TopBar, TopBarProvider, initialOf } from "@/components/shell/top-bar";
import { SCOPE_KEY } from "@/lib/current-track";
import { chatsFor, renderWithApi } from "./workspace-helpers";

const nav = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), pathname: "/tracks" }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: nav.push, replace: nav.replace }), usePathname: () => nav.pathname }));
vi.mock("next/link", () => ({
	default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
		<a href={href} {...rest}>
			{children}
		</a>
	),
}));
vi.mock("@/lib/auth-client", () => ({ signOut: vi.fn(async () => {}) }));

beforeEach(() => {
	nav.push.mockReset();
	nav.pathname = "/tracks";
	window.localStorage.clear();
});
afterEach(cleanup);

const rows: ChatSummary[] = [
	{ id: "a", title: "How a transistor works", purpose: "free", agent: "prober", trackId: null, sectionKey: null, updatedAt: "2026-11-11T12:00:00Z" },
	{ id: "b", title: "OS 1.1: Processes", purpose: "lesson", agent: "prober", trackId: "os", sectionKey: "1.1", updatedAt: "2026-11-11T11:00:00Z" },
	{ id: "c", title: "LA 1.1: Vectors", purpose: "lesson", agent: "prober", trackId: "la", sectionKey: "1.1", updatedAt: "2026-11-11T10:00:00Z" },
];

const summary = (id: string, title: string, over: Partial<CourseSummary> = {}): CourseSummary => ({
	id,
	code: id.toUpperCase(),
	title,
	origin: "library",
	done: 2,
	total: 10,
	nextId: "1.1",
	nextTitle: "Processes",
	minutesLeft: 100,
	dueReviews: 0,
	lastActive: null,
	archived: false,
	unit: "section",
	...over,
});
const tracks = { active: [summary("os", "Operating systems"), summary("la", "Linear algebra")], archived: [] };

const osView = {
	id: "os",
	title: "Operating systems",
	available: true,
	total: 2,
	done: 0,
	next: { id: "1.1", chapter: 1, chapterTitle: "Virtualization", title: "Processes", isIntro: false, sessions: [], practiceSessions: [] },
	chapters: [],
	materials: [],
};

function sidebar(over: Partial<{ tracks: unknown }> = {}) {
	return renderWithApi(
		<ScopeProvider>
			<Sidebar name="Maya" open={false} onClose={() => {}} />
		</ScopeProvider>,
		(name, o) => (name === "chats" ? chatsFor(rows, o) : name === "tracks" ? (over.tracks ?? tracks) : name === "track" ? osView : name === "startChat" ? { chatId: "new-1" } : {}),
	);
}

const menu = () => screen.getByRole("navigation", { name: "Main" }).closest("aside")!;

/** The sidebar belongs to the current track: the logo, New session, the track's pages, its sessions, then the footer. */
describe("the sidebar", () => {
	it("lists New session and the track's Overview, Curriculum and Library, and none of the hidden pages", async () => {
		nav.pathname = "/tracks/os/curriculum";
		sidebar();
		await within(menu()).findByRole("link", { name: /OS 1.1: Processes/ });
		const main = within(menu()).getByRole("navigation", { name: "Main" });
		expect(within(main).getAllByRole("link").map((a) => [a.textContent, a.getAttribute("href")])).toEqual([
			["Overview", "/tracks/os"],
			["Curriculum", "/tracks/os/curriculum"],
			["Library", "/tracks/os/library"],
		]);
		// Overview is active only on its own path; Curriculum is the page open.
		expect(within(main).getByRole("link", { name: "Curriculum" }).getAttribute("aria-current")).toBe("page");
		expect(within(main).getByRole("link", { name: "Overview" }).getAttribute("aria-current")).toBeNull();
		expect(within(menu()).getAllByRole("button", { name: "New session" })).toHaveLength(1);
		for (const name of ["Today", "Notebook", "Recall", "Cards", "Profile", "Progress", "Tracks"]) {
			expect(screen.queryByRole("link", { name })).toBeNull();
		}
		// The footer: the knowledge graph, Background agents, Settings, then sign out.
		const footer = within(menu()).getAllByRole("link").map((a) => a.getAttribute("href"));
		expect(footer.slice(-3)).toEqual(["/graph", "/background", "/settings"]);
		expect(within(menu()).getByRole("button", { name: "Sign out" })).toBeTruthy();
		// The logo goes home, which is Tracks.
		expect(within(menu()).getByRole("link", { name: "Renfy, tracks" }).getAttribute("href")).toBe("/tracks");
	});

	it("has no Search or jump to button", async () => {
		sidebar();
		await screen.findAllByRole("link", { name: /OS 1.1: Processes/ });
		expect(screen.queryByRole("button", { name: /Search or jump to/ })).toBeNull();
		expect(screen.queryByText("Search or jump to")).toBeNull();
	});

	it("marks Overview only on the track's own page", async () => {
		nav.pathname = "/tracks/os";
		sidebar();
		await within(menu()).findByRole("link", { name: /OS 1.1: Processes/ });
		expect(within(menu()).getByRole("link", { name: "Overview" }).getAttribute("aria-current")).toBe("page");
	});

	it("shows only the current track's sessions", async () => {
		nav.pathname = "/tracks/la/library";
		sidebar();
		await within(menu()).findByRole("link", { name: /LA 1.1: Vectors/ });
		expect(within(menu()).queryByRole("link", { name: /OS 1.1: Processes/ })).toBeNull();
		expect(within(menu()).queryByRole("link", { name: /How a transistor works/ })).toBeNull();
	});

	it("in Free study, shows Browse tracks and only the free sessions", async () => {
		window.localStorage.setItem(SCOPE_KEY, "free");
		nav.pathname = "/graph";
		sidebar();
		await within(menu()).findByRole("link", { name: /How a transistor works/ });
		const main = within(menu()).getByRole("navigation", { name: "Main" });
		expect(within(main).getAllByRole("link").map((a) => [a.textContent, a.getAttribute("href")])).toEqual([["Browse tracks", "/tracks"]]);
		expect(within(menu()).queryByRole("link", { name: /OS 1.1: Processes/ })).toBeNull();
	});

	it("shows every session and Browse tracks with no track at all", async () => {
		sidebar({ tracks: { active: [], archived: [] } });
		await within(menu()).findByRole("link", { name: /How a transistor works/ });
		expect(within(menu()).getByRole("link", { name: /OS 1.1: Processes/ })).toBeTruthy();
		expect(within(menu()).getByRole("link", { name: "Browse tracks" }).getAttribute("href")).toBe("/tracks");
	});

	it("names the track when it has no sessions yet", async () => {
		nav.pathname = "/tracks/new-track";
		sidebar({ tracks: { active: [summary("new-track", "Fresh")], archived: [] } });
		expect(await within(menu()).findByText("No sessions in this track yet.")).toBeTruthy();
	});

	it("puts New session before the menu, as the one primary button", async () => {
		sidebar();
		await within(menu()).findByRole("link", { name: /OS 1.1: Processes/ });
		const button = within(menu()).getByRole("button", { name: "New session" });
		const main = within(menu()).getByRole("navigation", { name: "Main" });
		expect(button.compareDocumentPosition(main) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
		expect(button.className).toContain("bg-primary");
	});

	it("starts a free session from New session in Free study, the same way the sessions plus did", async () => {
		window.localStorage.setItem(SCOPE_KEY, "free");
		const { client } = sidebar();
		await within(menu()).findByRole("link", { name: /How a transistor works/ });
		fireEvent.click(within(menu()).getByRole("button", { name: "New session" }));
		const dialog = await screen.findByRole("dialog", { name: "New session" });
		expect(within(dialog).queryByText("Or study something else")).toBeNull();
		fireEvent.change(within(dialog).getByLabelText("What do you want to work on?"), { target: { value: "Why the sky is blue" } });
		fireEvent.click(within(dialog).getByRole("button", { name: "Start session" }));
		await waitFor(() => expect(nav.push).toHaveBeenCalledWith("/chat/new-1"));
		expect(client.call).toHaveBeenCalledWith("startChat", expect.objectContaining({ body: { purpose: "free", kind: "teach", topic: "Why the sky is blue" } }));
	});

	it("in a track, New session offers the next section first, then the free form", async () => {
		nav.pathname = "/tracks/os";
		const { client } = sidebar();
		await within(menu()).findByRole("link", { name: /OS 1.1: Processes/ });
		fireEvent.click(within(menu()).getByRole("button", { name: "New session" }));
		const dialog = await screen.findByRole("dialog", { name: "New session" });
		const learn = await within(dialog).findByRole("button", { name: "Learn Processes" });
		expect(within(dialog).getByRole("button", { name: "Practice Processes" })).toBeTruthy();
		expect(within(dialog).getByText("Or study something else")).toBeTruthy();
		expect(within(dialog).getByText(/A free session goes under Free study/)).toBeTruthy();
		expect(within(dialog).getByLabelText("What do you want to work on?")).toBeTruthy();
		// Once the track has loaded, its first button takes focus.
		await waitFor(() => expect(document.activeElement).toBe(learn));
		// Long section titles wrap inside the dialog instead of running past it on a phone.
		expect(learn.className).toContain("whitespace-normal");
		expect(learn.className).not.toContain("whitespace-nowrap");
		fireEvent.click(learn);
		await waitFor(() => expect(nav.push).toHaveBeenCalledWith("/chat/new-1"));
		expect(client.call).toHaveBeenCalledWith("startChat", expect.objectContaining({ body: { purpose: "lesson", trackId: "os", sectionKey: "1.1" } }));
		// The dialog closes as the session opens.
		expect(screen.queryByRole("dialog", { name: "New session" })).toBeNull();
	});

	it("closes New session when it continues a lesson already open on the track's next section", async () => {
		nav.pathname = "/tracks/os";
		const started = { ...osView, next: { ...osView.next, sessions: [{ id: "lesson-9", title: "OS 1.1: Processes", updatedAt: "2026-11-11T11:00:00Z" }] } };
		renderWithApi(
			<ScopeProvider>
				<Sidebar name="Maya" open={false} onClose={() => {}} />
			</ScopeProvider>,
			(name, o) => (name === "chats" ? chatsFor(rows, o) : name === "tracks" ? tracks : name === "track" ? started : {}),
		);
		await within(menu()).findByRole("link", { name: /OS 1.1: Processes/ });
		fireEvent.click(within(menu()).getByRole("button", { name: "New session" }));
		const dialog = await screen.findByRole("dialog", { name: "New session" });
		fireEvent.click(await within(dialog).findByRole("button", { name: "Continue learning Processes" }));
		expect(nav.push).toHaveBeenCalledWith("/chat/lesson-9");
		expect(screen.queryByRole("dialog", { name: "New session" })).toBeNull();
	});

	it("starts a practice session on the track's next section from New session", async () => {
		nav.pathname = "/tracks/os";
		const { client } = sidebar();
		await within(menu()).findByRole("link", { name: /OS 1.1: Processes/ });
		fireEvent.click(within(menu()).getByRole("button", { name: "New session" }));
		const dialog = await screen.findByRole("dialog", { name: "New session" });
		fireEvent.click(await within(dialog).findByRole("button", { name: "Practice Processes" }));
		await waitFor(() => expect(client.call).toHaveBeenCalledWith("startChat", expect.objectContaining({ body: { purpose: "workout", trackId: "os", sectionKey: "1.1" } })));
		await waitFor(() => expect(nav.push).toHaveBeenCalledWith("/chat/new-1"));
		expect(screen.queryByRole("dialog", { name: "New session" })).toBeNull();
	});

	it("opens one form for the new-session shortcut, though the sidebar is drawn twice", async () => {
		sidebar();
		await within(menu()).findByRole("link", { name: /OS 1.1: Processes/ });
		window.dispatchEvent(new Event(keyEventName("new-session")));
		await waitFor(() => expect(screen.getAllByRole("dialog", { name: "New session" })).toHaveLength(1));
	});

	it("keeps the sessions list: search, the Teaching, Practice and All tabs, and the list", async () => {
		sidebar();
		await within(menu()).findByRole("link", { name: /OS 1.1: Processes/ });
		expect(within(menu()).getByPlaceholderText("Search sessions")).toBeTruthy();
		for (const name of ["Teaching", "Practice", "All"]) expect(within(menu()).getByRole("button", { name })).toBeTruthy();
	});
});

describe("the top bar", () => {
	function bar(name: string) {
		return render(
			<TopBarProvider>
				<TopBar name={name} onMenu={() => {}} />
			</TopBarProvider>,
		);
	}

	it("has a round avatar with the learner's initial that opens the profile", () => {
		bar("maya");
		const avatar = screen.getByRole("link", { name: "Your profile" });
		expect(avatar.getAttribute("href")).toBe("/profile");
		expect(avatar.textContent).toBe("M");
		const circle = avatar.firstElementChild as HTMLElement;
		expect(circle.className).toContain("size-8");
		expect(circle.className).toContain("rounded-full");
		expect(circle.className).toContain("bg-brand-soft");
		expect(circle.className).toContain("text-primary");
		expect(circle.className).toContain("border-border");
		expect(avatar.getAttribute("aria-current")).toBeNull();
	});

	it("marks the avatar as the current page on the profile", () => {
		nav.pathname = "/profile";
		bar("Maya");
		expect(screen.getByRole("link", { name: "Your profile" }).getAttribute("aria-current")).toBe("page");
	});

	it("takes the first letter of the name, and copes with no name", () => {
		expect(initialOf("  ada lovelace")).toBe("A");
		expect(initialOf("élodie")).toBe("É");
		expect(initialOf("")).toBe("·");
	});
});
