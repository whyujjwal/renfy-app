import { OG_SIZE, OG_TYPE, ogCard } from "@/lib/og";

export const alt = "Renfy: learn hard subjects properly, with a patient tutor";
export const size = OG_SIZE;
export const contentType = OG_TYPE;

export default function Image() {
	return ogCard({ label: "Tracks and a patient tutor", title: "Learn hard subjects properly.", foot: "Tracks on free material, and a tutor that starts where you are" });
}
