import { LEARN_PAGES } from "@/components/marketing/learn-data";

/**
 * The signed-in app and the API: nothing there for a search engine or an AI
 * crawler, and every page redirects to sign-in anyway. Public pages (home,
 * pricing, /learn) stay open to all of them. Profiles are left out of this list
 * on purpose: they carry their own "noindex", which a crawler can only obey if
 * it is allowed to read the page.
 */
export const PRIVATE_PATHS = ["/api/", "/today", "/chat/", "/tracks", "/notebook", "/recall", "/cards", "/graph", "/background", "/progress", "/week", "/profile", "/settings", "/welcome", "/forgot-password", "/reset-password"];

/** Every public page worth finding. The pricing page is listed only while it is switched on, and the legal pages only once the owner is named. */
export function sitemapPaths(pricing: boolean, legal = false): Array<{ path: string; priority: number }> {
	return [
		{ path: "/", priority: 1 },
		{ path: "/learn", priority: 0.9 },
		...LEARN_PAGES.map((p) => ({ path: `/learn/${p.slug}`, priority: 0.8 })),
		...(pricing ? [{ path: "/pricing", priority: 0.7 }] : []),
		...(legal ? [{ path: "/privacy", priority: 0.3 }, { path: "/terms", priority: 0.3 }] : []),
	];
}
