import type { Metadata } from "next";
import { CommunityTracksRoute } from "@/components/tracks/community-route";

export const metadata: Metadata = { title: "Community tracks" };

export default function Page() {
	return <CommunityTracksRoute />;
}
