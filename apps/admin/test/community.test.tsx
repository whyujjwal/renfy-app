import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiProvider } from "@renfy/client/react";
import type { createApiClient } from "@renfy/client";
import type { AdminCommunity, AdminShare } from "@renfy/core/community";

vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(""), usePathname: () => "/community", useRouter: () => ({ replace: () => {}, push: () => {} }) }));
vi.mock("next/link", () => ({ default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => <a href={href} {...rest}>{children}</a> }));

import { CommunityPage } from "@/components/pages/community";
import { NAV } from "@/components/shell/nav";

afterEach(cleanup);

type Handler = (opts: { params?: Record<string, string>; body?: unknown }) => unknown;

function renderWith(handlers: Record<string, Handler>) {
	const calls: Array<{ name: string; opts: Parameters<Handler>[0] }> = [];
	const client = {
		call: async (name: string, opts: Parameters<Handler>[0] = {}) => {
			calls.push({ name, opts });
			const h = handlers[name];
			if (!h) throw new Error(`no handler for ${name}`);
			return h(opts);
		},
	} as unknown as ReturnType<typeof createApiClient>;
	render(
		<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
			<ApiProvider client={client}>
				<CommunityPage />
			</ApiProvider>
		</QueryClientProvider>,
	);
	return calls;
}

const share = (o: Partial<AdminShare> = {}): AdminShare => ({
	id: "s1",
	shareId: "s1",
	version: 1,
	status: "pending",
	title: "Data skills for nurses",
	description: "A plan for nurses who want data skills: statistics first, then a little code.",
	sections: 6,
	hours: 2,
	author: { id: "u1", name: "Maya", email: "maya@example.com" },
	sentAt: "2026-11-01T10:00:00Z",
	decidedAt: null,
	reason: null,
	learners: 0,
	materialList: [{ title: "Seeing the data", url: "https://example.org/book", kind: "book" }],
	sectionList: [
		{ id: "1.1", chapter: 1, chapterTitle: "Start", title: "Part 1", url: "https://example.org/p1" },
		{ id: "1.2", chapter: 1, chapterTitle: "Start", title: "Part 2", url: "javascript:alert(1)" },
	],
	reports: [],
	...o,
});
const data = (o: Partial<AdminCommunity> = {}): AdminCommunity => ({ queue: [], approved: [], counts: { waiting: 0, approved: 0, reported: 0 }, ...o });

describe("the Community tracks page", () => {
	it("is in the menu", () => {
		expect(NAV.map((n) => n.href)).toContain("/community");
	});

	it("says there is nothing to review when the queue is empty", async () => {
		renderWith({ adminCommunity: () => data() });
		expect(await screen.findByText("Nothing is waiting")).toBeTruthy();
		expect(screen.getByText("Nothing is shared yet")).toBeTruthy();
	});

	it("shows what is waiting with the author's name and email, the description, the materials and every section with its link", async () => {
		renderWith({ adminCommunity: () => data({ queue: [share()], counts: { waiting: 1, approved: 0, reported: 0 } }) });
		const item = await screen.findByRole("listitem", { name: /Data skills for nurses/ });
		expect(within(item).getByText("Maya")).toBeTruthy();
		expect(within(item).getByText("maya@example.com")).toBeTruthy();
		expect(within(item).getByText(/statistics first/)).toBeTruthy();
		expect(within(item).getByText(/Seeing the data/)).toBeTruthy();
		const link = within(item).getByRole("link", { name: /Open Part 1 in a new tab/ });
		expect(link.getAttribute("href")).toBe("https://example.org/p1");
		expect(link.getAttribute("target")).toBe("_blank");
		expect(link.getAttribute("rel")).toBe("noopener noreferrer");
		expect(within(item).queryByRole("link", { name: /Part 2/ })).toBeNull();
		expect(within(item).getByText("Part 2")).toBeTruthy();
	});

	it("shows what a learner wrote as text", async () => {
		const nasty = "<img src=x onerror=alert(1)> **bold**";
		renderWith({ adminCommunity: () => data({ queue: [share({ title: nasty, description: nasty, author: { id: "u", name: nasty, email: "a@b.co" } })] }) });
		expect((await screen.findAllByText(nasty)).length).toBeGreaterThan(0);
		expect(document.querySelector("img[src='x']")).toBeNull();
		expect(document.querySelector("strong")).toBeNull();
	});

	it("approves with one click", async () => {
		const calls = renderWith({ adminCommunity: () => data({ queue: [share()] }), adminApproveShare: () => ({ ok: true }) });
		fireEvent.click(await screen.findByRole("button", { name: "Approve Data skills for nurses" }));
		await waitFor(() => expect(calls.find((c) => c.name === "adminApproveShare")?.opts.params).toEqual({ id: "s1" }));
	});

	it("rejects only with a reason the learner will read, after a confirm", async () => {
		const calls = renderWith({ adminCommunity: () => data({ queue: [share()] }), adminRejectShare: () => ({ ok: true }) });
		fireEvent.click(await screen.findByRole("button", { name: "Reject Data skills for nurses" }));
		const dialog = await screen.findByRole("dialog", { name: "Reject this track" });
		expect(within(dialog).getByText(/The learner will read this/)).toBeTruthy();
		const send = within(dialog).getByRole("button", { name: "Reject" }) as HTMLButtonElement;
		expect(send.disabled).toBe(true);
		fireEvent.change(within(dialog).getByLabelText("Reason"), { target: { value: "Several links go to a login page." } });
		expect(send.disabled).toBe(false);
		fireEvent.click(send);
		await waitFor(() => expect(calls.find((c) => c.name === "adminRejectShare")?.opts).toEqual({ params: { id: "s1" }, body: { reason: "Several links go to a login page." } }));
	});

	it("takes a shared track down only with a reason, and lists reports beside it", async () => {
		const approved = share({ status: "approved", learners: 3, reports: [{ id: "r1", reason: "These links go to a paid course.", at: "2026-11-05T09:00:00Z", by: "Rita" }] });
		const calls = renderWith({ adminCommunity: () => data({ approved: [approved], counts: { waiting: 0, approved: 1, reported: 1 } }), adminTakeDownShare: () => ({ ok: true }) });
		const reported = await screen.findByRole("region", { name: "Reported" });
		expect(within(reported).getByText("These links go to a paid course.")).toBeTruthy();
		expect(within(reported).getByText(/Rita/)).toBeTruthy();
		fireEvent.click(within(reported).getByRole("button", { name: "Take down Data skills for nurses" }));
		const dialog = await screen.findByRole("dialog", { name: "Take down this track" });
		expect((within(dialog).getByRole("button", { name: "Take down" }) as HTMLButtonElement).disabled).toBe(true);
		fireEvent.change(within(dialog).getByLabelText("Reason"), { target: { value: "It copies a paid course word for word." } });
		fireEvent.click(within(dialog).getByRole("button", { name: "Take down" }));
		await waitFor(() => expect(calls.find((c) => c.name === "adminTakeDownShare")?.opts.body).toEqual({ reason: "It copies a paid course word for word." }));
	});

	it("says when the page did not load", async () => {
		renderWith({ adminCommunity: () => Promise.reject(new Error("Could not reach the server")) });
		expect((await screen.findByRole("alert")).textContent).toContain("Could not reach the server");
	});
});
