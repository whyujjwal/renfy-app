import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiProvider } from "@renfy/client/react";
import type { createApiClient } from "@renfy/client";
import { cohortAverage, describePatch, humanize, mediumName, shadePercent, shareOf, sourceName, toSlices, workName } from "@/components/pages/logic";

vi.mock("next/navigation", () => ({
	useSearchParams: () => new URLSearchParams("days=30"),
	usePathname: () => "/",
	useRouter: () => ({ replace: () => {}, push: () => {} }),
}));
vi.mock("next/link", () => ({
	default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => (
		<a href={href} {...rest}>
			{children}
		</a>
	),
}));
// Recharts needs real layout; the charts have their own tests.
vi.mock("recharts", async () => {
	const actual = await vi.importActual<Record<string, unknown>>("recharts");
	return { ...actual, ResponsiveContainer: () => null };
});

import { InvitesPage } from "@/components/pages/invites";
import { LearnerDetailPage } from "@/components/pages/learner-detail";
import { LearnersPage } from "@/components/pages/learners";
import { OverviewPage } from "@/components/pages/overview";
import { RetentionPage } from "@/components/pages/retention";

afterEach(cleanup);

type Handler = (opts: { params?: Record<string, string>; query?: Record<string, unknown>; body?: unknown }) => unknown;

function renderWith(handlers: Record<string, Handler>, ui: ReactNode) {
	const calls: Array<{ name: string; opts: Parameters<Handler>[0] }> = [];
	const client = {
		call: async (name: string, opts: Parameters<Handler>[0] = {}) => {
			calls.push({ name, opts });
			const h = handlers[name];
			if (!h) throw new Error(`no handler for ${name}`);
			return h(opts);
		},
	} as unknown as ReturnType<typeof createApiClient>;
	const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
	render(
		<QueryClientProvider client={qc}>
			<ApiProvider client={client}>{ui}</ApiProvider>
		</QueryClientProvider>,
	);
	return calls;
}

const emptyOverview = {
	range: { from: "2026-10-13", to: "2026-11-12" },
	totals: { learners: 0, newLearners: 0, activeToday: 0, activeThisWeek: 0, payingLearners: 0, aiCostUsd: 0, revenueUsd: null },
	signups: [],
	dailyActive: [],
	setsCompleted: [],
	aiCostUsd: [],
	activationRate: 0,
	planMix: {},
	platforms: {},
	signupSources: [],
	community: { waiting: 2, approved: 5, reported: 1 },
};

const user = {
	id: "u1",
	name: "Asha Rao",
	email: "asha@example.com",
	role: "learner" as const,
	plan: "steady",
	status: "active",
	createdAt: "2026-10-01T10:00:00Z",
	lastActiveAt: "2026-11-11T10:00:00Z",
	usdThisPeriod: 1.25,
	banned: false,
	timeZone: "Asia/Kolkata",
	budget: { state: "ok", plan: "steady", locked: false, percentUsed: 12, comesBack: "1 December", ownerName: "Renfy" },
	budgetUsd: 5,
	tracks: [{ id: "t1", title: "Python", done: 3, total: 40 }],
	events: [{ id: 1, name: "section_finished", props: { track: "python" }, platform: "web", at: "2026-11-11T10:00:00Z" }],
};

describe("page helpers", () => {
	it("averages cohorts weighted by size and skips weeks a cohort has not reached", () => {
		const avg = cohortAverage([
			{ week: "2026-11-02", size: 10, retained: [1, 0.5] },
			{ week: "2026-11-09", size: 30, retained: [1] },
		]);
		expect(avg).toEqual([1, 0.5]);
		expect(cohortAverage([])).toEqual([]);
	});
	it("shades more for a higher share", () => {
		expect(shadePercent(0)).toBeLessThan(shadePercent(0.5));
		expect(shadePercent(5)).toBe(shadePercent(1));
	});
	it("turns records into donut slices, biggest first, no zeros", () => {
		expect(toSlices({ web: 2, ios: 5, android: 0 })).toEqual([
			{ name: "Ios", value: 5 },
			{ name: "Web", value: 2 },
		]);
		expect(humanize("section_finished")).toBe("Section finished");
	});
	it("words each confirmation", () => {
		expect(describePatch({ banned: true }, "Asha").action).toBe("Ban");
		expect(describePatch({ plan: "unlimited" }, "Asha").title).toContain("Unlimited");
		expect(describePatch({ role: "learner" }, "Asha").destructive).toBe(true);
	});
});

describe("kinds of AI work", () => {
	it("shows graph extraction as its own line, in plain words", () => {
		expect(workName("graph")).toBe("Graph extraction");
		expect(workName("turn")).toBe("Turn");
		expect(toSlices({ turn: 3, graph: 1 }, workName).map((s) => s.name)).toEqual(["Turn", "Graph extraction"]);
	});
});

describe("where sign-ups come from", () => {
	it("names sources and kinds in plain words", () => {
		expect(sourceName("unknown")).toBe("Not recorded");
		expect(sourceName("direct")).toBe("Direct");
		expect(sourceName("google.com")).toBe("google.com");
		expect(mediumName("ai")).toBe("AI assistant");
		expect(mediumName("search")).toBe("Search engine");
		expect(mediumName("something_new")).toBe(humanize("something_new"));
		expect(shareOf(1, 4)).toBe(0.25);
		expect(shareOf(3, 0)).toBe(0);
	});
	it("shows each source with how many signed up, stayed and pay", async () => {
		const signupSources = [
			{ source: "google.com", medium: "search", signups: 8, activated: 4, paying: 2 },
			{ source: "chatgpt.com", medium: "ai", signups: 2, activated: 2, paying: 0 },
			{ source: "unknown", medium: "unknown", signups: 1, activated: 0, paying: 0 },
		];
		renderWith({ adminOverview: () => ({ ...emptyOverview, signupSources }) }, <OverviewPage />);
		const row = (await screen.findByText("google.com")).closest("tr")!;
		expect(within(row).getByText("Search engine")).toBeTruthy();
		expect(within(row).getByText("4 (50%)")).toBeTruthy();
		expect(within(row).getByText("2 (25%)")).toBeTruthy();
		expect(screen.getByText("AI assistant")).toBeTruthy();
		expect(screen.getByText("Not recorded")).toBeTruthy();
	});
});

describe("community tracks on the overview", () => {
	it("shows how many wait for review, with a link to the review page", async () => {
		renderWith({ adminOverview: () => emptyOverview }, <OverviewPage />);
		const card = await screen.findByRole("region", { name: "Community tracks" });
		expect(within(card).getByText("Waiting for review")).toBeTruthy();
		expect(within(card).getByRole("link", { name: "Open the review page" }).getAttribute("href")).toBe("/community");
	});
});

describe("pages on an empty database", () => {
	it("overview shows zeros and calm empty charts", async () => {
		renderWith({ adminOverview: () => emptyOverview }, <OverviewPage />);
		expect(await screen.findByText("All learners")).toBeTruthy();
		expect(screen.getByText("Payments not on")).toBeTruthy();
		expect(screen.getAllByText("Nothing to show yet").length).toBeGreaterThan(0);
		expect(screen.getByText("No sign-ups in this range")).toBeTruthy();
	});
	it("retention says there are no cohorts", async () => {
		renderWith({ adminRetention: () => ({ cohorts: [] }) }, <RetentionPage />);
		expect(await screen.findByText("No cohorts yet")).toBeTruthy();
	});
	it("learners and invites say what to expect", async () => {
		renderWith({ adminUsers: () => ({ items: [], nextCursor: null }) }, <LearnersPage />);
		expect(await screen.findByText("No learners yet")).toBeTruthy();
		cleanup();
		renderWith({ adminInviteRequests: () => [] }, <InvitesPage />);
		expect(await screen.findByText("Nobody is waiting")).toBeTruthy();
	});
});

describe("retention", () => {
	it("draws a shaded cell per week", async () => {
		renderWith({ adminRetention: () => ({ cohorts: [{ week: "2026-11-02", size: 8, retained: [1, 0.25] }] }) }, <RetentionPage />);
		expect((await screen.findAllByText("25%")).length).toBe(2);
		expect(screen.getByText("Week 1")).toBeTruthy();
	});
});

describe("learners", () => {
	it("pages through cursors and passes search and plan", async () => {
		const calls = renderWith(
			{
				adminUsers: (o) =>
					o.query?.cursor === "c2"
						? { items: [{ ...user, id: "u2", name: "Second", email: "two@example.com" }], nextCursor: null }
						: { items: [user], nextCursor: "c2" },
			},
			<LearnersPage />,
		);
		expect(await screen.findByText("Asha Rao")).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Next" }));
		expect(await screen.findByText("Second")).toBeTruthy();
		expect(calls.some((c) => c.opts.query?.cursor === "c2")).toBe(true);
		fireEvent.click(screen.getByRole("button", { name: "Previous" }));
		expect(await screen.findByText("Asha Rao")).toBeTruthy();
		fireEvent.change(screen.getByLabelText("Plan"), { target: { value: "daily" } });
		await waitFor(() => expect(calls.some((c) => c.opts.query?.plan === "daily")).toBe(true));
	});
});

describe("learner detail", () => {
	it("asks before changing anything, then sends the change", async () => {
		const calls = renderWith({ adminUser: () => user, adminPatchUser: (o) => ({ ...user, ...(o.body as object) }) }, <LearnerDetailPage id="u1" />);
		expect(await screen.findByText("Python")).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Ban" }));
		const dialog = await screen.findByRole("dialog");
		expect(within(dialog).getByText("Ban this learner?")).toBeTruthy();
		expect(calls.some((c) => c.name === "adminPatchUser")).toBe(false);
		fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
		expect(screen.queryByRole("dialog")).toBeNull();
		expect(calls.some((c) => c.name === "adminPatchUser")).toBe(false);

		fireEvent.click(screen.getByRole("button", { name: "Ban" }));
		fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Ban" }));
		await waitFor(() => expect(calls.find((c) => c.name === "adminPatchUser")?.opts).toMatchObject({ params: { id: "u1" }, body: { banned: true } }));
	});
	it("shows an error inside the dialog when the change fails", async () => {
		renderWith(
			{
				adminUser: () => user,
				adminPatchUser: () => {
					throw new Error("You cannot ban yourself.");
				},
			},
			<LearnerDetailPage id="u1" />,
		);
		await screen.findByText("Python");
		fireEvent.click(screen.getByRole("button", { name: "Make admin" }));
		fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Make admin" }));
		expect(await screen.findByText("You cannot ban yourself.")).toBeTruthy();
	});
});

describe("invites", () => {
	it("marks a request invited", async () => {
		const calls = renderWith(
			{
				adminInviteRequests: () => [{ id: "i1", email: "new@example.com", note: "Hi", status: "open", createdAt: "2026-11-10T10:00:00Z" }],
				adminHandleInviteRequest: () => ({}),
			},
			<InvitesPage />,
		);
		fireEvent.click(await screen.findByRole("button", { name: "Mark invited" }));
		await waitFor(() => expect(calls.find((c) => c.name === "adminHandleInviteRequest")?.opts).toMatchObject({ params: { id: "i1" }, body: { status: "invited" } }));
	});
});
