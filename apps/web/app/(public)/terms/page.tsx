import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { fetchPublicConfig } from "@/components/marketing/config";
import { LegalPage } from "@/components/marketing/legal";
import { termsDoc } from "@/components/marketing/legal-data";
import { legalFacts } from "@/lib/legal";
import { pageMeta } from "@/lib/site";

export const metadata: Metadata = pageMeta({
	title: "Terms | Renfy",
	description: "The agreement between you and whoever runs this Renfy, in plain words.",
	path: "/terms",
});

// Who runs Renfy is read when the page is asked for, not when it is built, so one build works for any owner.
export const dynamic = "force-dynamic";

export default async function Page() {
	// Not a page until the owner has said who runs this Renfy and how to reach them.
	const facts = legalFacts();
	if (!facts) notFound();
	const config = await fetchPublicConfig();
	return <LegalPage doc={termsDoc(facts, config)} facts={facts} config={config} />;
}
