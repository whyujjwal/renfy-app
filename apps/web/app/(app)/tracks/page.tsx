import type { Metadata } from "next";
import { TracksPage } from "@/components/tracks/tracks-page";

export const metadata: Metadata = { title: "Tracks" };

export default function Page() {
	return <TracksPage />;
}
