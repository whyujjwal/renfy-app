import type { Metadata } from "next";
import { TodayPage } from "@/components/today";

export const metadata: Metadata = { title: "Today" };

export default function Page() {
	return <TodayPage />;
}
