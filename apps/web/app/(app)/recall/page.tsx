import type { Metadata } from "next";
import { RecallPage } from "@/components/recall/recall-view";

export const metadata: Metadata = { title: "Recall" };

export default function Page() {
	return <RecallPage />;
}
