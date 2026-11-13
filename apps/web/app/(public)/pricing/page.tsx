import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Pricing } from "@/components/marketing/pricing";
import { fetchPublicConfig } from "@/components/marketing/config";
import { pageMeta } from "@/lib/site";

export const metadata: Metadata = pageMeta({
	title: "Renfy prices: try free for 7 days",
	description: "Renfy plans: a 7-day free trial, then Steady, Daily or Your own AI. About how many half-hour sessions each includes, and what happens when a month's tutoring is used up.",
	path: "/pricing",
});

export default async function Page() {
	const config = await fetchPublicConfig();
	// While Renfy is free there are no plans to show. An old link to this page lands on the home page.
	if (!config.pricing) redirect("/");
	return <Pricing config={config} />;
}
