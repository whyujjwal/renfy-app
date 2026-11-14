import { ImageResponse } from "next/og";
import { profileCardElement } from "@/lib/profile-og";
import { OG_SIZE, OG_TYPE, ogCard } from "@/lib/og";
import { handleOf, loadProfile } from "@/lib/public-profile";

export const dynamic = "force-dynamic";
export const alt = "A learner's page on Renfy";
export const size = OG_SIZE;
export const contentType = OG_TYPE;

export default async function Image({ params }: { params: Promise<{ handle: string }> }) {
	const handle = await handleOf(params);
	const loaded = await loadProfile(handle);
	// A private or unknown page gets the site's own picture, so it says nothing about anyone.
	if (loaded.kind !== "ok") return ogCard({ label: "Tracks and a patient tutor", title: "Learn hard subjects properly.", foot: "Tracks on free material, and a tutor that starts where you are" });
	return new ImageResponse(profileCardElement(loaded.profile, handle), OG_SIZE);
}
