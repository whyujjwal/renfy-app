"use client";

import { useRouter } from "next/navigation";
import { CommunityTracksPage } from "./community";

/** /tracks/community: opens a track after adding it, like the Tracks page does. */
export function CommunityTracksRoute() {
	const router = useRouter();
	return <CommunityTracksPage onOpen={(id) => router.push(`/tracks/${encodeURIComponent(id)}`)} />;
}
