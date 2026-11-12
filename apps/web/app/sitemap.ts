import type { MetadataRoute } from "next";
import { fetchPublicConfig } from "@/components/marketing/config";
import { legalFacts } from "@/lib/legal";
import { sitemapPaths } from "@/lib/public-paths";
import { absoluteUrl, siteUrl } from "@/lib/site";

// Read SITE_URL when asked, not when built, so one build works at any address.
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
	const config = await fetchPublicConfig();
	const base = siteUrl();
	return sitemapPaths(config.pricing, legalFacts() !== null).map(({ path, priority }) => ({ url: absoluteUrl(path, base), changeFrequency: "weekly", priority }));
}
