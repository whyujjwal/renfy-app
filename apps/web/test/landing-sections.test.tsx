import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import type { PublicConfig } from "@renfy/core/contract";
import { PLAN_FACTS } from "@renfy/core/pricing";
import { ApiProvider } from "@renfy/client/react";
import { Landing } from "@/components/marketing/landing";
import { FEATS, HOW_STEPS, SHELF_TABS, TRACKS, homeTracks } from "@/components/marketing/data";
import { LEARN_PAGES, plural } from "@/components/marketing/learn-data";
import { TRACK_OUTCOMES } from "@/components/marketing/track-outcomes";
import { LegalPage } from "@/components/marketing/legal";
import { privacyDoc, termsDoc } from "@/components/marketing/legal-data";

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

describe("the page's story", () => {
	it("goes hero, pick a path (the tracks), how it works, the tutor, then the sample lesson", () => {
		const { container } = render(<Landing config={config("open", { pricing: false })} />);
		const ids = [...container.querySelectorAll("main section[id]")].map((s) => s.id);
		expect(ids.slice(0, 4)).toEqual(["paths", "how", "tutor", "try"]);
		// The old sections are gone.
		for (const id of ["day", "stick"]) expect(container.querySelector(`#${id}`)).toBeNull();
	});

	it.each([
		{ who: "free", cfg: config("open", { pricing: false }) },
		{ who: "pricing on", cfg: config("open") },
		{ who: "invite only", cfg: config("invite") },
	])("$who: says nothing of reviews, streaks, sets or a daily plan", ({ cfg }) => {
		const { container } = render(withApi(<Landing config={cfg} />));
		const text = container.textContent ?? "";
		expect(text).not.toMatch(/\breview/i);
		expect(text).not.toMatch(/streak/i);
		expect(text).not.toMatch(/three sets|one set|\bsets\b|set a day/i);
		expect(text).not.toMatch(/warm.?up|takeaway|notebook|forget|fade|recall|flashcard/i);
		// The structured data says the same.
		const ld = [...container.querySelectorAll('script[type="application/ld+json"]')].map((s) => s.textContent).join("");
		expect(ld).not.toMatch(/\breview|streak|three sets/i);
	});
});

describe("terms and privacy", () => {
	it("describe learning records in general terms, without reviews, takeaways, flashcards or days", () => {
		const facts = { operator: "Example Learning Ltd", contact: "hello@example.com", law: null, hosting: null, minAge: 16 };
		for (const doc of [termsDoc(facts, config("open")), privacyDoc(facts, config("open", { googleSignIn: true }))]) {
			const text = render(<LegalPage doc={doc} facts={facts} config={config("open")} />).container.textContent ?? "";
			expect(text).not.toMatch(/\breviews?\b|takeaway|flashcard|streak|three sets|finishing a day|weekly reflection|learning log/i);
			cleanup();
		}
	});
});

describe("pick a path", () => {
	it("shows each track as a card tinted in its cover's paper: the cover as a book, three outcomes, its size, Open", () => {
		const { container } = render(<Landing config={config("open", { pricing: false })} />);
		const paths = section(container, "paths");
		const cards = [...paths.querySelectorAll<HTMLAnchorElement>("a.tcard")];
		expect(cards).toHaveLength(TRACKS.length);
		cards.forEach((card, i) => {
			const t = TRACKS[i]!;
			expect(card.getAttribute("href")).toBe(`/learn/${t.slug}`);
			expect(["paler", "pale", "sky", "deep", "navy"]).toContain(card.getAttribute("data-paper"));
			// The whole card is one link: nothing inside it can be pressed on its own.
			expect(card.querySelector("a, button, input")).toBeNull();
			// The book is drawn inline and is decoration; the card says the same in words.
			const book = card.querySelector(".book")!;
			expect(book.getAttribute("aria-hidden")).toBe("true");
			expect(book.querySelector("svg")).toBeTruthy();
			expect(book.textContent).toBe(t.name);
			expect(card.querySelector(".tc-name")?.textContent).toBe(t.name);
			expect([...card.querySelectorAll(".tc-outs > span")].map((o) => o.textContent)).toEqual([...TRACK_OUTCOMES[t.id]!]);
			expect(card.querySelector(".tc-size")?.textContent).toBe(`${plural(t.page.count, t.page.unit)}, about ${t.page.hours} h`);
			expect(card.querySelector(".tc-end")?.textContent).toBe("Open");
			if (t.page.levelLabel) expect(card.querySelector(".tc-level")?.textContent).toBe(t.page.levelLabel);
		});
		expect(paths.querySelector("img")).toBeNull();
	});

	it("has three outcome lines written for every curated track", () => {
		for (const p of LEARN_PAGES) expect(TRACK_OUTCOMES[p.id], p.id).toHaveLength(3);
	});
});

describe("how it works", () => {
	it("has four steps, each with a drawn picture, its name and its sentence", () => {
		const { container } = render(<Landing config={config("open", { pricing: false })} />);
		const how = section(container, "how");
		const steps = [...how.querySelectorAll("ol.steps > li")];
		expect(steps).toHaveLength(4);
		steps.forEach((li, i) => {
			expect(li.querySelector('svg[aria-hidden="true"]')).toBeTruthy();
			expect(li.textContent).toContain(`Step ${i + 1}`);
			expect(li.querySelector("h3")?.textContent).toBe(HOW_STEPS[i]!.name);
		});
		expect(how.textContent).not.toMatch(/\bmin\b|minutes/);
	});
});

describe("what makes the tutor different", () => {
	it("leads with the knowledge graph as a flat print, then each feature with its equipment", () => {
		const { container } = render(<Landing config={config("open", { pricing: false })} />);
		const tutor = section(container, "tutor");
		const graph = within(tutor).getByRole("img", { name: "A knowledge graph built over four sessions" });
		const desc = document.getElementById(graph.getAttribute("aria-describedby") ?? "");
		expect(desc?.textContent).toMatch(/coalescing/);
		// Drawn wide and tall; both are hidden from screen readers, and the pair is one named picture.
		const svgs = graph.querySelectorAll("svg");
		expect(svgs).toHaveLength(2);
		for (const svg of svgs) expect(svg.getAttribute("aria-hidden")).toBe("true");
		// Colours come from the tokens (classes in marketing.css), and only one idea is pink.
		expect(graph.innerHTML).not.toMatch(/#[0-9a-f]{3,8}\b/i);
		expect(svgs[0]!.querySelectorAll(".k-now")).toHaveLength(1);
		const feats = [...tutor.querySelectorAll(".feats > li")];
		expect(feats.map((f) => f.querySelector("b")?.textContent)).toEqual(FEATS.map((f) => f.title));
		for (const f of feats) expect(f.querySelector('svg[aria-hidden="true"]')).toBeTruthy();
		expect(tutor.querySelector("img")).toBeNull();
	});
});

describe("try a lesson", () => {
	it("is one panel: the Learn, Check and Done tabs, each with a tick, sit above the steps", () => {
		const { container } = render(<Landing config={config("open", { pricing: false })} />);
		const panel = section(container, "try-learn").parentElement!;
		for (const id of ["try-check", "try-done"]) expect(panel.querySelector(`#${id}`)).toBeTruthy();
		const tabs = [...panel.querySelectorAll(".ts-bar > span")];
		expect(tabs.map((t) => t.textContent)).toEqual(["Learn", "Check", "Done"]);
		for (const t of tabs) expect(t.querySelectorAll("i")).toHaveLength(1);
		// The bar is a picture of where you are; the steps themselves are read out.
		expect(panel.querySelector(".ts-bar")?.getAttribute("aria-hidden")).toBe("true");
	});
});

describe("tracks shelf", () => {
	it("shows a cover on every card, the home picks first, and the have-one-built card last", () => {
		const { container } = render(<Landing config={config("open", { pricing: false })} />);
		const tracks = section(container, "paths");
		const cards = [...tracks.querySelectorAll(".tk")];
		expect(cards).toHaveLength(TRACKS.length + 1);
		for (const c of cards) expect(c.querySelector("svg"), c.textContent ?? "").toBeTruthy();
		expect(tracks.querySelector("img")).toBeNull();
		const own = cards.at(-1)!;
		expect(own.tagName.toLowerCase()).toBe("div");
		expect(own.textContent).toContain("Or have one built");
		expect(own.classList.contains("tcard")).toBe(true);
		// Every shelf shows the same picks as before; each area's cards are marked for its tab.
		expect(TRACKS.filter((t) => t.home).map((t) => t.slug).sort()).toEqual(homeTracks().map((p) => p.slug).sort());
		for (const t of TRACKS) expect(SHELF_TABS.some((s) => s.area === t.area)).toBe(true);
	});

	it("has a tab per area that works without script, with every shelf chosen first", () => {
		const { container } = render(<Landing config={config("open", { pricing: false })} />);
		const tracks = section(container, "paths");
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
		const glass = screen.getByRole("heading", { name: "Pick a track and start." }).closest<HTMLElement>(".rf-glass");
		expect(glass).toBeTruthy();
		expect(glass!.getAttribute("data-field")).toBe("band");
		expect(within(glass!).getByRole("link", { name: label }).getAttribute("href")).toBe(href);
		expect(within(glass!).getByRole("link", { name: "Try a lesson" }).getAttribute("href")).toBe("#try");
		expect(glass!.querySelector("img")).toBeNull();
	});
});

describe("pictures", () => {
	it("draws every picture inline: no image files, and no screenshots of the old app", () => {
		const { container } = render(withApi(<Landing config={config("invite")} />));
		expect(container.querySelectorAll("img")).toHaveLength(0);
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
