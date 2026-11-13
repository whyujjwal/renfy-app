import { learnPage, plural } from "@/components/marketing/learn-data";
import { OG_SIZE, OG_TYPE, ogCard } from "@/lib/og";

export const alt = "A Renfy track: free material, taught one step at a time by a tutor";
export const size = OG_SIZE;
export const contentType = OG_TYPE;

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
	const { slug } = await params;
	const page = learnPage(slug);
	if (!page) return ogCard({ label: "Tracks", title: "Pick a track, or have one built.", foot: "Renfy" });
	return ogCard({
		label: `${page.subject} track`,
		title: page.heading,
		foot: `${plural(page.count, page.unit)}, taught one step at a time`,
	});
}
