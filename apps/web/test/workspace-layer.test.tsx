import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { DEFAULT_APPEARANCE } from "@renfy/core/appearance";
import { keyEventName } from "@renfy/core/keyboard";
import { KeyboardLayer } from "@/components/workspace/keyboard-layer";
import { QuickSearch } from "@/components/workspace/quick-search";
import { AppearanceStyle } from "@/components/workspace/appearance-style";
import { PREFS, renderWithApi } from "./workspace-helpers";

const nav = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: nav.push, replace: vi.fn() }), usePathname: () => "/today" }));

beforeEach(() => nav.push.mockReset());
afterEach(cleanup);

const TRACKS = { active: [{ id: "t1", title: "Linear algebra", done: 3, total: 12, unit: "section", archived: false }], archived: [] };
const CHATS = [{ id: "c1", title: "Eigenvectors, again", agent: "teacher", purpose: "free", trackId: null, sectionKey: null, updatedAt: "2026-11-10T10:00:00Z" }];
const answer = (prefs = PREFS) => (name: string) => (name === "workspace" ? prefs : name === "tracks" ? TRACKS : name === "chats" ? CHATS : { ok: true });
const press = (init: KeyboardEventInit & { key: string }, target: Element | Document = document.body) => fireEvent.keyDown(target, init);

describe("keyboard layer", () => {
	it("sends a global shortcut to the screen that owns it", async () => {
		const seen = vi.fn();
		window.addEventListener(keyEventName("find"), seen);
		renderWithApi(<KeyboardLayer />, answer());
		await waitFor(() => expect(screen.queryByText("Loading")).toBeNull());
		press({ key: "f", ctrlKey: true });
		expect(seen).toHaveBeenCalled();
		window.removeEventListener(keyEventName("find"), seen);
	});

	it("opens settings and the cheat sheet", async () => {
		renderWithApi(<KeyboardLayer />, answer());
		press({ key: ",", metaKey: true });
		expect(nav.push).toHaveBeenCalledWith("/settings");
		press({ key: "?", shiftKey: true });
		const sheet = await screen.findByRole("dialog", { name: "Keyboard shortcuts" });
		expect(sheet.textContent).toContain("Search or jump to");
		expect(sheet.textContent).toMatch(/Ctrl\+J|⌘J/);
		fireEvent.keyDown(document, { key: "Escape" });
		await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
	});

	it("does not fire a bare key while the learner is typing, but does fire a modifier key", () => {
		const open = vi.fn();
		window.addEventListener(keyEventName("quick-search"), open);
		renderWithApi(
			<>
				<KeyboardLayer />
				<input aria-label="type here" />
			</>,
			answer(),
		);
		const field = screen.getByLabelText("type here");
		press({ key: "?", shiftKey: true }, field);
		expect(screen.queryByRole("dialog")).toBeNull();
		press({ key: "j", ctrlKey: true }, field);
		expect(open).toHaveBeenCalled();
		window.removeEventListener(keyEventName("quick-search"), open);
	});

	it("uses the learner's saved shortcuts, and the old key stops working", async () => {
		const seen = vi.fn();
		window.addEventListener(keyEventName("find"), seen);
		renderWithApi(<KeyboardLayer />, answer({ ...PREFS, keymap: { find: "alt+f" } }));
		await waitFor(() => expect(screen.queryByText("x")).toBeNull());
		await new Promise((r) => setTimeout(r, 30));
		press({ key: "f", ctrlKey: true });
		expect(seen).not.toHaveBeenCalled();
		press({ key: "f", altKey: true });
		expect(seen).toHaveBeenCalledTimes(1);
		window.removeEventListener(keyEventName("find"), seen);
	});
});

describe("search or jump to", () => {
	it("opens on its shortcut, finds a session, and opens it with Enter", async () => {
		renderWithApi(<QuickSearch />, answer());
		expect(screen.queryByRole("dialog")).toBeNull();
		act(() => void window.dispatchEvent(new Event(keyEventName("quick-search"))));
		const input = await screen.findByRole("combobox", { name: "Search or jump to" });
		await screen.findByText("Linear algebra");
		fireEvent.change(input, { target: { value: "eigen" } });
		const option = await screen.findByRole("option", { name: /Eigenvectors, again/ });
		expect(screen.queryAllByRole("option")).toHaveLength(1);
		expect(option.getAttribute("aria-selected")).toBe("true");
		fireEvent.keyDown(input, { key: "Enter" });
		expect(nav.push).toHaveBeenCalledWith("/chat/c1");
		await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
	});

	it("moves with the arrows, opens a track by click, and closes on Escape", async () => {
		renderWithApi(<QuickSearch />, answer());
		act(() => void window.dispatchEvent(new Event(keyEventName("quick-search"))));
		const input = await screen.findByRole("combobox");
		fireEvent.change(input, { target: { value: "linear" } });
		fireEvent.click(await screen.findByRole("option", { name: /Linear algebra/ }));
		expect(nav.push).toHaveBeenCalledWith("/tracks/t1");
		act(() => void window.dispatchEvent(new Event(keyEventName("quick-search"))));
		const again = await screen.findByRole("combobox");
		fireEvent.keyDown(again, { key: "ArrowDown" });
		fireEvent.keyDown(again, { key: "Escape" });
		await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
	});

	it("says plainly when nothing matches", async () => {
		renderWithApi(<QuickSearch />, answer());
		act(() => void window.dispatchEvent(new Event(keyEventName("quick-search"))));
		const input = await screen.findByRole("combobox");
		await screen.findByText("Linear algebra");
		fireEvent.change(input, { target: { value: "qqqzzz" } });
		expect((await screen.findByTestId("quick-search-empty")).textContent).toMatch(/Nothing matches/);
	});
});

describe("appearance", () => {
	it("writes the learner's choices into one style element, and removes it when they are all defaults", async () => {
		const prefs = { ...PREFS, appearance: { ...DEFAULT_APPEARANCE, bold: "#ff0000", readingSize: 19 } };
		const { unmount } = renderWithApi(<AppearanceStyle />, answer(prefs));
		await waitFor(() => expect(document.getElementById("renfy-appearance")).not.toBeNull());
		const css = document.getElementById("renfy-appearance")!.textContent!;
		expect(css).toContain("#ff0000");
		expect(css).toContain("19px");
		unmount();
		expect(document.getElementById("renfy-appearance")).toBeNull();
	});

	it("leaves the page alone for the default look", async () => {
		renderWithApi(<AppearanceStyle />, answer());
		await new Promise((r) => setTimeout(r, 30));
		expect(document.getElementById("renfy-appearance")).toBeNull();
	});
});
