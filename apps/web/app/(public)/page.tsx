import type { Metadata } from "next";
import { Landing } from "@/components/marketing/landing";
import { fetchPublicConfig } from "@/components/marketing/config";
import { pageMeta } from "@/lib/site";

export const metadata: Metadata = pageMeta({
	title: "Renfy: learn hard subjects properly, with a patient tutor",
	description:
		"Pick a track built on the best free books, lectures and papers, and learn it with a tutor that starts from what you know and checks your reasoning. Try a sample lesson on this page, no sign-up.",
	path: "/",
});

export default async function Page() {
	return <Landing config={await fetchPublicConfig()} />;
}
