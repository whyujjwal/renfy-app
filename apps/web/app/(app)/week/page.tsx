import { Suspense } from "react";
import type { Metadata } from "next";
import { WeekPage } from "@/components/week/week-view";

export const metadata: Metadata = { title: "This week in review" };

export default function Page() {
	return (
		<Suspense fallback={null}>
			<WeekPage />
		</Suspense>
	);
}
