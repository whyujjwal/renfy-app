import type { Metadata } from "next";
import { ImportPage } from "@/components/tracks/import";

export const metadata: Metadata = { title: "Import a list" };

export default function Page() {
	return <ImportPage />;
}
