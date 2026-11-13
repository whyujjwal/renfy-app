import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import type { PublicConfig } from "@renfy/core/contract";
import { LIBRARY } from "@renfy/content";
import { PLAN_FACTS } from "@renfy/core/pricing";
import { LANDING_QUESTIONS, TRACKS, landingQuestions } from "@/components/marketing/data";
import { Landing } from "@/components/marketing/landing";
import { LearnIndex, LearnTrack } from "@/components/marketing/learn";
import { LEARN_PAGES, RETIRED_SLUGS, isRetiredSlug, learnPage, learnPath, learnQuestions, learnShelves, listWords } from "@/components/marketing/learn-data";
import { trackColor } from "@renfy/tokens";
import { llmsText } from "@/lib/llms";
import { PRIVATE_PATHS, sitemapPaths } from "@/lib/public-paths";
import { absoluteUrl, pageMeta, siteUrl } from "@/lib/site";
import { appLd, breadcrumbLd, courseLd, faqLd, ldText, organizationLd } from "@/lib/structured-data";

vi.mock("@/lib/auth-client", () => ({
	useSession: () => ({ data: null }),
	safeNext: (n: string | null, f: string) => n ?? f,
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn() }) }));

afterEach(cleanup);

const config = (extra: Partial<PublicConfig> = {}): PublicConfig => ({
	signups: "open",
	pricing: true,
	stripeEnabled: false,
	googleSignIn: false,
	sourceUrl: null,
	plans: [...PLAN_FACTS],
	...extra,
});

const BASE = "https://renfy.example";

/** Every JSON-LD block on the page, parsed. */
const ldBlocks = (root: HTMLElement): Array<Record<string, unknown>> =>
	[...root.querySelectorAll('script[type="application/ld+json"]')].flatMap((s) => {
		const data = JSON.parse(s.textContent ?? "null") as unknown;
		return (Array.isArray(data) ? data : [data]) as Array<Record<string, unknown>>;
	});

describe("the site's address", () => {
	it("takes SITE_URL as an origin and falls back to the local address", () => {
		expect(siteUrl("https://renfy.org/")).toBe("https://renfy.org");
		expect(siteUrl(" https://renfy.org/some/page?x=1 ")).toBe("https://renfy.org");
		expect(siteUrl(undefined)).toBe("http://localhost:3000");
		expect(siteUrl("javascript:alert(1)")).toBe("http://localhost:3000");
		expect(siteUrl("not an address")).toBe("http://localhost:3000");
		expect(absoluteUrl("/learn/python", BASE)).toBe(`${BASE}/learn/python`);
	});

	it("gives each public page one canonical address and a link preview", () => {
		const meta = pageMeta({ title: "T", description: "D", path: "/learn/sql" });
		expect(meta.alternates).toEqual({ canonical: "/learn/sql" });
		expect(meta.openGraph).toMatchObject({ title: "T", description: "D", url: "/learn/sql", siteName: "Renfy", images: [{ url: "/opengraph-image", width: 1200, height: 630 }] });
		// A page with its own picture file leaves the picture to that file.
		expect(pageMeta({ title: "T", description: "D", path: "/learn/sql", ownPicture: true }).openGraph).not.toHaveProperty("images");
	});
});

describe("public track pages", () => {
	it("has one page for every track in the library, at its own address", () => {
		expect(LEARN_PAGES.map((p) => p.id).sort()).toEqual(LIBRARY.map((t) => t.id).sort());
		expect(new Set(LEARN_PAGES.map((p) => p.slug)).size).toBe(LEARN_PAGES.length);
		for (const p of LEARN_PAGES) expect(p.slug).toMatch(/^[a-z][a-z-]*[a-z]$/);
	});

	it("takes each page's address, heading and owner from the track's own listing, and its colours from its id", () => {
		for (const t of LIBRARY) {
			const p = LEARN_PAGES.find((x) => x.id === t.id)!;
			expect(p.slug).toBe(t.listing!.slug);
			expect(p.heading).toBe(t.listing!.heading);
			expect(p.subject).toBe(t.listing!.subject);
			expect(p.book).toBe(trackColor(t.id));
			expect(p.tint.length).toBeGreaterThan(0);
			expect(p.level).toBe(t.level);
			expect(p.prerequisites ?? null).toBe(t.prerequisites ?? null);
		}
	});

	it("groups the index by shelf with the level shown", () => {
		const shelves = learnShelves();
		expect(shelves.flatMap((g) => g.pages)).toHaveLength(LEARN_PAGES.length);
		const { container } = render(<LearnIndex config={config()} />);
		const heads = [...container.querySelectorAll(".lp-shelf h2")].map((h) => h.textContent);
		expect(heads).toEqual(shelves.map((g) => g.label));
		for (const p of LEARN_PAGES) {
			const card = container.querySelector<HTMLElement>(`a.lp-card[href="/learn/${p.slug}"]`)!;
			expect(card.textContent).toContain(p.subject);
			expect(card.querySelector(".tc-level")?.textContent).toBe(p.levelLabel);
		}
	});

	it("sends a retired track's address to /learn, unless a current track uses it", () => {
		expect(RETIRED_SLUGS).toEqual(["python", "sql", "git", "machine-learning", "statistics", "calculus", "linear-algebra"]);
		for (const slug of RETIRED_SLUGS) expect(isRetiredSlug(slug)).toBe(!learnPage(slug));
		expect(isRetiredSlug("python")).toBe(true);
		expect(isRetiredSlug("nope")).toBe(false);
		for (const p of LEARN_PAGES) expect(isRetiredSlug(p.slug)).toBe(false);
	});

	it("names none of the retired tracks and no fixed number on the public pages", () => {
		const names = LEARN_PAGES.map((p) => p.subject).join(" ");
		expect(names).not.toMatch(/Python|SQL|Git\b|Calculus|Statistics/);
		const { container } = render(<Landing config={config()} />);
		expect(container.textContent).not.toMatch(/\b(eleven|ready-made)\b/i);
		expect(llmsText(BASE, config(), LEARN_PAGES)).not.toMatch(/ready-made|eleven/i);
	});

	it("is built from the track itself, so the numbers match the app", () => {
		const first = LEARN_PAGES[0]!;
		const track = LIBRARY.find((t) => t.id === first.id)!;
		expect(first.count).toBe(track.sections.length);
		expect(first.chapters.reduce((n, c) => n + c.sections.length, 0)).toBe(track.sections.length);
		expect(first.weeks).toBe(Math.ceil(track.sections.length / 3));
		expect(first.materials[0]).toMatchObject({ title: track.materials[0]!.title, free: true, url: track.materials[0]!.url });
		expect(learnPage(first.slug)).toBe(first);
		expect(LEARN_PAGES.find((p) => p.id === "algos")!.unit).toBe("problem");
		expect(learnPage("nope")).toBeUndefined();
		expect(learnPath("d2l")).toBe("/learn/deep-learning");
		expect(learnPath("nope")).toBeNull();
	});

	it("writes a description and honest questions for every track", () => {
		for (const p of LEARN_PAGES) {
			expect(p.description.length).toBeGreaterThan(60);
			expect(p.description.length).toBeLessThan(260);
			expect(p.questions).toHaveLength(5);
			const text = JSON.stringify(p);
			expect(text).not.toContain("undefined");
			expect(text).not.toContain("null and");
			// The material belongs to someone else: every page says so.
			expect(p.questions.some((q) => q.q.startsWith("Is Renfy connected to") && q.a.startsWith("No."))).toBe(true);
		}
		expect(listWords(["A"])).toBe("A");
		expect(listWords(["A", "B", "C"])).toBe("A, B and C");
	});

	it("links every track card on the home page to a page that exists", () => {
		for (const t of TRACKS) expect(learnPage(t.slug), t.name).toBeDefined();
		const { container } = render(<Landing config={config()} />);
		const hrefs = [...container.querySelectorAll("a.tk")].map((a) => a.getAttribute("href"));
		expect(hrefs).toHaveLength(TRACKS.length);
		expect(hrefs).toEqual(TRACKS.map((t) => `/learn/${t.slug}`));
		expect(TRACKS.length).toBeLessThanOrEqual(LEARN_PAGES.length);
	});

	it("shows one track: the plan, the material at its source, questions and structured data", () => {
		const page = LEARN_PAGES.find((p) => p.id === "js")!;
		const { container } = render(<LearnTrack config={config()} page={page} />);
		expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(page.heading);
		expect(screen.getByText(/Before you start/)).toBeTruthy();
		expect(screen.getByText(page.prerequisites!)).toBeTruthy();
		const m = page.materials[0]!;
		expect(screen.getAllByRole("link", { name: m.title })[0]!.getAttribute("href")).toBe(m.url);
		expect(screen.getByText("How long does it take?")).toBeTruthy();
		expect(screen.getByText(/Renfy does not copy this material/)).toBeTruthy();
		expect(screen.getAllByRole("link", { name: "Start the free trial" })[0]!.getAttribute("href")).toBe("/sign-up");
		// A handful of other tracks, the same shelf first, and the whole list one click away.
		expect(container.querySelectorAll(".lp-more a")).toHaveLength(Math.min(8, LEARN_PAGES.length - 1) + 1);

		const types = ldBlocks(container).map((b) => b["@type"]);
		expect(types).toEqual(["BreadcrumbList", "Course", "FAQPage"]);
		const course = ldBlocks(container)[1]!;
		expect(course.isBasedOn).toHaveLength(page.materials.length);
		expect(JSON.stringify(ldBlocks(container))).not.toMatch(/aggregateRating|reviewCount|ratingValue/);
	});

	it("follows how people can join, and lists every track on the index", () => {
		render(<LearnTrack config={config({ signups: "invite" })} page={LEARN_PAGES[0]!} />);
		expect(screen.getAllByRole("link", { name: "Ask for an invite" })[0]!.getAttribute("href")).toBe("/#request");
		cleanup();
		const { container } = render(<LearnIndex config={config()} />);
		expect(container.querySelectorAll("a.lp-card")).toHaveLength(LEARN_PAGES.length);
		for (const p of LEARN_PAGES) expect(screen.getByRole("link", { name: new RegExp(p.heading.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")) }).getAttribute("href")).toBe(`/learn/${p.slug}`);
	});
});

describe("what search engines and AI assistants read", () => {
	it("lists the public pages in the sitemap and none of the private ones", () => {
		const paths = sitemapPaths(true).map((p) => p.path);
		expect(paths).toEqual(expect.arrayContaining(["/", "/learn", ...LEARN_PAGES.map((p) => `/learn/${p.slug}`), "/pricing"]));
		expect(paths).toHaveLength(LEARN_PAGES.length + 3);
		expect(sitemapPaths(false).map((p) => p.path)).not.toContain("/pricing");
		for (const path of paths) expect(PRIVATE_PATHS.some((p) => path === p || path.startsWith(p.endsWith("/") ? p : `${p}/`))).toBe(false);
		expect(PRIVATE_PATHS).toEqual(expect.arrayContaining(["/api/", "/today", "/settings"]));
	});

	it("describes Renfy plainly in llms.txt", () => {
		const text = llmsText(BASE, config({ sourceUrl: "https://example.com/repo" }), LEARN_PAGES);
		expect(text.startsWith("# Renfy\n\n> ")).toBe(true);
		for (const p of LEARN_PAGES) expect(text).toContain(`(${BASE}/learn/${p.slug})`);
		expect(text).toContain("Steady at $19 a month");
		expect(text).toContain(`[Pricing](${BASE}/pricing)`);
		expect(text).toContain("https://example.com/repo");
		expect(text).not.toContain("undefined");

		const quiet = llmsText(BASE, config({ pricing: false }), LEARN_PAGES);
		expect(quiet).not.toContain("$19");
		expect(quiet).not.toContain("/pricing");
		expect(quiet).toContain("Renfy is free to use, with no card.");
		expect(quiet).not.toMatch(/\btrial\b/i);
	});

	it("says in structured data only what the pages say", () => {
		expect(ldText({ a: "</script><script>alert(1)" })).not.toContain("<");
		const priced = appLd(PLAN_FACTS, true, BASE);
		expect((priced.offers as unknown[]).length).toBe(PLAN_FACTS.length);
		const hidden = appLd(PLAN_FACTS, false, BASE);
		expect(hidden.offers).toEqual([{ "@type": "Offer", name: "Free", price: "0", priceCurrency: "USD", description: "Free to use" }]);
		expect(JSON.stringify(hidden)).not.toMatch(/trial/i);
		const freeCourse = courseLd({ name: "N", description: "D", path: "/learn/x", hours: 1, materials: [] }, BASE, false);
		expect(freeCourse.offers).toEqual({ "@type": "Offer", category: "Free", price: "0", priceCurrency: "USD", description: "Free to use" });
		expect(JSON.stringify(hidden)).not.toContain('"19"');
		expect(organizationLd("https://example.com/repo", BASE)).toMatchObject({ "@type": "Organization", url: `${BASE}/`, sameAs: ["https://example.com/repo"] });
		expect(organizationLd(null, BASE)).not.toHaveProperty("sameAs");
		expect(breadcrumbLd([{ name: "Renfy", path: "/" }], BASE).itemListElement).toEqual([{ "@type": "ListItem", position: 1, name: "Renfy", item: `${BASE}/` }]);
		const faq = faqLd(LANDING_QUESTIONS) as { mainEntity: Array<{ name: string }> };
		expect(faq.mainEntity.map((q) => q.name)).toEqual(LANDING_QUESTIONS.map((q) => q.q));
		expect(courseLd({ name: "N", description: "D", path: "/learn/x", hours: 0.2, materials: [] }, BASE)).toMatchObject({ url: `${BASE}/learn/x`, hasCourseInstance: { courseWorkload: "PT1H" } });
	});

	it("puts the home page's questions on the page and in its structured data", () => {
		const { container } = render(<Landing config={config()} />);
		for (const { q } of LANDING_QUESTIONS) expect(screen.getByText(q)).toBeTruthy();
		const types = ldBlocks(container).map((b) => b["@type"]);
		expect(types).toEqual(["Organization", "WebSite", "SoftwareApplication", "FAQPage"]);
	});
});

describe("free mode copy", () => {
	it("says Renfy is free in every question, and never mentions a trial", () => {
		for (const { a } of landingQuestions(false)) expect(a).not.toMatch(/trial/i);
		expect(landingQuestions(false).some(({ a }) => /free to use/.test(a))).toBe(true);
		for (const p of LEARN_PAGES) for (const { a } of learnQuestions(p, false)) expect(a).not.toMatch(/trial/i);
		expect(learnQuestions(LEARN_PAGES[0]!, true).some(({ a }) => /7-day free trial/.test(a))).toBe(true);
	});

	it("keeps today's wording when pricing is on", () => {
		expect(landingQuestions(true)).toEqual(LANDING_QUESTIONS);
		expect(landingQuestions(true).some(({ a }) => /7-day free trial/.test(a))).toBe(true);
	});

	it("renders a track page with no trial in free mode", () => {
		const { container } = render(<LearnTrack config={config({ pricing: false })} page={LEARN_PAGES[0]!} />);
		expect(container.textContent).not.toMatch(/trial/i);
		expect(container.textContent).toContain("Start learning, free");
		expect(JSON.stringify(ldBlocks(container))).not.toMatch(/trial/i);
	});
});
