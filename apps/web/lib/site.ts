import type { Metadata } from "next";

/**
 * The public address of this Renfy, with no trailing slash. Search engines, link
 * previews and AI assistants need full addresses, so set SITE_URL (for example
 * https://renfy.org) when you build and when you run the web app.
 */
export function siteUrl(raw: string | undefined = process.env.SITE_URL): string {
	const text = (raw ?? "").trim();
	if (text) {
		try {
			const u = new URL(text);
			if (u.protocol === "https:" || u.protocol === "http:") return u.origin;
		} catch {
			// fall through to the local address
		}
	}
	return "http://localhost:3000";
}

/** A full address for a path on this site ("/learn/javascript"). */
export function absoluteUrl(path: string, base: string = siteUrl()): string {
	return `${base}${path.startsWith("/") ? path : `/${path}`}`;
}

export const SITE_NAME = "Renfy";

/** One sentence that says what Renfy is, used wherever a machine asks. */
export const SITE_SUMMARY =
	"Renfy is a study app with a patient AI tutor. You pick a track built on free books, lectures and papers, or have one built for your goal. The tutor finds out what you already know, teaches one step at a time and checks your reasoning, and a knowledge graph carries what you learned into later sessions.";

/**
 * The metadata of one public page: its own title and description, the one address
 * search engines should keep for it, and what a shared link shows.
 */
export function pageMeta(p: { title: string; description: string; path: string; ownPicture?: boolean }): Metadata {
	// A page that sets its own openGraph block replaces the whole inherited one, picture included,
	// so the site-wide picture (app/opengraph-image.tsx) is named again here. A page with its own
	// opengraph-image file next to it says so with ownPicture, and that file is used instead.
	const images = p.ownPicture ? {} : { images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: SITE_PICTURE_ALT }] };
	return {
		title: { absolute: p.title },
		description: p.description,
		alternates: { canonical: p.path },
		openGraph: { type: "website", siteName: SITE_NAME, locale: "en_US", title: p.title, description: p.description, url: p.path, ...images },
		twitter: { card: "summary_large_image", title: p.title, description: p.description, ...images },
	};
}

export const SITE_PICTURE_ALT = "Renfy: learn hard subjects properly, with a patient tutor";
