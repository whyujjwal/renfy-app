import type { Metadata } from "next";
import { TrackPage } from "@/components/tracks/track-page";

export const metadata: Metadata = { title: "Track" };

/** A track's Overview. */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
	const { id } = await params;
	return <TrackPage id={id} page="overview" />;
}
