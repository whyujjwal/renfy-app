import type { Metadata } from "next";
import { GraphPage } from "@/components/graph/graph-page";

export const metadata: Metadata = { title: "Knowledge graph" };

export default function Page() {
	return <GraphPage />;
}
