import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import type { PublicConfig } from "@renfy/core/contract";
import { PLAN_FACTS } from "@renfy/core/pricing";
import { ApiProvider } from "@renfy/client/react";
import { Landing } from "@/components/marketing/landing";
import { Pricing } from "@/components/marketing/pricing";

vi.mock("@/lib/auth-client", () => ({
	useSession: () => ({ data: null }),
	safeNext: (n: string | null, f: string) => n ?? f,
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn() }) }));

afterEach(cleanup);

// The same config shapes as w6-marketing.test.tsx.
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

/** The glass the headline sits on. */
function heroGlass(): HTMLElement {
	const glass = screen.getByRole("heading", { level: 1 }).closest(".rf-glass");
	expect(glass).toBeTruthy();
	return glass as HTMLElement;
}

describe("landing hero", () => {
	it("sits on the hero glass, with the headline as two plain lines that say nothing of sets", () => {
		render(<Landing config={config("open", { pricing: false })} />);
		const h1 = screen.getByRole("heading", { level: 1, name: "Learn hard subjects properly." });
		expect(h1.textContent).toBe("Learn hard subjects properly.");
		expect(h1.textContent).not.toMatch(/\bsets?\b/i);
		expect(h1.querySelector("em")).toBeNull();
		expect(heroGlass().getAttribute("data-field")).toBe("hero");
		// The tag above the headline is read out; it is not decoration.
		const tag = within(heroGlass()).getByText("A gym for thinking and learning");
		expect(tag.closest(".rf-frost")).toBeTruthy();
		expect(tag.closest('[aria-hidden="true"]')).toBeNull();
	});

	it.each([
		{ who: "open sign-ups, Renfy free", cfg: config("open", { pricing: false }), second: "Sign in", href: "/sign-in", note: "No sign-up to try. Renfy is free." },
		{ who: "open sign-ups, pricing on", cfg: config("open"), second: "Sign in", href: "/sign-in", note: "No sign-up to try. Start with a 7-day free trial." },
		{ who: "invite only", cfg: config("invite"), second: "Ask for an invite", href: "#request", note: "No sign-up to try. Invite only for now. Ask for one." },
		{ who: "closed", cfg: config("closed"), second: "Sign in", href: "/sign-in", note: "No sign-up to try. Sign in to carry on." },
	])("$who: the main button goes to the paths, the second keeps its target, the note keeps its words", ({ cfg, second, href, note }) => {
		render(withApi(<Landing config={cfg} />));
		const hero = within(heroGlass());
		expect(hero.getByRole("link", { name: "Pick a path" }).getAttribute("href")).toBe("#paths");
		expect(hero.getByRole("link", { name: second }).getAttribute("href")).toBe(href);
		expect(hero.getByText(/^No sign-up to try\./).textContent).toBe(note);
		if (cfg.signups === "invite") expect(hero.getByRole("link", { name: "Ask for one." }).getAttribute("href")).toBe("#request");
	});

	it("shows a track and a moment from a teaching session as decoration, hidden from screen readers", () => {
		const { container } = render(<Landing config={config("open")} />);
		const hero = within(heroGlass());
		const track = hero.getByText("Operating systems").closest(".rf-frost") as HTMLElement;
		const session = hero.getByText("Teaching session").closest(".rf-frost") as HTMLElement;
		for (const panel of [track, session]) {
			expect(panel).toBeTruthy();
			expect(panel.closest('[aria-hidden="true"]')).toBeTruthy();
			expect(panel.querySelector("button, a")).toBeNull();
		}
		// The track: its cover (drawn, not a file), how far along it is, and the section in progress marked Now.
		expect(track.querySelector("svg")).toBeTruthy();
		expect(within(track).getByText("12 of 47 sections")).toBeTruthy();
		expect(within(track).getByText("Now")).toBeTruthy();
		// The session: a question from the tutor and the learner's reasoning.
		expect(within(session).getByText("Tutor")).toBeTruthy();
		expect(within(session).getByText(/Why might a request for 15 bytes still fail/)).toBeTruthy();
		expect(within(session).getByText("Your reasoning")).toBeTruthy();
		// Nothing from the old daily plan or the reviews.
		expect(heroGlass().textContent).not.toMatch(/Today|Warm up|Review|Show answer|\bSet \d/);
		// No pictures from files on the glass.
		expect(heroGlass().querySelector("img")).toBeNull();
		expect(container.querySelectorAll(".rf-glass[data-field='hero']")).toHaveLength(1);
	});
});

describe("top bar", () => {
	// The site's top bar is the first banner; the pricing page has its own header inside the page.
	const topBar = () => screen.getAllByRole("banner")[0]!;
	const logoFill = () => within(topBar()).getByRole("link", { name: "Renfy home" }).querySelector("rect")?.getAttribute("fill");

	it("on the landing page: white logo, Sign in and a Start free pill to sign-up", () => {
		render(<Landing config={config("open")} />);
		const bar = within(topBar());
		expect(logoFill()).toBe("currentColor");
		expect(bar.getByRole("link", { name: "Sign in" }).getAttribute("href")).toBe("/sign-in");
		expect(bar.getByRole("link", { name: "Start free" }).getAttribute("href")).toBe("/sign-up");
	});

	it("invite only asks for an invite; closed offers only Sign in", () => {
		render(withApi(<Landing config={config("invite")} />));
		expect(within(topBar()).getByRole("link", { name: "Ask for an invite" }).getAttribute("href")).toBe("#request");
		expect(within(topBar()).queryByRole("link", { name: "Start free" })).toBeNull();
		cleanup();
		render(<Landing config={config("closed")} />);
		const bar = within(topBar());
		expect(bar.queryByRole("link", { name: "Start free" })).toBeNull();
		expect(bar.queryByRole("link", { name: "Ask for an invite" })).toBeNull();
		expect(bar.getByRole("link", { name: "Sign in" })).toBeTruthy();
	});

	it("on other public pages: the sky logo, off the glass", () => {
		render(<Pricing config={config("open")} />);
		expect(logoFill()).toBe("var(--rf-brand)");
		expect(topBar().closest(".rf-glass")).toBeNull();
		expect(within(topBar()).getByRole("link", { name: "Start free" }).getAttribute("href")).toBe("/sign-up");
	});
});
