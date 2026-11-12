import type { Metadata } from "next";
import { BackgroundPage } from "@/components/background/background-view";

export const metadata: Metadata = { title: "Background agents" };

export default function Page() {
	return <BackgroundPage />;
}
