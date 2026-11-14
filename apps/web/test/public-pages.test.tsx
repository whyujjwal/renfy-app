import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import type { PublicConfig } from "@renfy/core/contract";
import { PLAN_FACTS } from "@renfy/core/pricing";
import { Pricing } from "@/components/marketing/pricing";
import { LearnIndex, LearnTrack } from "@/components/marketing/learn";
import { LEARN_PAGES } from "@/components/marketing/learn-data";
import { LegalPage } from "@/components/marketing/legal";
import { termsDoc } from "@/components/marketing/legal-data";
import { ProfileHero } from "@/components/profile/hero";
import { PublicNav, PublicShell } from "@/components/profile/public-shell";
import { SAMPLE_PROFILE } from "@/components/profile/sample";

vi.mock("@/lib/auth-client", () => ({
	useSession: () => ({ data: null }),
	safeNext: (n: string | null, f: string) => n ?? f,
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn() }) }));

afterEach(cleanup);

const config = (extra: Partial<PublicConfig> = {}): PublicConfig => ({
	signups: "open",
	pricing: true,
	stripeEnabled: true,
	googleSignIn: false,
	sourceUrl: null,
	plans: [...PLAN_FACTS],
	...extra,
});

const bands = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>('.rf-glass[data-field="band"]')];

describe("/learn", () => {
	it("opens on a glass band that holds the title, and every card carries its cover", () => {
		const { container } = render(<LearnIndex config={config()} />);
		const [top] = bands(container);
		expect(top, "title band").toBeTruthy();
		expect(within(top!).getByRole("heading", { level: 1 })).toBeTruthy();
		const cards = container.querySelectorAll("a.lp-card");
		expect(cards).toHaveLength(LEARN_PAGES.length);
		for (const c of cards) {
			expect(c.querySelector("svg"), c.textContent ?? "").toBeTruthy();
			expect(c.querySelector("img")).toBeNull();
		}
		expect(container.querySelectorAll(".lp-shelf").length).toBeGreaterThan(1);
	});

	it("closes on a glass band with the sign-up link and the sample", () => {
		const { container } = render(<LearnIndex config={config()} />);
		const end = container.querySelector<HTMLElement>(".cta-band");
		expect(end?.classList.contains("rf-glass")).toBe(true);
		expect(within(end!).getByRole("link", { name: "Try a lesson" }).getAttribute("href")).toBe("/#try");
	});
});

describe("/learn/<slug>", () => {
	const page = LEARN_PAGES[0]!;
	it("shows the cover large beside the facts, under a glass title band", () => {
		const { container } = render(<LearnTrack config={config()} page={page} />);
		const [top] = bands(container);
		expect(within(top!).getByRole("heading", { level: 1, name: page.heading })).toBeTruthy();
		const cover = container.querySelector(".lp-cover");
		expect(cover?.querySelector("svg")).toBeTruthy();
		expect(cover?.nextElementSibling?.classList.contains("lp-facts")).toBe(true);
	});

	it("says how the track is taught in four steps, with no sets or reviews", () => {
		const { container } = render(<LearnTrack config={config()} page={page} />);
		const how = screen.getByRole("heading", { level: 2, name: /at a time, from what you know/ }).closest("section")!;
		expect(how.querySelectorAll(".incl li")).toHaveLength(4);
		expect(container.textContent).not.toMatch(/three sets|spaced|reviews that|streak|one a day/i);
		cleanup();
		const index = render(<LearnIndex config={config()} />).container.textContent ?? "";
		expect(index).not.toMatch(/three sets|spaced|reviews that|streak|daily plan/i);
	});

	it("sets the plan as a table: a mono number and the title for each chapter", () => {
		const { container } = render(<LearnTrack config={config()} page={page} />);
		const rows = container.querySelectorAll(".lp-plan details");
		expect(rows).toHaveLength(page.chapters.length);
		expect(rows[0]!.querySelector("summary .mono")).toBeTruthy();
	});

	it("keeps both buttons and the closing band", () => {
		const { container } = render(<LearnTrack config={config({ signups: "invite" })} page={page} />);
		expect(screen.getAllByRole("link", { name: "Ask for an invite" })[0]!.getAttribute("href")).toBe("/#request");
		expect(container.querySelector(".cta-band.rf-glass")).toBeTruthy();
		expect(container.querySelectorAll(".lp-more a").length).toBeGreaterThan(1);
	});
});

describe("/pricing", () => {
	it("renders the plans as columns with the chosen one marked by a brand-tone chip, never pink", () => {
		const { container } = render(<Pricing config={config()} />);
		expect(container.querySelectorAll("li.pl")).toHaveLength(4);
		expect(within(bands(container)[0]!).getByRole("heading", { level: 1 })).toBeTruthy();
		const rec = container.querySelectorAll("li.pl.rec");
		expect(rec).toHaveLength(1);
		const chip = within(rec[0] as HTMLElement).getByText("Most picked");
		expect(chip.className).toContain("bg-brand-soft");
		expect(chip.className).not.toMatch(/now|pink/);
		expect(container.querySelector(".price.m")).toBeTruthy();
		expect(container.querySelector(".price.y")).toBeTruthy();
		expect(container.querySelector(".cta-band.rf-glass")).toBeTruthy();
	});
});

describe("/terms and /privacy", () => {
	it("put the title on a glass band and keep the text on white", () => {
		const facts = { operator: "Example Learning Ltd", contact: "hello@example.com", law: null, hosting: null, minAge: 16 };
		const { container } = render(<LegalPage doc={termsDoc(facts, config())} facts={facts} config={config()} />);
		const [top] = bands(container);
		expect(within(top!).getByRole("heading", { level: 1 })).toBeTruthy();
		expect(top!.contains(container.querySelector(".lg"))).toBe(false);
	});
});

describe("the public profile", () => {
	it("opens on a plain header, no glass behind it, with the name and handle, and the way in", () => {
		const { container } = render(
			<PublicShell>
				<ProfileHero data={SAMPLE_PROFILE} handle="maya" today={SAMPLE_PROFILE.builtOn} nav={<PublicNav />} />
			</PublicShell>,
		);
		// The owner asked for nothing behind the header: no ribbed glass, no frosted parts.
		expect(container.querySelector(".rf-glass")).toBeNull();
		expect(container.querySelector(".rf-frost")).toBeNull();
		expect(screen.getByRole("heading", { level: 1, name: "Maya Okafor" })).toBeTruthy();
		expect(screen.getByText(/@maya/)).toBeTruthy();
		expect(screen.getByRole("link", { name: "Renfy home" }).getAttribute("href")).toBe("/");
		expect(screen.getByRole("link", { name: "Renfy" }).getAttribute("href")).toBe("/");
		expect(screen.getByText("Learning now")).toBeTruthy();
	});

	it("can still be put on the glass, with white type and frosted parts", () => {
		const { container } = render(<ProfileHero data={SAMPLE_PROFILE} handle="maya" today={SAMPLE_PROFILE.builtOn} backdrop="glass" nav={<PublicNav tone="glass" />} />);
		const hero = container.querySelector(".rf-glass[data-field=hero]") as HTMLElement;
		expect(hero).toBeTruthy();
		expect(within(hero).getByRole("heading", { level: 1, name: "Maya Okafor" })).toBeTruthy();
		expect(hero.querySelector(".rf-frost")).toBeTruthy();
	});
});

describe("marketing.css", () => {
	const css = readFileSync(join(process.cwd(), "components/marketing/marketing.css"), "utf8");
	it("uses the shared band field, not its own copy", () => {
		expect(css).not.toContain("--mk-band-");
	});
	it("draws checks and the checked dot in the primary's foreground, so they reach 3:1 in both themes", () => {
		expect(css).not.toMatch(/%23fff/);
		expect(css).not.toMatch(/radial-gradient\(\s*circle\s*,\s*#fff/);
		for (const sel of [".pl ul.pts li::after", ".ts-opt:has(input:checked)::before"]) {
			const rule = css.split("\n").find((l) => l.includes(`${sel}{`));
			expect(rule, sel).toBeTruthy();
			expect(rule).toContain("var(--rf-primary-foreground)");
		}
	});
});
