import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import type { PublicConfig } from "@renfy/core/contract";
import { PLAN_FACTS } from "@renfy/core/pricing";
import { ApiProvider } from "@renfy/client/react";
import { Landing } from "@/components/marketing/landing";
import { SHELF_TABS, TRACKS, homeTracks } from "@/components/marketing/data";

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

function section(container: HTMLElement, id: string): HTMLElement {
	const el = container.querySelector<HTMLElement>(`#${id}`);
	expect(el, `#${id}`).toBeTruthy();
	return el!;
}

describe("try one set", () => {
	it("is one panel: the Learn, Recall and Done tabs, each with a tick, sit above the steps", () => {
		const { container } = render(<Landing config={config("open", { pricing: false })} />);
		const panel = section(container, "try-learn").parentElement!;
		for (const id of ["try-recall", "try-done"]) expect(panel.querySelector(`#${id}`)).toBeTruthy();
		const tabs = [...panel.querySelectorAll(".ts-bar > span")];
		expect(tabs.map((t) => t.textContent)).toEqual(["Learn", "Recall", "Done"]);
		for (const t of tabs) expect(t.querySelectorAll("i")).toHaveLength(1);
		// The bar is a picture of where you are; the steps themselves are read out.
		expect(panel.querySelector(".ts-bar")?.getAttribute("aria-hidden")).toBe("true");
	});
});

describe("how a day works", () => {
	it("is one table with a row per set: drawn equipment, ticks for its length, and minutes", () => {
		const { container } = render(<Landing config={config("open", { pricing: false })} />);
		const day = section(container, "day");
		const rows = [...day.querySelectorAll("li")];
		expect(rows).toHaveLength(3);
		const want = [
			{ name: "Warm up", m: 5, min: "about 5 min" },
			{ name: "Learn", m: 15, min: "about 15 min" },
			{ name: "Practise", m: 10, min: "about 10 min" },
		];
		rows.forEach((row, i) => {
			// The equipment is drawn, not a picture file, and is decoration.
			expect(row.querySelector('svg[aria-hidden="true"]'), want[i]!.name).toBeTruthy();
			expect(row.querySelector("img")).toBeNull();
			expect(row.textContent).toContain(`Set ${i + 1}`);
			expect(row.textContent).toContain(want[i]!.name);
			expect(row.textContent).toContain(want[i]!.min);
			const ticks = within(row).getByRole("img");
			expect(ticks.getAttribute("aria-label")).toBe(`About ${want[i]!.m} of the day's 30 minutes`);
			// Twelve ticks for the day, filled for this set's share of it: 2, 6 and 4.
			expect(ticks.children).toHaveLength(12);
			expect(ticks.querySelectorAll(".bg-brand")).toHaveLength((want[i]!.m / 30) * 12);
		});
		// A last row gives the whole day.
		const total = within(day).getByText("That is the whole day.").parentElement!;
		expect(within(total).getByRole("img").getAttribute("aria-label")).toBe("About 30 minutes in all");
		expect(total.textContent).toContain("about 30 min");
		// The Today screenshot stays below the table.
		expect(day.querySelector('img[src="/site/app-today-light.webp"]')).toBeTruthy();
	});
});

describe("what makes it stick", () => {
	it("is the forgetting curve, drawn inline in the theme's colours and described for screen readers", () => {
		const { container } = render(<Landing config={config("open", { pricing: false })} />);
		const stick = section(container, "stick");
		const curve = within(stick).getByRole("img", { name: "The forgetting curve, with and without reviews" });
		expect(curve.tagName.toLowerCase()).toBe("svg");
		const desc = document.getElementById(curve.getAttribute("aria-describedby") ?? "");
		expect(desc?.textContent).toMatch(/after 1, 3, 7, 14, 30 and 60 days/);
		// Colours come from the tokens (classes in marketing.css), so the print follows the theme.
		expect(curve.outerHTML).not.toMatch(/#[0-9a-f]{3,8}\b/i);
		// The stopwatch picture is gone.
		expect(stick.querySelector("img")).toBeNull();
	});
});

describe("tracks shelf", () => {
	it("shows a cover on every card, the home picks first, and the have-one-built card last", () => {
		const { container } = render(<Landing config={config("open", { pricing: false })} />);
		const tracks = section(container, "tracks");
		const cards = [...tracks.querySelectorAll(".tk")];
		expect(cards).toHaveLength(TRACKS.length + 1);
		for (const c of cards) expect(c.querySelector("svg"), c.textContent ?? "").toBeTruthy();
		expect(tracks.querySelector("img")).toBeNull();
		const own = cards.at(-1)!;
		expect(own.tagName.toLowerCase()).toBe("div");
		expect(own.textContent).toContain("Or have one built");
		// Every shelf shows the same picks as before; each area's cards are marked for its tab.
		expect(TRACKS.filter((t) => t.home).map((t) => t.slug).sort()).toEqual(homeTracks().map((p) => p.slug).sort());
		for (const t of TRACKS) expect(SHELF_TABS.some((s) => s.area === t.area)).toBe(true);
	});

	it("has a tab per area that works without script, with every shelf chosen first", () => {
		const { container } = render(<Landing config={config("open", { pricing: false })} />);
		const tracks = section(container, "tracks");
		const group = within(tracks).getByRole("group", { name: "Show tracks from" });
		const tabs = within(group).getAllByRole("radio") as HTMLInputElement[];
		expect(tabs.map((t) => t.closest("label")?.textContent)).toEqual(["Every shelf", ...SHELF_TABS.map((s) => s.label)]);
		expect(tabs[0]!.checked).toBe(true);
		expect(tabs.slice(1).some((t) => t.checked)).toBe(false);
		// marketing.css holds one rule per tab position, up to eight areas.
		expect(SHELF_TABS.length).toBeLessThanOrEqual(8);
		SHELF_TABS.forEach((s, i) => {
			const inTab = [...tracks.querySelectorAll(`a.tk.in-${i + 1}`)].map((a) => a.getAttribute("href"));
			expect(inTab).toEqual(TRACKS.filter((t) => t.area === s.area).map((t) => `/learn/${t.slug}`));
		});
	});
});

describe("closing call to action", () => {
	it.each([
		{ who: "open sign-ups, Renfy free", cfg: config("open", { pricing: false }), label: "Start learning, free", href: "/sign-up" },
		{ who: "open sign-ups, pricing on", cfg: config("open"), label: "Start the free trial", href: "/sign-up" },
		{ who: "invite only", cfg: config("invite"), label: "Ask for an invite", href: "#request" },
		{ who: "closed", cfg: config("closed"), label: "Sign in", href: "/sign-in" },
	])("$who: sits on the glass band with the main button and a way back to the sample", ({ cfg, label, href }) => {
		render(withApi(<Landing config={cfg} />));
		const glass = screen.getByRole("heading", { name: "Your first set is waiting." }).closest<HTMLElement>(".rf-glass");
		expect(glass).toBeTruthy();
		expect(glass!.getAttribute("data-field")).toBe("band");
		expect(within(glass!).getByRole("link", { name: label }).getAttribute("href")).toBe(href);
		expect(within(glass!).getByRole("link", { name: "Try one set" }).getAttribute("href")).toBe("#try");
		expect(glass!.querySelector("img")).toBeNull();
	});
});

describe("pictures", () => {
	it("leaves only the app screenshots as image files", () => {
		const { container } = render(withApi(<Landing config={config("invite")} />));
		const srcs = [...container.querySelectorAll("img")].map((i) => i.getAttribute("src") ?? "");
		expect(srcs.length).toBeGreaterThan(0);
		for (const src of srcs) expect(src).toMatch(/^\/site\/app-[a-z]+-(light|dark)\.webp$/);
	});
});

describe("pricing on", () => {
	it("shows the teaser with every plan and one link to the pricing page", () => {
		const { container } = render(<Landing config={config("open")} />);
		const prices = section(container, "prices");
		expect(prices.querySelectorAll("li.tz-c")).toHaveLength(PLAN_FACTS.length);
		expect(prices.querySelectorAll("li.tz-c.rec")).toHaveLength(PLAN_FACTS.filter((p) => p.recommended).length);
		expect(within(prices).getByRole("link", { name: "See pricing" }).getAttribute("href")).toBe("/pricing");
		cleanup();
		const off = render(<Landing config={config("open", { pricing: false })} />);
		expect(off.container.querySelector("#prices")).toBeNull();
	});
});
