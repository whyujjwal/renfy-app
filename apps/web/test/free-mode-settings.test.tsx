import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiProvider } from "@renfy/client/react";
import type { ApiClient } from "@renfy/client";
import { SettingsPage } from "@/components/settings/settings-page";
import { groupedSections, SECTIONS, sectionOf, sectionsFor } from "@/components/settings/helpers";
import { fetchPublicConfig } from "@/components/marketing/config";
import Page from "@/app/(app)/settings/[[...section]]/page";

vi.mock("next/link", () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));
vi.mock("next/navigation", () => ({
	notFound: () => {
		throw new Error("NEXT_NOT_FOUND");
	},
	redirect: (to: string) => {
		throw new Error(`NEXT_REDIRECT ${to}`);
	},
	usePathname: () => "/settings",
	useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));
vi.mock("@/components/shell/top-bar", () => ({ PageTitle: () => null }));
vi.mock("@/components/marketing/config", async (orig) => ({ ...(await orig<typeof import("@/components/marketing/config")>()), fetchPublicConfig: vi.fn() }));
afterEach(cleanup);

function wrap(ui: React.ReactNode) {
	const client = { call: vi.fn(async () => ({})) } as unknown as ApiClient;
	const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
	return (
		<QueryClientProvider client={qc}>
			<ApiProvider client={client}>{ui}</ApiProvider>
		</QueryClientProvider>
	);
}

describe("settings sections in free mode", () => {
	it("does not list Plan and billing, and says nothing about plans", () => {
		expect(sectionsFor(false).map((s) => s.id)).not.toContain("billing");
		expect(sectionsFor(false).map((s) => s.label).join(" ")).not.toMatch(/plan|billing/i);
		expect(sectionsFor(true).map((s) => s.id)).toContain("billing");
		render(wrap(<SettingsPage section="data" pricing={false} site="http://localhost:3040" />));
		expect(screen.queryByRole("link", { name: "Plan and billing" })).toBeNull();
		expect(screen.getByRole("link", { name: "Connections" })).toBeTruthy();
		expect(screen.getByRole("link", { name: "My computer" })).toBeTruthy();
	});

	it("groups the sections under four headings, and leaves no group empty in free mode", () => {
		const priced = groupedSections(true);
		expect(priced.map((g) => g.label)).toEqual(["You", "The app", "The tutor and AI", "Your records"]);
		expect(priced.flatMap((g) => g.sections.map((s) => s.id)).sort()).toEqual(SECTIONS.map((s) => s.id).sort());
		const free = groupedSections(false);
		expect(free.flatMap((g) => g.sections.map((s) => s.id))).not.toContain("billing");
		expect(free.at(-1)!.sections.map((s) => s.id)).toEqual(["data"]);
		expect(free.every((g) => g.sections.length > 0)).toBe(true);
	});

	it("draws Settings with a plain title, no glass banner, and the groups in the list", () => {
		const { container } = render(wrap(<SettingsPage section="keyboard" pricing site="https://renfy.org" />));
		expect(container.querySelector(".rf-glass")).toBeNull();
		expect(screen.getByRole("heading", { level: 1, name: "Keyboard" })).toBeTruthy();
		const nav = screen.getByRole("navigation", { name: "Settings sections" });
		for (const label of ["You", "The app", "The tutor and AI", "Your records"]) expect(nav.textContent).toContain(label);
		const current = [...nav.querySelectorAll("a[aria-current=page]")].map((a) => a.textContent);
		expect(current).toEqual(["Keyboard"]);
	});

	it("still lists it when pricing is on", () => {
		render(wrap(<SettingsPage section="data" pricing site="http://localhost:3040" />));
		expect(screen.getByRole("link", { name: "Plan and billing" }).getAttribute("href")).toBe("/settings/billing");
	});

	it("does not know /settings/billing in free mode", () => {
		expect(sectionOf(["billing"], false)).toBeNull();
		expect(sectionOf(["billing"], true)).toBe("billing");
		expect(sectionOf(["connections"], false)).toBe("connections");
		expect(sectionOf(undefined, false)).toBe("account");
	});

	it("sends an old /settings/billing link to Settings when the API says pricing is off", async () => {
		vi.mocked(fetchPublicConfig).mockResolvedValue({ signups: "open", pricing: false, stripeEnabled: false, googleSignIn: false, sourceUrl: null, plans: [] });
		await expect(Page({ params: Promise.resolve({ section: ["billing"] }) })).rejects.toThrow("NEXT_REDIRECT /settings");
		await expect(Page({ params: Promise.resolve({ section: ["connections"] }) })).resolves.toBeTruthy();
		// Any other unknown section is still not found.
		await expect(Page({ params: Promise.resolve({ section: ["nope"] }) })).rejects.toThrow("NEXT_NOT_FOUND");
	});

	it("sends an old /settings/study link to Settings: there is no Study section, priced or free", async () => {
		for (const pricing of [true, false]) {
			vi.mocked(fetchPublicConfig).mockResolvedValue({ signups: "open", pricing, stripeEnabled: false, googleSignIn: false, sourceUrl: null, plans: [] });
			await expect(Page({ params: Promise.resolve({ section: ["study"] }) })).rejects.toThrow("NEXT_REDIRECT /settings");
		}
	});

	it("serves the billing page when pricing is on", async () => {
		vi.mocked(fetchPublicConfig).mockResolvedValue({ signups: "open", pricing: true, stripeEnabled: false, googleSignIn: false, sourceUrl: null, plans: [] });
		await expect(Page({ params: Promise.resolve({ section: ["billing"] }) })).resolves.toBeTruthy();
	});
});
