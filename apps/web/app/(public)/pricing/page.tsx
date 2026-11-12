import type { Metadata } from "next";
import { Pricing } from "@/components/marketing/pricing";
import { fetchPublicConfig } from "@/components/marketing/config";

export const metadata: Metadata = {
	title: { absolute: "Renfy prices: try free for 7 days" },
	description: "Renfy plans: a 7-day free trial, then Steady, Daily or Own key. About how many half-hour sessions each includes, and what happens when a month's tutoring is used up.",
};

export default async function Page() {
	return <Pricing config={await fetchPublicConfig()} />;
}
