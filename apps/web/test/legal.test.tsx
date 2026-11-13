import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import type { PublicConfig } from "@renfy/core/contract";
import { legalFacts, type LegalFacts } from "@/lib/legal";
import { privacyDoc, termsDoc, type LegalDoc } from "@/components/marketing/legal-data";
import { LegalPage } from "@/components/marketing/legal";
import { SiteFrame } from "@/components/marketing/chrome";
import { sitemapPaths } from "@/lib/public-paths";

vi.mock("next/link", () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));
vi.mock("next/navigation", () => ({
	notFound: () => {
		throw new Error("NEXT_NOT_FOUND");
	},
}));
vi.mock("@/components/marketing/config", async (orig) => ({
	...(await orig<typeof import("@/components/marketing/config")>()),
	fetchPublicConfig: vi.fn(async () => ({ signups: "open", pricing: false, stripeEnabled: false, googleSignIn: false, sourceUrl: null, plans: [] })),
}));

afterEach(() => {
	cleanup();
	vi.unstubAllEnvs();
});

const config = (over: Partial<PublicConfig> = {}): PublicConfig => ({ signups: "open", pricing: false, stripeEnabled: false, googleSignIn: false, sourceUrl: null, plans: [], ...over });
const facts: LegalFacts = { operator: "Example Learning Ltd", contact: "hello@example.com", law: "England and Wales", hosting: null, minAge: 16 };
const textOf = (doc: LegalDoc) => [doc.lede, ...doc.short, ...doc.sections.flatMap((s) => [s.title, ...s.body.flatMap((b) => (typeof b === "string" ? [b] : b.list))])].join("\n");

/**
 * The terms and privacy pages are only public once the owner has said who runs Renfy and how to reach
 * them. What they say follows what the app does: nothing about payments while Renfy is free, and so on.
 */
describe("who runs Renfy", () => {
	it("is unknown until the owner sets a name and a contact address", () => {
		expect(legalFacts({})).toBeNull();
		expect(legalFacts({ LEGAL_OPERATOR: "Example Learning Ltd" })).toBeNull();
		expect(legalFacts({ LEGAL_OPERATOR: "  ", LEGAL_CONTACT: "hello@example.com" })).toBeNull();
		// A contact that is not an email address cannot be written to.
		expect(legalFacts({ LEGAL_OPERATOR: "Example Learning Ltd", LEGAL_CONTACT: "call us" })).toBeNull();
	});

	it("reads the name, contact, law, hosting and youngest age", () => {
		expect(legalFacts({ LEGAL_OPERATOR: " Example Learning Ltd ", LEGAL_CONTACT: " hello@example.com " })).toEqual({ operator: "Example Learning Ltd", contact: "hello@example.com", law: null, hosting: null, minAge: 16 });
		expect(legalFacts({ LEGAL_OPERATOR: "A", LEGAL_CONTACT: "a@b.co", LEGAL_LAW: "India", LEGAL_HOSTING: "Google Cloud", LEGAL_MIN_AGE: "13" })).toMatchObject({ law: "India", hosting: "Google Cloud", minAge: 13 });
		// A youngest age that makes no sense falls back to 16.
		expect(legalFacts({ LEGAL_OPERATOR: "A", LEGAL_CONTACT: "a@b.co", LEGAL_MIN_AGE: "zero" })?.minAge).toBe(16);
	});
});

describe("the privacy page", () => {
	it("says that sharing a track shows its title, description, sections, links and the learner's name to other learners", () => {
		const doc = privacyDoc(facts, config());
		const section = doc.sections.find((x) => x.id === "sharing")!;
		expect(section.title).toBe("Sharing a track");
		const text = textOf({ ...doc, lede: "", short: [], sections: [section] });
		expect(text).toContain("When you share a track with the community, its title, description, sections and links, and your name, are visible to other learners once it is approved.");
		expect(text).toMatch(/progress, takeaways and sessions are never shared/i);
		expect(text).toMatch(/withdraw/i);
	});

	it("names who runs Renfy, where sessions go, and how to download or delete everything", () => {
		const text = textOf(privacyDoc(facts, config()));
		expect(text).toContain("Example Learning Ltd");
		expect(text).toContain("hello@example.com");
		expect(text).toContain("Anthropic");
		expect(text).toMatch(/download/i);
		expect(text).toMatch(/delete your account/i);
		expect(text).toMatch(/no advertising/i);
	});

	it("says nothing about payments or Google while those are off, and names them when on", () => {
		const free = textOf(privacyDoc(facts, config()));
		expect(free).not.toMatch(/Stripe|card number|payment/i);
		expect(free).not.toContain("Google");
		const paid = textOf(privacyDoc(facts, config({ pricing: true, stripeEnabled: true, googleSignIn: true })));
		expect(paid).toContain("Stripe");
		expect(paid).toContain("Google");
	});

	it("names the hosting provider only when the owner has said who it is", () => {
		expect(textOf(privacyDoc(facts, config()))).toContain("a cloud hosting provider");
		expect(textOf(privacyDoc({ ...facts, hosting: "Google Cloud" }, config()))).toContain("Google Cloud");
	});
});

describe("the terms page", () => {
	it("says Renfy is free while it is, the youngest age, and that the tutor can be wrong", () => {
		const text = textOf(termsDoc(facts, config()));
		expect(text).toMatch(/free/i);
		expect(text).not.toMatch(/trial|Stripe/i);
		expect(text).toContain("16");
		expect(text).toMatch(/can be wrong/i);
	});

	it("names the governing law only when the owner has set it", () => {
		expect(textOf(termsDoc(facts, config()))).toContain("England and Wales");
		expect(textOf(termsDoc({ ...facts, law: null }, config()))).not.toMatch(/governed by/i);
	});

	it("points to the pricing page when plans are on", () => {
		expect(textOf(termsDoc(facts, config({ pricing: true })))).toMatch(/pricing page/i);
	});
});

describe("a legal page on the site", () => {
	it("shows the title, the short version, every section, and a way to write to the owner", () => {
		const doc = privacyDoc(facts, config());
		render(<LegalPage doc={doc} facts={facts} config={config()} />);
		expect(screen.getByRole("heading", { level: 1, name: doc.title })).toBeTruthy();
		const short = screen.getByRole("region", { name: "In short" });
		expect(within(short).getAllByRole("listitem")).toHaveLength(doc.short.length);
		for (const s of doc.sections) expect(screen.getByRole("heading", { level: 2, name: s.title })).toBeTruthy();
		expect(screen.getAllByRole("link", { name: "hello@example.com" })[0]!.getAttribute("href")).toBe("mailto:hello@example.com");
	});
});

describe("the pages themselves", () => {
	it("do not exist until the owner is named, then show the words", async () => {
		const { default: PrivacyPage } = await import("@/app/(public)/privacy/page");
		const { default: TermsPage } = await import("@/app/(public)/terms/page");
		await expect(PrivacyPage()).rejects.toThrow("NEXT_NOT_FOUND");
		await expect(TermsPage()).rejects.toThrow("NEXT_NOT_FOUND");

		vi.stubEnv("LEGAL_OPERATOR", "Example Learning Ltd");
		vi.stubEnv("LEGAL_CONTACT", "hello@example.com");
		render(await TermsPage());
		expect(screen.getByRole("heading", { level: 1, name: "Terms" })).toBeTruthy();
		expect(screen.getByText(/between you and Example Learning Ltd/)).toBeTruthy();
	});
});

describe("links to the legal pages", () => {
	it("are in the site's footer and the sitemap only once the owner is named", () => {
		const { unmount } = render(<SiteFrame config={config()} page="landing">{null}</SiteFrame>);
		expect(screen.queryByRole("link", { name: "Privacy" })).toBeNull();
		expect(sitemapPaths(false, false).map((p) => p.path)).not.toContain("/privacy");
		unmount();

		vi.stubEnv("LEGAL_OPERATOR", "Example Learning Ltd");
		vi.stubEnv("LEGAL_CONTACT", "hello@example.com");
		render(<SiteFrame config={config()} page="landing">{null}</SiteFrame>);
		expect(screen.getByRole("link", { name: "Privacy" }).getAttribute("href")).toBe("/privacy");
		expect(screen.getByRole("link", { name: "Terms" }).getAttribute("href")).toBe("/terms");
		expect(sitemapPaths(false, true).map((p) => p.path)).toEqual(expect.arrayContaining(["/privacy", "/terms"]));
	});
});
