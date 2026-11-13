import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { fetchPublicConfig } from "@/components/marketing/config";
import Page from "@/app/(public)/pricing/page";

vi.mock("next/link", () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));
vi.mock("next/navigation", () => ({
	redirect: (to: string) => {
		throw new Error(`NEXT_REDIRECT ${to}`);
	},
}));
vi.mock("@/components/marketing/config", async (orig) => ({ ...(await orig<typeof import("@/components/marketing/config")>()), fetchPublicConfig: vi.fn() }));

afterEach(cleanup);

const config = (pricing: boolean) => ({ signups: "open" as const, pricing, stripeEnabled: false, googleSignIn: false, sourceUrl: null, plans: [] });

/**
 * While Renfy is free there is no pricing page. Its link was hidden, but the address itself still
 * opened a page offering a 7-day trial and paid plans.
 */
describe("the pricing address", () => {
	it("leads to the home page while Renfy is free", async () => {
		vi.mocked(fetchPublicConfig).mockResolvedValue(config(false));
		await expect(Page()).rejects.toThrow("NEXT_REDIRECT /");
	});

	it("shows the plans when pricing is on", async () => {
		vi.mocked(fetchPublicConfig).mockResolvedValue(config(true));
		render(await Page());
		expect(screen.getByRole("heading", { level: 1 })).toBeTruthy();
	});
});
