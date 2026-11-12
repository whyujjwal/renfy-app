import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { fetchPublicConfig } from "@/components/marketing/config";
import { LearnTrack } from "@/components/marketing/learn";
import { LEARN_PAGES, learnPage } from "@/components/marketing/learn-data";
import { pageMeta } from "@/lib/site";

type Props = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
	return LEARN_PAGES.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
	const { slug } = await params;
	const page = learnPage(slug);
	if (!page) return { title: "Track not found", robots: { index: false, follow: false } };
	return pageMeta({ title: `${page.heading} | Renfy`, description: page.description, path: `/learn/${page.slug}`, ownPicture: true });
}

export default async function Page({ params }: Props) {
	const { slug } = await params;
	const page = learnPage(slug);
	if (!page) notFound();
	return <LearnTrack config={await fetchPublicConfig()} page={page} />;
}
