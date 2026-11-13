import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { PublicConfig } from "@renfy/core/contract";
import { PLAN_FACTS } from "@renfy/core/pricing";
import { ApiProvider } from "@renfy/client/react";
import { Landing } from "@/components/marketing/landing";
import { Pricing } from "@/components/marketing/pricing";
import { InviteForm } from "@/components/marketing/invite-form";
import { FALLBACK_CONFIG, fetchPublicConfig, primaryCta, safeSourceUrl } from "@/components/marketing/config";

let signedIn = false;
vi.mock("@/lib/auth-client", () => ({
	useSession: () => ({ data: signedIn ? { user: { id: "u1" } } : null }),
	safeNext: (n: string | null, f: string) => n ?? f,
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn() }) }));

afterEach(() => {
	cleanup();
	signedIn = false;
	vi.unstubAllGlobals();
});

const config = (signups: PublicConfig["signups"], extra: Partial<PublicConfig> = {}): PublicConfig => ({
	signups,
	pricing: true,
	stripeEnabled: true,
	googleSignIn: false,
	sourceUrl: null,
	plans: [...PLAN_FACTS],
	...extra,
});

const withApi = (ui: React.ReactElement) => (
	<ApiProvider client={{ call: vi.fn(), streamTurn: vi.fn(), options: {} } as never}>{ui}</ApiProvider>
);

const hrefOf = (name: RegExp | string, n = 0) => screen.getAllByRole("link", { name })[n]!.getAttribute("href");

describe("primaryCta", () => {
	it("follows how people can join", () => {
		expect(primaryCta("open")).toEqual({ href: "/sign-up", label: "Start the free trial" });
		expect(primaryCta("open", "landing", false)).toEqual({ href: "/sign-up", label: "Start learning, free" });
		expect(primaryCta("invite", "landing", false).label).toBe("Ask for an invite");
		expect(primaryCta("closed", "landing", false).label).toBe("Sign in");
		expect(FALLBACK_CONFIG.pricing).toBe(false);
		expect(primaryCta("closed")).toEqual({ href: "/sign-in", label: "Sign in" });
		expect(primaryCta("invite")).toEqual({ href: "#request", label: "Ask for an invite" });
		expect(primaryCta("invite", "pricing").href).toBe("/#request");
	});
	it("drops a source link that is not plain http(s)", () => {
		expect(safeSourceUrl("javascript:alert(1)")).toBeNull();
		expect(safeSourceUrl("https://example.com/repo")).toBe("https://example.com/repo");
		expect(safeSourceUrl(null)).toBeNull();
	});
});

describe("fetchPublicConfig", () => {
	it("falls back to a safe config when the API cannot be reached", async () => {
		vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("down")));
		expect(await fetchPublicConfig()).toEqual(FALLBACK_CONFIG);
		expect(FALLBACK_CONFIG.signups).toBe("closed");
	});
	it("uses what the API says", async () => {
		vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({ signups: "open", pricing: false }) }));
		const c = await fetchPublicConfig();
		expect(c.signups).toBe("open");
		expect(c.pricing).toBe(false);
		expect(c.plans.length).toBe(4);
	});
});

describe("landing page", () => {
	it("free mode: the main button says Renfy is free, and there is no trial or price anywhere", () => {
		const { container } = render(<Landing config={config("open", { pricing: false })} />);
		expect(hrefOf("Start learning, free", 0)).toBe("/sign-up");
		expect(screen.queryByText("Start the free trial")).toBeNull();
		const text = container.textContent ?? "";
		expect(text).not.toMatch(/trial|\$\d|per month|a month/i);
		expect(text).toContain("Renfy is free");
		const ld = [...container.querySelectorAll('script[type="application/ld+json"]')].map((s) => s.textContent).join("");
		expect(ld).not.toMatch(/trial/i);
		expect(ld).toContain('"price":"0"');
	});

	it("open sign-ups: the main button starts the free trial", () => {
		render(<Landing config={config("open")} />);
		expect(hrefOf("Start the free trial", 0)).toBe("/sign-up");
		expect(screen.queryByRole("heading", { name: "Ask for a place." })).toBeNull();
		expect(screen.getByRole("heading", { level: 1 }).textContent).toContain("Learn hard subjects properly.");
	});

	it("invite only: the main button asks for an invite and the form is on the page", () => {
		render(withApi(<Landing config={config("invite")} />));
		expect(hrefOf("Ask for an invite", 0)).toBe("#request");
		expect(screen.getByRole("heading", { name: "Ask for a place." })).toBeTruthy();
		expect(screen.getByLabelText("Your email")).toBeTruthy();
	});

	it("closed: the main button is Sign in and there is no sign-up link", () => {
		render(<Landing config={config("closed")} />);
		expect(screen.queryByText("Start the free trial")).toBeNull();
		expect(screen.getAllByRole("link", { name: "Sign in" }).length).toBeGreaterThan(1);
		expect(screen.queryByRole("link", { name: "Start free" })).toBeNull();
	});

	it("the sample set works without script: radios, :target steps and a details", () => {
		const { container } = render(<Landing config={config("open")} />);
		// No script that runs. The structured-data block for search engines is data, not code.
		expect(container.querySelector('script:not([type="application/ld+json"])')).toBeNull();
		expect(container.querySelectorAll('input[name="answer"]').length).toBe(3);
		for (const id of ["try-learn", "try-check", "try-done"]) expect(container.querySelector(`#${id}`)).toBeTruthy();
		expect(container.querySelector('a[href="#try-check"]')).toBeTruthy();
		expect(container.querySelector('a[href="#try-done"]')).toBeTruthy();
		// The sample is learn, then check: no recall step and nothing to rate.
		expect(container.querySelector("#try-recall")).toBeNull();
		expect(container.querySelectorAll('input[name="rate"]').length).toBe(0);
		// The finish step carries the real call to action.
		expect(container.querySelector("#try-done .ts-btn")?.getAttribute("href")).toBe("/sign-up");
	});

	it("hides the pricing teaser and link when pricing is off", () => {
		render(<Landing config={config("open", { pricing: false })} />);
		expect(screen.queryByRole("link", { name: "See pricing" })).toBeNull();
		expect(screen.queryByRole("link", { name: "Pricing" })).toBeNull();
	});

	it("invents no counts, ratings or testimonials", () => {
		const { container } = render(<Landing config={config("open")} />);
		const text = container.textContent ?? "";
		expect(text).not.toMatch(/\d[\d,.]*\s*(\+\s*)?(learners|users|reviews|stars|customers)/i);
		expect(text).not.toMatch(/testimonial|\brated\b|trusted by/i);
	});
});

describe("copy rules", () => {
	it("has no emoji, exclamation marks, arrows, bullets or banned words on either page", () => {
		const a = render(withApi(<Landing config={config("invite")} />)).container.textContent ?? "";
		cleanup();
		const b = render(<Pricing config={config("open")} />).container.textContent ?? "";
		for (const text of [a, b]) {
			expect(text).not.toMatch(/!/);
			expect(text).not.toMatch(/[→•]/);
			expect(text).not.toMatch(/\p{Extended_Pictographic}/u);
			expect(text).not.toMatch(/\bXP\b|\bbadges?\b|\bconfetti\b|\blevels?\b|\bcourses?\b|\btokens?\b/i);
		}
	});
});

describe("pricing page", () => {
	it("shows the plans from the config with both monthly and yearly prices", () => {
		const { container } = render(<Pricing config={config("open")} />);
		const names = screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
		for (const p of PLAN_FACTS) expect(names).toContain(p.name);
		expect(container.querySelectorAll("li.pl").length).toBe(4);
		expect(container.querySelector(".price.m")?.textContent).toContain("$19");
		expect(container.querySelector(".price.y")?.textContent).toContain("$180");
		expect(container.textContent).toContain("so you save $48");
		expect(screen.getByLabelText(/Yearly/)).toBeTruthy();
	});

	it("shows only the plans the config lists", () => {
		const { container } = render(<Pricing config={config("open", { plans: PLAN_FACTS.slice(0, 2) })} />);
		expect(container.querySelectorAll("li.pl").length).toBe(2);
	});

	it("plan buttons go to sign-up with the plan id", () => {
		render(<Pricing config={config("open")} />);
		const hrefs = screen.getAllByRole("link", { name: "Start the free trial" }).map((a) => a.getAttribute("href"));
		expect(hrefs).toContain("/sign-up?plan=trial");
		expect(hrefs).toContain("/sign-up?plan=steady");
		expect(hrefs).toContain("/sign-up?plan=own_key");
	});

	it("signed-in visitors are sent to billing", () => {
		signedIn = true;
		render(<Pricing config={config("open")} />);
		const go = screen.getAllByRole("link", { name: "Go to billing" });
		expect(go.length).toBe(4);
		expect(go.every((a) => a.getAttribute("href") === "/settings/billing")).toBe(true);
	});

	it("invite only: plan buttons ask for an invite; closed: they sign in", () => {
		render(<Pricing config={config("invite")} />);
		expect(screen.getAllByRole("link", { name: "Ask for an invite" }).some((a) => a.getAttribute("href") === "/#request")).toBe(true);
		cleanup();
		render(<Pricing config={config("closed")} />);
		expect(screen.queryByRole("link", { name: "Start the free trial" })).toBeNull();
	});

	it("says payments are not on yet when Stripe is off, and links the source when given", () => {
		render(<Pricing config={config("open", { stripeEnabled: false, sourceUrl: "https://example.com/renfy" })} />);
		expect(screen.getByText(/Payments are not switched on yet/)).toBeTruthy();
		expect(screen.getByRole("link", { name: "Read the source code." }).getAttribute("href")).toBe("https://example.com/renfy");
	});
});

describe("invite form", () => {
	function renderForm(call: (name: string, o: unknown) => Promise<unknown>) {
		return render(
			<ApiProvider client={{ call, streamTurn: vi.fn(), options: {} } as never}>
				<InviteForm />
			</ApiProvider>,
		);
	}

	it("posts the email and note, then thanks the visitor", async () => {
		const call = vi.fn().mockResolvedValue({ ok: true });
		renderForm(call);
		fireEvent.change(screen.getByLabelText("Your email"), { target: { value: "me@example.com" } });
		fireEvent.change(screen.getByLabelText(/What do you want to learn/), { target: { value: "Statistics" } });
		fireEvent.click(screen.getByRole("button", { name: "Request an invite" }));
		await waitFor(() => expect(screen.getByRole("status")).toBeTruthy());
		expect(call).toHaveBeenCalledWith("requestInvite", { body: { email: "me@example.com", note: "Statistics" } });
	});

	it("shows a plain message when the request fails", async () => {
		const call = vi.fn().mockRejectedValue(new Error("boom"));
		renderForm(call);
		fireEvent.change(screen.getByLabelText("Your email"), { target: { value: "me@example.com" } });
		fireEvent.click(screen.getByRole("button", { name: "Request an invite" }));
		await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("could not take your request"));
	});
});
