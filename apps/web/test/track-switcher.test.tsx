import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import type { ChatSummary } from "@renfy/core/contract";
import type { CourseSummary } from "@renfy/core/course";
import { ScopeProvider } from "@/components/shell/scope";
import { Sidebar } from "@/components/shell/sidebar";
import { TopBar, TopBarProvider } from "@/components/shell/top-bar";
import { crumbsFor } from "@/components/shell/nav";
import { SCOPE_KEY } from "@/lib/current-track";
import { QueryClientProvider } from "@tanstack/react-query";
import { ApiProvider } from "@renfy/client/react";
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
	nav.pathname = "/tracks";
	window.localStorage.clear();
});
afterEach(cleanup);

const summary = (id: string, title: string, done: number, total: number, unit: "section" | "problem" = "section"): CourseSummary => ({
	id,
	code: id.toUpperCase(),
	title,
	origin: "library",
	done,
	total,
	nextId: null,
	nextTitle: null,
	minutesLeft: 0,
	dueReviews: 0,
	lastActive: null,
	archived: false,
	unit,
});
const two = { active: [summary("os", "Operating systems", 3, 12), summary("lc", "Interview problems", 1, 40, "problem")], archived: [] };
const rows: ChatSummary[] = [
	{ id: "free-1", title: "Why the sky is blue", purpose: "free", agent: "prober", trackId: null, sectionKey: null, updatedAt: "2026-11-11T12:00:00Z" },
	{ id: "os-1", title: "OS 1.1: Processes", purpose: "lesson", agent: "prober", trackId: "os", sectionKey: "1.1", updatedAt: "2026-11-11T11:00:00Z" },
];

function shell(tracks: unknown = two, withSidebar = false) {
	return renderWithApi(
		<TopBarProvider>
			<ScopeProvider>
				{withSidebar ? <Sidebar name="Maya" open={false} onClose={() => {}} /> : null}
				<TopBar name="Maya" onMenu={() => {}} />
			</ScopeProvider>
		</TopBarProvider>,
		(name, o) => {
			if (name === "tracks") return tracks;
			if (name !== "chats") return {};
			return chatsFor(rows, o);
		},
	);
}

const switcher = () => screen.getByRole("button", { name: /Switch track/ });

describe("the track switcher", () => {
	it("names the current track and opens Your tracks with each track's progress", async () => {
		nav.pathname = "/tracks/os/curriculum";
		shell();
		await waitFor(() => expect(switcher().textContent).toBe("Operating systems"));
		expect(switcher().getAttribute("aria-haspopup")).toBe("dialog");
		expect(switcher().getAttribute("aria-expanded")).toBe("false");
		fireEvent.click(switcher());
		expect(switcher().getAttribute("aria-expanded")).toBe("true");
		const panel = screen.getByRole("dialog", { name: "Your tracks" });
		const os = within(panel).getByRole("link", { name: /Operating systems/ });
		expect(os.getAttribute("href")).toBe("/tracks/os");
		expect(os.textContent).toContain("3 of 12 sections");
		// The current one is marked with aria-current and a check, not a coloured bar.
		expect(os.getAttribute("aria-current")).toBe("true");
		expect(os.querySelector("svg.lucide-check")).toBeTruthy();
		const lc = within(panel).getByRole("link", { name: /Interview problems/ });
		expect(lc.textContent).toContain("1 of 40 problems");
		expect(lc.getAttribute("aria-current")).toBeNull();
		expect(within(panel).getByRole("button", { name: /Other topics/ })).toBeTruthy();
		expect(within(panel).getByRole("link", { name: "Browse all tracks" }).getAttribute("href")).toBe("/tracks");
		expect(within(panel).getByRole("link", { name: "Plan a track" }).getAttribute("href")).toBe("/tracks/new");
		expect(panel.textContent).not.toMatch(/→/);
	});

	it("closes on Escape and gives focus back to the button", async () => {
		shell();
		await waitFor(() => expect(switcher().textContent).toBe("Operating systems"));
		fireEvent.click(switcher());
		expect(screen.getByRole("dialog", { name: "Your tracks" })).toBeTruthy();
		fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
		expect(screen.queryByRole("dialog", { name: "Your tracks" })).toBeNull();
		expect(document.activeElement).toBe(switcher());
	});

	it("closes on a click outside", async () => {
		shell();
		await waitFor(() => expect(switcher().textContent).toBe("Operating systems"));
		fireEvent.click(switcher());
		fireEvent.mouseDown(document.body);
		expect(screen.queryByRole("dialog", { name: "Your tracks" })).toBeNull();
	});

	it("closes when focus Tabs out of it", async () => {
		shell();
		await waitFor(() => expect(switcher().textContent).toBe("Operating systems"));
		fireEvent.click(switcher());
		const panel = screen.getByRole("dialog", { name: "Your tracks" });
		const last = within(panel).getByRole("link", { name: "Plan a track" });
		// Moving inside the list keeps it open.
		fireEvent.blur(last, { relatedTarget: within(panel).getByRole("link", { name: "Browse all tracks" }) });
		expect(screen.getByRole("dialog", { name: "Your tracks" })).toBeTruthy();
		// Leaving it for the avatar closes it.
		fireEvent.blur(last, { relatedTarget: screen.getByRole("link", { name: "Your profile" }) });
		expect(screen.queryByRole("dialog", { name: "Your tracks" })).toBeNull();
	});

	it("moves between rows with the arrow keys", async () => {
		shell();
		await waitFor(() => expect(switcher().textContent).toBe("Operating systems"));
		fireEvent.click(switcher());
		const panel = screen.getByRole("dialog", { name: "Your tracks" });
		expect(document.activeElement).toBe(within(panel).getByRole("link", { name: /Operating systems/ }));
		fireEvent.keyDown(document.activeElement!, { key: "ArrowDown" });
		expect(document.activeElement).toBe(within(panel).getByRole("link", { name: /Interview problems/ }));
	});

	it("reads Pick a track with no tracks, and Other topics once it is picked", async () => {
		shell({ active: [], archived: [] }, true);
		await waitFor(() => expect(switcher().textContent).toBe("Pick a track"));
		fireEvent.click(switcher());
		const panel = screen.getByRole("dialog", { name: "Your tracks" });
		expect(within(panel).getByText("You have not added a track yet.")).toBeTruthy();
		fireEvent.click(within(panel).getByRole("button", { name: /Other topics/ }));
		expect(switcher().textContent).toBe("Other topics");
		// It is not remembered: the next page goes back to the track.
		expect(window.localStorage.getItem(SCOPE_KEY)).toBeNull();
	});

	it("keeps the page when Other topics is picked, and scopes the sidebar to free sessions", async () => {
		nav.pathname = "/tracks/os";
		shell(two, true);
		const aside = () => screen.getAllByRole("navigation", { name: "Main" })[0]!.closest("aside")!;
		await within(aside()).findByRole("link", { name: /OS 1.1: Processes/ });
		fireEvent.click(switcher());
		fireEvent.click(within(screen.getByRole("dialog", { name: "Your tracks" })).getByRole("button", { name: /Other topics/ }));
		expect(nav.push).not.toHaveBeenCalled();
		expect(switcher().textContent).toBe("Other topics");
		await within(aside()).findByRole("link", { name: /Why the sky is blue/ });
		expect(within(aside()).queryByRole("link", { name: /OS 1.1: Processes/ })).toBeNull();
		expect(within(aside()).getByRole("link", { name: "Browse all tracks" })).toBeTruthy();
	});

	it("lets an Other topics pick go when the page changes, so a track's page shows its track again", async () => {
		nav.pathname = "/tracks/os";
		const view = shell();
		await waitFor(() => expect(switcher().textContent).toBe("Operating systems"));
		fireEvent.click(switcher());
		fireEvent.click(within(screen.getByRole("dialog", { name: "Your tracks" })).getByRole("button", { name: /Other topics/ }));
		expect(switcher().textContent).toBe("Other topics");
		const again = () => (
			<TopBarProvider>
				<ScopeProvider>
					<TopBar name="Maya" onMenu={() => {}} />
				</ScopeProvider>
			</TopBarProvider>
		);
		const withApi = (ui: React.ReactNode) => (
			<QueryClientProvider client={view.qc}>
				<ApiProvider client={view.client as never}>{ui}</ApiProvider>
			</QueryClientProvider>
		);
		nav.pathname = "/tracks/os/curriculum";
		view.rerender(withApi(again()));
		await waitFor(() => expect(switcher().textContent).toBe("Operating systems"));
		nav.pathname = "/tracks/os";
		view.rerender(withApi(again()));
		await waitFor(() => expect(switcher().textContent).toBe("Operating systems"));
		// Browse all tracks and Plan a track keep the track too: Other topics is never where you are left.
		for (const path of ["/tracks", "/tracks/new"]) {
			nav.pathname = path;
			view.rerender(withApi(again()));
			await waitFor(() => expect(switcher().textContent).toBe("Operating systems"));
		}
	});

	it("makes a picked track current and remembers it", async () => {
		shell();
		await waitFor(() => expect(switcher().textContent).toBe("Operating systems"));
		fireEvent.click(switcher());
		fireEvent.click(within(screen.getByRole("dialog", { name: "Your tracks" })).getByRole("link", { name: /Interview problems/ }));
		expect(screen.queryByRole("dialog", { name: "Your tracks" })).toBeNull();
		expect(window.localStorage.getItem(SCOPE_KEY)).toBe("track:lc");
		expect(switcher().textContent).toBe("Interview problems");
	});

	it("follows the open session's track", async () => {
		nav.pathname = "/chat/os-1";
		shell();
		await waitFor(() => expect(switcher().textContent).toBe("Operating systems"));
		cleanup();
		nav.pathname = "/chat/free-1";
		shell();
		await waitFor(() => expect(switcher().textContent).toBe("Other topics"));
	});
});

describe("the breadcrumb on a track's pages", () => {
	it("reads just the page, since the switcher beside it names the track", () => {
		expect(crumbsFor("/tracks/os", "Operating systems")).toEqual([{ label: "Overview" }]);
		expect(crumbsFor("/tracks/os/curriculum", "Operating systems")).toEqual([{ label: "Curriculum" }]);
		expect(crumbsFor("/tracks/os/library", "Operating systems")).toEqual([{ label: "Library" }]);
		// Planning, importing and curated previews are unchanged.
		expect(crumbsFor("/tracks/new")).toEqual([{ label: "Tracks", href: "/tracks" }, { label: "Plan a track" }]);
		expect(crumbsFor("/tracks/curated/js", "JavaScript")).toEqual([{ label: "Tracks", href: "/tracks" }, { label: "JavaScript" }]);
	});

	it("lists archived tracks in a quiet group after the active ones, and opens one as the current track", async () => {
		const old = { ...summary("ar", "Old networks", 5, 8), archived: true };
		nav.pathname = "/tracks/os";
		shell({ ...two, archived: [old] });
		await waitFor(() => expect(switcher().textContent).toBe("Operating systems"));
		fireEvent.click(switcher());
		const panel = screen.getByRole("dialog", { name: "Your tracks" });
		const group = await within(panel).findByRole("list", { name: "Archived" });
		const link = within(group).getByRole("link", { name: /Old networks/ });
		expect(link.getAttribute("href")).toBe("/tracks/ar");
		expect(link.textContent).toContain("5 of 8 sections");
		expect(link.className).toContain("text-muted-foreground");
		expect(within(group).queryByRole("link", { name: /Operating systems/ })).toBeNull();
		fireEvent.click(link);
		expect(window.localStorage.getItem(SCOPE_KEY)).toBe("track:ar");
		expect(switcher().textContent).toBe("Old networks");
	});

	it("shows no Archived group when there are no archived tracks", async () => {
		shell();
		await waitFor(() => expect(switcher().textContent).toBe("Operating systems"));
		fireEvent.click(switcher());
		expect(screen.queryByText("Archived")).toBeNull();
	});
});
