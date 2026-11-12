import { OG_SIZE, OG_TYPE, ogCard } from "@/lib/og";

export const alt = "Renfy: three sets a day, and what you learn stays";
export const size = OG_SIZE;
export const contentType = OG_TYPE;

export default function Image() {
	return ogCard({ label: "A gym for thinking and learning", title: "Three sets a day. What you learn stays.", foot: "A patient tutor, a daily workout and spaced reviews" });
}
