import { fetchPublicConfig } from "@/components/marketing/config";
import { LEARN_PAGES } from "@/components/marketing/learn-data";
import { llmsText } from "@/lib/llms";
import { siteUrl } from "@/lib/site";

// Read SITE_URL when asked, not when built, so one build works at any address.
export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
	const config = await fetchPublicConfig();
	return new Response(llmsText(siteUrl(), config, LEARN_PAGES), {
		headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=3600", "x-content-type-options": "nosniff" },
	});
}
