import type { PlanFact } from "@renfy/core/pricing";
import { SITE_NAME, SITE_SUMMARY, absoluteUrl, siteUrl } from "./site";

/**
 * Structured data (schema.org JSON-LD): the same facts the pages show, in the
 * form search engines and AI assistants read. Nothing here may say more than
 * the page does: no ratings, no review counts, no user numbers.
 */
export type Ld = Record<string, unknown>;

const CONTEXT = "https://schema.org";
const orgId = (base: string) => `${base}/#org`;

export function organizationLd(sourceUrl: string | null = null, base: string = siteUrl()): Ld {
	return {
		"@context": CONTEXT,
		"@type": "Organization",
		"@id": orgId(base),
		name: SITE_NAME,
		url: `${base}/`,
		logo: absoluteUrl("/icon.svg", base),
		description: SITE_SUMMARY,
		...(sourceUrl ? { sameAs: [sourceUrl] } : {}),
	};
}

export function websiteLd(base: string = siteUrl()): Ld {
	return { "@context": CONTEXT, "@type": "WebSite", name: SITE_NAME, url: `${base}/`, description: SITE_SUMMARY, inLanguage: "en", publisher: { "@id": orgId(base) } };
}

/** Renfy as an app. Prices are listed only when the pricing page is switched on; otherwise Renfy is one free offer. */
export function appLd(plans: readonly PlanFact[], showPrices: boolean, base: string = siteUrl()): Ld {
	const free: Ld = { "@type": "Offer", name: "Free", price: "0", priceCurrency: "USD", description: "Free to use" };
	const offers = showPrices
		? plans.map((p) => ({
				"@type": "Offer",
				name: p.name,
				price: String(p.monthly),
				priceCurrency: "USD",
				description: p.monthly === 0 ? p.sessions : `${p.sessions}, billed monthly`,
				url: absoluteUrl("/pricing", base),
			}))
		: [free];
	return {
		"@context": CONTEXT,
		"@type": "SoftwareApplication",
		name: SITE_NAME,
		url: `${base}/`,
		applicationCategory: "EducationalApplication",
		operatingSystem: "Web",
		description: SITE_SUMMARY,
		publisher: { "@id": orgId(base) },
		offers,
	};
}

export function faqLd(questions: ReadonlyArray<{ q: string; a: string }>): Ld {
	return {
		"@context": CONTEXT,
		"@type": "FAQPage",
		mainEntity: questions.map(({ q, a }) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
	};
}

export function breadcrumbLd(items: ReadonlyArray<{ name: string; path: string }>, base: string = siteUrl()): Ld {
	return {
		"@context": CONTEXT,
		"@type": "BreadcrumbList",
		itemListElement: items.map((it, i) => ({ "@type": "ListItem", position: i + 1, name: it.name, item: absoluteUrl(it.path, base) })),
	};
}

export interface CourseFacts {
	name: string;
	description: string;
	path: string;
	hours: number;
	materials: ReadonlyArray<{ title: string; author: string | null; url: string }>;
}

/** One track as a course. `isBasedOn` names the free material it follows, which Renfy does not own. */
export function courseLd(c: CourseFacts, base: string = siteUrl(), pricing = true): Ld {
	return {
		"@context": CONTEXT,
		"@type": "Course",
		name: c.name,
		description: c.description,
		url: absoluteUrl(c.path, base),
		inLanguage: "en",
		provider: { "@type": "Organization", "@id": orgId(base), name: SITE_NAME, url: `${base}/` },
		hasCourseInstance: { "@type": "CourseInstance", courseMode: "Online", courseWorkload: `PT${Math.max(1, Math.round(c.hours))}H` },
		offers: pricing
			? { "@type": "Offer", category: "Subscription", price: "0", priceCurrency: "USD", description: "7-day free trial, then a monthly plan" }
			: { "@type": "Offer", category: "Free", price: "0", priceCurrency: "USD", description: "Free to use" },
		isBasedOn: c.materials.map((m) => ({ "@type": "CreativeWork", name: m.title, url: m.url, ...(m.author ? { author: m.author } : {}) })),
	};
}

export function itemListLd(items: ReadonlyArray<{ name: string; path: string }>, base: string = siteUrl()): Ld {
	return {
		"@context": CONTEXT,
		"@type": "ItemList",
		itemListElement: items.map((it, i) => ({ "@type": "ListItem", position: i + 1, name: it.name, url: absoluteUrl(it.path, base) })),
	};
}

/** The text of a JSON-LD script tag. `<` is escaped so no value can close the tag. */
export function ldText(data: Ld | Ld[]): string {
	return JSON.stringify(data).replace(/</g, "\\u003c");
}
