import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ChatSummary } from "@renfy/core/contract";
import { keyEventName } from "@renfy/core/keyboard";
import { SessionsList, SessionsPanel } from "@/components/sessions/sessions-view";
import { renderWithApi } from "./workspace-helpers";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => "/chat/b" }));
vi.mock("next/link", () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));
afterEach(cleanup);

const row = (id: string, title: string): ChatSummary => ({ id, title, purpose: "free", agent: "prober", trackId: null, sectionKey: null, updatedAt: "2026-11-11T12:00:00Z" });
const rows = [row("a", "How a transistor works"), row("b", "Bayes rule")];
const fire = (name: Parameters<typeof keyEventName>[0]) => act(() => void window.dispatchEvent(new Event(keyEventName(name))));

describe("session shortcuts", () => {
	it("renames the open session from its shortcut, and only that one", () => {
		render(<SessionsList sessions={rows} filter="all" onFilter={() => {}} query="" onQuery={() => {}} activeId="b" now={new Date("2026-11-12T12:00:00Z")} onNew={() => {}} onRename={() => {}} onDelete={() => {}} />);
		fire("rename-session");
		const input = screen.getByLabelText("Session name") as HTMLInputElement;
		expect(input.value).toBe("Bayes rule");
		expect(screen.getAllByLabelText("Session name")).toHaveLength(1);
	});

	it("opens the new session form, and focuses the session search", async () => {
		renderWithApi(<SessionsPanel />, (name) => (name === "chats" ? rows : {}));
		await screen.findByRole("link", { name: /Bayes rule/ });
		fire("sessions-search");
		expect(document.activeElement).toBe(screen.getByPlaceholderText("Search sessions"));
		fire("new-session");
		await waitFor(() => expect(screen.getByRole("dialog", { name: "New session" })).toBeTruthy());
	});
});
