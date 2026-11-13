import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ChatSummary } from "@renfy/core/contract";
import { keyEventName } from "@renfy/core/keyboard";
import { Sidebar } from "@/components/shell/sidebar";
import { TopBar, TopBarProvider, initialOf } from "@/components/shell/top-bar";
import { renderWithApi } from "./workspace-helpers";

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
});
afterEach(cleanup);

const rows: ChatSummary[] = [{ id: "a", title: "How a transistor works", purpose: "free", agent: "prober", trackId: null, sectionKey: null, updatedAt: "2026-11-11T12:00:00Z" }];

function sidebar() {
	return renderWithApi(<Sidebar name="Maya" open={false} onClose={() => {}} />, (name) => (name === "chats" ? rows : name === "startChat" ? { chatId: "new-1" } : {}));
}

/** The sidebar is shaped like LearnHarness: the logo, search, New session, Tracks and the graph, the sessions, then the footer. */
describe("the sidebar", () => {
	it("lists New session, Tracks and Knowledge graph, and none of the hidden pages", async () => {
		sidebar();
		await screen.findByRole("link", { name: /How a transistor works/ });
		const main = screen.getByRole("navigation", { name: "Main" });
		expect(within(main).getAllByRole("link").map((a) => [a.textContent, a.getAttribute("href")])).toEqual([
			["Tracks", "/tracks"],
			["Knowledge graph", "/graph"],
		]);
		expect(screen.getAllByRole("button", { name: "New session" })).toHaveLength(1);
		for (const name of ["Today", "Notebook", "Recall", "Cards", "Profile", "Progress"]) {
			expect(screen.queryByRole("link", { name })).toBeNull();
		}
		// The footer is unchanged.
		expect(screen.getByRole("link", { name: "Background agents" }).getAttribute("href")).toBe("/background");
		expect(screen.getByRole("link", { name: "Settings" }).getAttribute("href")).toBe("/settings");
		expect(screen.getByRole("button", { name: "Sign out" })).toBeTruthy();
		// The logo goes home, which is Tracks.
		expect(screen.getByRole("link", { name: "Renfy, tracks" }).getAttribute("href")).toBe("/tracks");
	});

	it("puts New session before the menu, as the one primary button", async () => {
		sidebar();
		await screen.findByRole("link", { name: /How a transistor works/ });
		const button = screen.getByRole("button", { name: "New session" });
		const main = screen.getByRole("navigation", { name: "Main" });
		expect(button.compareDocumentPosition(main) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
		expect(button.className).toContain("bg-primary");
	});

	it("starts a free session from New session, the same way the sessions plus did", async () => {
		const { client } = sidebar();
		await screen.findByRole("link", { name: /How a transistor works/ });
		fireEvent.click(screen.getByRole("button", { name: "New session" }));
		const dialog = await screen.findByRole("dialog", { name: "New session" });
		fireEvent.change(within(dialog).getByLabelText("What do you want to work on?"), { target: { value: "Why the sky is blue" } });
		fireEvent.click(within(dialog).getByRole("button", { name: "Start session" }));
		await waitFor(() => expect(nav.push).toHaveBeenCalledWith("/chat/new-1"));
		expect(client.call).toHaveBeenCalledWith("startChat", expect.objectContaining({ body: { purpose: "free", kind: "teach", topic: "Why the sky is blue" } }));
	});

	it("opens one form for the new-session shortcut, though the sidebar is drawn twice", async () => {
		sidebar();
		await screen.findByRole("link", { name: /How a transistor works/ });
		window.dispatchEvent(new Event(keyEventName("new-session")));
		await waitFor(() => expect(screen.getAllByRole("dialog", { name: "New session" })).toHaveLength(1));
	});

	it("keeps the sessions list: search, the Teaching, Practice and All tabs, and the list", async () => {
		sidebar();
		await screen.findByRole("link", { name: /How a transistor works/ });
		const menu = screen.getByRole("navigation", { name: "Main" }).closest("aside")!;
		expect(within(menu).getByPlaceholderText("Search sessions")).toBeTruthy();
		for (const name of ["Teaching", "Practice", "All"]) expect(within(menu).getByRole("button", { name })).toBeTruthy();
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
