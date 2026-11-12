import type { Metadata } from "next";
import { NotebookPage } from "@/components/notebook/notebook-view";

export const metadata: Metadata = { title: "Notebook" };

export default function Page() {
	return <NotebookPage />;
}
