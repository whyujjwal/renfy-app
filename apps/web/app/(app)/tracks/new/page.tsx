import type { Metadata } from "next";
import { Suspense } from "react";
import { Designer } from "@/components/tracks/designer";

export const metadata: Metadata = { title: "Plan a track" };

export default function Page() {
	return (
		<Suspense fallback={null}>
			<Designer />
		</Suspense>
	);
}
