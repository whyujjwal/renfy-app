import type { Metadata } from "next";
import { fetchPublicConfig } from "@/components/marketing/config";
import { LearnIndex } from "@/components/marketing/learn";
import { LEARN_PAGES, listWords } from "@/components/marketing/learn-data";
import { pageMeta } from "@/lib/site";

/** The names of a few tracks, from the library, for the page's description. */
function sampleNames(): string {
	const names = LEARN_PAGES.map((p) => p.subject.toLowerCase());
	return listWords(names.slice(0, 6));
}

export const metadata: Metadata = pageMeta({
	title: "Study plans for hard subjects, built on free material | Renfy",
	description: `${LEARN_PAGES.length} curated tracks built on free books, courses and videos, from ${sampleNames()} and more. One section a day, with a tutor and spaced reviews.`,
	path: "/learn",
});

export default async function Page() {
	return <LearnIndex config={await fetchPublicConfig()} />;
}
