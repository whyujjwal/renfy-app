import type { Metadata } from "next";
import { Landing } from "@/components/marketing/landing";
import { fetchPublicConfig } from "@/components/marketing/config";
import { pageMeta } from "@/lib/site";

export const metadata: Metadata = pageMeta({
	title: "Renfy: three sets a day, and what you learn stays",
	description:
		"Try one set of Renfy on this page, no sign-up. A short daily workout for anything you want to learn, with a patient tutor and reviews that bring it back just before you would forget.",
	path: "/",
});

export default async function Page() {
	return <Landing config={await fetchPublicConfig()} />;
}
