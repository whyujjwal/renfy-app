import type { MetadataRoute } from "next";
import { PRIVATE_PATHS } from "@/lib/public-paths";
import { siteUrl } from "@/lib/site";

// Read SITE_URL when asked, not when built, so one build works at any address.
export const dynamic = "force-dynamic";

/** Public pages are open to every search engine and AI crawler; the signed-in app and the API are not. */
export default function robots(): MetadataRoute.Robots {
	const base = siteUrl();
	return {
		rules: [{ userAgent: "*", allow: "/", disallow: PRIVATE_PATHS }],
		sitemap: `${base}/sitemap.xml`,
		host: base,
	};
}
