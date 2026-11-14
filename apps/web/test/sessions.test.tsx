import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiProvider } from "@renfy/client/react";
import { ApiError } from "@renfy/client";
import type { ChatSummary } from "@renfy/core/contract";
import { NewSession, SessionsList, SessionsPanel } from "@/components/sessions/sessions-view";
import type { Scope } from "@/lib/current-track";
import { navFor } from "@/components/shell/nav";

const nav = vi.hoisted(() => ({ push: vi.fn(), pathname: "/today" }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: nav.push, replace: vi.fn() }), usePathname: () => nav.pathname }));
vi.mock("next/link", () => ({
	default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
		<a href={href} {...rest}>
			{children}
		</a>
	),
}));

beforeEach(() => {
	nav.push.mockReset();
	nav.pathname = "/today";
});
afterEach(cleanup);

const NOW = new Date("2026-11-12T12:00:00Z");
const chat = (over: Partial<ChatSummary> & Pick<ChatSummary, "id" | "title">): ChatSummary => ({
	purpose: "free",
	agent: "prober",
	trackId: null,
	sectionKey: null,
	updatedAt: "2026-11-11T12:00:00Z",
	...over,
});

const rows = [
	chat({ id: "a", title: "How a transistor works" }),
	chat({ id: "b", title: "Practice: Bayes rule", agent: "practitioner", updatedAt: "2026-11-12T09:00:00Z" }),
	chat({ id: "c", title: "TT 1.1: First", purpose: "lesson", agent: "teacher", trackId: "tt", sectionKey: "1.1", updatedAt: "2026-11-05T12:00:00Z" }),
];

describe("the menu", () => {
	it("is the track's Overview, Curriculum and Library, or Browse all tracks: sessions are a block in the sidebar, not a page of their own", () => {
		expect(navFor({ kind: "track", id: "t1" }).map((n) => n.label)).toEqual(["Overview", "Curriculum", "Library"]);
		expect(navFor({ kind: "free" }).map((n) => n.label)).toEqual(["Browse all tracks"]);
		expect(navFor({ kind: "none" }).map((n) => n.label)).toEqual(["Browse all tracks"]);
	});
});

describe("starting a session", () => {
	const form = (over: Partial<React.ComponentProps<typeof NewSession>> = {}) => {
		const onStart = vi.fn();
		render(<NewSession onStart={onStart} busy={false} error={null} {...over} />);
		return onStart;
	};
	const type = (text: string) => fireEvent.change(screen.getByLabelText("What do you want to work on?"), { target: { value: text } });
	const start = () => fireEvent.click(screen.getByRole("button", { name: "Start session" }));

	it("teaches by default, with what the learner wrote", () => {
		const onStart = form();
		type("  Why the sky is blue ");
		start();
		expect(onStart).toHaveBeenCalledWith("teach", "Why the sky is blue");
	});

	it("sets problems when the learner picks practice", () => {
		const onStart = form();
		fireEvent.click(screen.getByLabelText("Practice"));
		type("Bayes rule");
		start();
		expect(onStart).toHaveBeenCalledWith("practice", "Bayes rule");
	});

	it("says Practice, never Practise, and offers Start from my graph when the page gives it", () => {
		const onGraph = vi.fn();
		form({ onGraph });
		expect(screen.getByLabelText("Practice")).toBeTruthy();
		expect(document.body.textContent).not.toMatch(/Practis/);
		fireEvent.click(screen.getByRole("button", { name: "Start from my graph" }));
		expect(onGraph).toHaveBeenCalled();
	});

	it("asks for a topic before sending anything, and clears the ask once there is one", () => {
		const onStart = form();
		start();
		expect(screen.getByRole("alert").textContent).toBe("Say what you want to work on.");
		type("   ");
		start();
		expect(onStart).not.toHaveBeenCalled();
		type("Entropy");
		expect(screen.queryByRole("alert")).toBeNull();
	});

	it("holds the button while it starts, so a double click starts one session", () => {
		const onStart = form({ busy: true });
		type("Entropy");
		const button = screen.getByRole("button", { name: "Starting" }) as HTMLButtonElement;
		expect(button.disabled).toBe(true);
		fireEvent.click(button);
		expect(onStart).not.toHaveBeenCalled();
	});

	it("shows the calm notice, not an error, when the tutoring is used up", () => {
		form({ error: { message: "x", notice: { title: "You've used this month's tutoring", body: "It comes back on 12 December.", ask: "" } } });
		expect(screen.getByRole("status").textContent).toContain("You've used this month's tutoring");
		expect(screen.queryByRole("alert")).toBeNull();
	});

	it("says what went wrong in one plain line", () => {
		form({ error: { message: "That did not start. Try again in a moment.", notice: null } });
		expect(screen.getByRole("alert").textContent).toBe("That did not start. Try again in a moment.");
	});
});

describe("the sessions block", () => {
	const list = (over: Partial<React.ComponentProps<typeof SessionsList>> = {}) => {
		const props = { sessions: rows, filter: "all" as const, onFilter: vi.fn(), query: "", onQuery: vi.fn(), activeId: null, now: NOW, onNew: vi.fn(), onRename: vi.fn(), onDelete: vi.fn(), ...over };
		render(<SessionsList {...props} />);
		return props;
	};

	it("has a heading and a plus that starts a new session", () => {
		const { onNew } = list();
		expect(screen.getByRole("heading", { name: "Sessions" })).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "New session" }));
		expect(onNew).toHaveBeenCalledOnce();
	});

	it("lists each session linked to its chat, with how long ago it was", () => {
		list();
		const items = screen.getAllByRole("listitem");
		expect(items).toHaveLength(3);
		expect(within(items[0]!).getByRole("link", { name: /How a transistor works/ }).getAttribute("href")).toBe("/chat/a");
		expect(items[0]!.textContent).toContain("1d ago");
		expect(items[1]!.textContent).toContain("3h ago");
		expect(items[2]!.textContent).toContain("1w ago");
	});

	it("marks the session that is open", () => {
		list({ activeId: "b" });
		const open = screen.getAllByRole("link").filter((a) => a.getAttribute("aria-current") === "page");
		expect(open).toHaveLength(1);
		expect(open[0]!.getAttribute("href")).toBe("/chat/b");
	});

	it("has Teaching, Practice and All tabs, with the current one pressed", () => {
		const { onFilter } = list({ filter: "practice" });
		const tabs = within(screen.getByRole("group", { name: "Show" }));
		expect(tabs.getAllByRole("button").map((b) => b.textContent)).toEqual(["Teaching", "Practice", "All"]);
		expect(tabs.getByRole("button", { name: "Practice" }).getAttribute("aria-pressed")).toBe("true");
		expect(tabs.getByRole("button", { name: "All" }).getAttribute("aria-pressed")).toBe("false");
		fireEvent.click(tabs.getByRole("button", { name: "Teaching" }));
		expect(onFilter).toHaveBeenCalledWith("teaching");
	});

	it("shows only what the tab asks for", () => {
		list({ filter: "teaching" });
		expect(screen.getAllByRole("listitem").map((li) => li.textContent)).toEqual([expect.stringContaining("How a transistor works"), expect.stringContaining("TT 1.1: First")]);
		cleanup();
		list({ filter: "practice" });
		expect(screen.getAllByRole("listitem")).toHaveLength(1);
		expect(screen.getByRole("link", { name: /Bayes rule/ })).toBeTruthy();
	});

	it("says what is missing: nothing yet, nothing on this tab, or nothing that matches", () => {
		list({ sessions: [] });
		expect(screen.getByText("No sessions yet. Press + to start one.")).toBeTruthy();
		cleanup();
		list({ sessions: [rows[0]!], filter: "practice" });
		expect(screen.getByText("No practice sessions yet.")).toBeTruthy();
		cleanup();
		list({ sessions: [], query: "zebra" });
		expect(screen.getByText("No sessions match.")).toBeTruthy();
		expect(screen.queryByText(/Press \+/)).toBeNull();
	});

	it("passes what is typed in the search box on", () => {
		const { onQuery } = list();
		fireEvent.change(screen.getByLabelText("Search sessions"), { target: { value: "bayes" } });
		expect(onQuery).toHaveBeenCalledWith("bayes");
	});

	it("renames in place: the current title is there to edit, Save sends the trimmed new one", () => {
		const { onRename } = list();
		fireEvent.click(screen.getByRole("button", { name: "Rename How a transistor works" }));
		const field = screen.getByLabelText("Session name") as HTMLInputElement;
		expect(field.value).toBe("How a transistor works");
		fireEvent.change(field, { target: { value: "  Transistors  " } });
		fireEvent.click(screen.getByRole("button", { name: "Save" }));
		expect(onRename).toHaveBeenCalledWith("a", "Transistors");
		expect(screen.queryByLabelText("Session name")).toBeNull();
	});

	it("keeps the old name on Escape, and will not save an empty one", () => {
		const { onRename } = list();
		fireEvent.click(screen.getByRole("button", { name: "Rename How a transistor works" }));
		fireEvent.change(screen.getByLabelText("Session name"), { target: { value: "   " } });
		fireEvent.click(screen.getByRole("button", { name: "Save" }));
		expect(screen.getByRole("alert").textContent).toBe("Give it a name.");
		expect(onRename).not.toHaveBeenCalled();
		fireEvent.keyDown(screen.getByLabelText("Session name"), { key: "Escape" });
		expect(screen.queryByLabelText("Session name")).toBeNull();
		expect(screen.getByRole("link", { name: /How a transistor works/ })).toBeTruthy();
	});

	it("asks before deleting, and deletes only on the confirm", () => {
		const { onDelete } = list();
		fireEvent.click(screen.getByRole("button", { name: "Delete Practice: Bayes rule" }));
		const dialog = screen.getByRole("dialog");
		expect(dialog.textContent).toContain("Practice: Bayes rule");
		fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
		expect(onDelete).not.toHaveBeenCalled();
		fireEvent.click(screen.getByRole("button", { name: "Delete Practice: Bayes rule" }));
		fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete session" }));
		expect(onDelete).toHaveBeenCalledWith("b");
	});

	it("can be on the page twice (the menu and the drawer) without two controls sharing an id", () => {
		render(
			<>
				<SessionsList sessions={rows} filter="all" onFilter={() => {}} query="" onQuery={() => {}} activeId={null} now={NOW} onNew={() => {}} onRename={() => {}} onDelete={() => {}} />
				<SessionsList sessions={rows} filter="all" onFilter={() => {}} query="" onQuery={() => {}} activeId={null} now={NOW} onNew={() => {}} onRename={() => {}} onDelete={() => {}} />
			</>,
		);
		const ids = [...document.querySelectorAll("[id]")].map((e) => e.id);
		expect(new Set(ids).size).toBe(ids.length);
	});
});

describe("the sidebar's sessions, with the server", () => {
	function panel(call: (name: string, o?: Record<string, unknown>) => unknown, scope?: Scope) {
		const client = { call: vi.fn(async (name: string, o?: Record<string, unknown>) => call(name, o)), streamTurn: vi.fn(), options: {} };
		render(
			<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
				<ApiProvider client={client as never}>
					<SessionsPanel {...(scope ? { scope } : {})} />
				</ApiProvider>
			</QueryClientProvider>,
		);
		return client;
	}

	it("opens the new-session form from the plus, starts a practice session and goes to it", async () => {
		const client = panel((name) => (name === "chats" ? rows : name === "startChat" ? { chatId: "new-1" } : { ok: true }));
		await screen.findByRole("link", { name: /How a transistor works/ });
		fireEvent.click(screen.getByRole("button", { name: "New session" }));
		const dialog = screen.getByRole("dialog");
		expect(within(dialog).getAllByRole("heading", { name: "New session" })).toHaveLength(1);
		fireEvent.click(within(dialog).getByLabelText("Practice"));
		fireEvent.change(within(dialog).getByLabelText("What do you want to work on?"), { target: { value: "Bayes rule" } });
		fireEvent.click(within(dialog).getByRole("button", { name: "Start session" }));
		await waitFor(() => expect(nav.push).toHaveBeenCalledWith("/chat/new-1"));
		expect(client.call).toHaveBeenCalledWith("startChat", expect.objectContaining({ body: { purpose: "free", kind: "practice", topic: "Bayes rule" } }));
		await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
	});

	it("keeps the form open with the calm notice when the budget is used", async () => {
		const notice = { title: "You've used this month's tutoring", body: "It comes back on 12 December.", ask: "" };
		panel((name) => {
			if (name === "chats") return rows;
			throw new ApiError("budget", 402, "budget_used", notice);
		});
		await screen.findByRole("link", { name: /How a transistor works/ });
		fireEvent.click(screen.getByRole("button", { name: "New session" }));
		const dialog = screen.getByRole("dialog");
		fireEvent.change(within(dialog).getByLabelText("What do you want to work on?"), { target: { value: "Entropy" } });
		fireEvent.click(within(dialog).getByRole("button", { name: "Start session" }));
		expect((await within(dialog).findByRole("status")).textContent).toContain("You've used this month's tutoring");
		expect(nav.push).not.toHaveBeenCalled();
	});

	it("filters by tab without asking the server again, and marks the open chat", async () => {
		nav.pathname = "/chat/b";
		const client = panel(() => rows);
		await screen.findByRole("link", { name: /How a transistor works/ });
		const reads = client.call.mock.calls.length;
		fireEvent.click(screen.getByRole("button", { name: "Practice" }));
		expect(screen.getAllByRole("listitem")).toHaveLength(1);
		expect(screen.getByRole("link", { name: /Bayes rule/ }).getAttribute("aria-current")).toBe("page");
		expect(client.call.mock.calls.length).toBe(reads);
	});

	it("reads the list again, once, when the open session was started somewhere else", async () => {
		nav.pathname = "/chat/fresh";
		const fresh = chat({ id: "fresh", title: "JS 0.1: Introduction", purpose: "lesson", agent: "teacher", updatedAt: "2026-11-12T11:59:00Z" });
		let reads = 0;
		const client = panel((name) => {
			if (name !== "chats") return { ok: true };
			reads++;
			return reads === 1 ? rows : [fresh, ...rows];
		});
		expect((await screen.findByRole("link", { name: /JS 0.1: Introduction/ })).getAttribute("aria-current")).toBe("page");
		// A session that is still missing after that read (deleted, say) is not asked for again and again.
		await new Promise((r) => setTimeout(r, 50));
		expect(client.call.mock.calls.filter(([n]) => n === "chats")).toHaveLength(2);
	});

	it("searches on the server once typing pauses", async () => {
		const client = panel((name, o) => (name === "chats" && (o?.query as { q?: string })?.q === "bayes" ? [rows[1]] : rows));
		await screen.findByRole("link", { name: /How a transistor works/ });
		fireEvent.change(screen.getByLabelText("Search sessions"), { target: { value: "bayes" } });
		await waitFor(() => expect(client.call).toHaveBeenCalledWith("chats", expect.objectContaining({ query: expect.objectContaining({ q: "bayes" }) })), { timeout: 2000 });
		await waitFor(() => expect(screen.getAllByRole("listitem")).toHaveLength(1));
	});

	it("renames and deletes through the API, and reads the list again", async () => {
		const client = panel((name) => (name === "chats" ? rows : { ok: true }));
		await screen.findByRole("link", { name: /How a transistor works/ });
		fireEvent.click(screen.getByRole("button", { name: "Rename How a transistor works" }));
		fireEvent.change(screen.getByLabelText("Session name"), { target: { value: "Transistors" } });
		fireEvent.click(screen.getByRole("button", { name: "Save" }));
		await waitFor(() => expect(client.call).toHaveBeenCalledWith("renameChat", expect.objectContaining({ params: { id: "a" }, body: { title: "Transistors" } })));
		fireEvent.click(screen.getByRole("button", { name: "Delete Practice: Bayes rule" }));
		fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete session" }));
		await waitFor(() => expect(client.call).toHaveBeenCalledWith("deleteChat", expect.objectContaining({ params: { id: "b" } })));
		expect(client.call.mock.calls.filter(([n]) => n === "chats").length).toBeGreaterThan(1);
	});

	it("leaves the open chat when it is the one deleted", async () => {
		nav.pathname = "/chat/b";
		panel((name) => (name === "chats" ? rows : { ok: true }));
		await screen.findByRole("link", { name: /Bayes rule/ });
		fireEvent.click(screen.getByRole("button", { name: "Delete Practice: Bayes rule" }));
		fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete session" }));
		await waitFor(() => expect(nav.push).toHaveBeenCalledWith("/tracks"));
	});

	it("asks the server for the current track's sessions, or the free ones, and none for no scope", async () => {
		const track = panel(() => [rows[2]], { kind: "track", id: "tt" });
		await screen.findByRole("link", { name: /TT 1.1: First/ });
		expect(track.call).toHaveBeenCalledWith("chats", expect.objectContaining({ query: { limit: 100, track: "tt" } }));
		cleanup();
		const free = panel(() => [rows[0]], { kind: "free" });
		await screen.findByRole("link", { name: /How a transistor works/ });
		expect(free.call).toHaveBeenCalledWith("chats", expect.objectContaining({ query: { limit: 100, track: "free" } }));
		cleanup();
		const all = panel(() => rows);
		await screen.findByRole("link", { name: /How a transistor works/ });
		expect(all.call).toHaveBeenCalledWith("chats", expect.objectContaining({ query: { limit: 100 } }));
	});

	it("does not show one track's sessions under another while the new list loads", async () => {
		let release: (v: unknown) => void = () => {};
		const client = { call: vi.fn(async (name: string, o?: Record<string, unknown>) => {
			if (name !== "chats") return { ok: true };
			const asked = (o?.query as { track?: string }).track;
			if (asked === "tt") return [rows[2]];
			return new Promise((r) => (release = r));
		}), streamTurn: vi.fn(), options: {} };
		const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
		const ui = (scope: Scope) => (
			<QueryClientProvider client={qc}>
				<ApiProvider client={client as never}>
					<SessionsPanel scope={scope} />
				</ApiProvider>
			</QueryClientProvider>
		);
		const view = render(ui({ kind: "track", id: "tt" }));
		await screen.findByRole("link", { name: /TT 1.1: First/ });
		view.rerender(ui({ kind: "track", id: "other" }));
		await waitFor(() => expect(client.call).toHaveBeenCalledWith("chats", expect.objectContaining({ query: { limit: 100, track: "other" } })));
		expect(screen.queryByRole("link", { name: /TT 1.1: First/ })).toBeNull();
		release([]);
		await waitFor(() => expect(screen.getByText("No sessions in this track yet.")).toBeTruthy());
	});
});
