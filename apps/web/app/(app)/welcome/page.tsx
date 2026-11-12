import type { Metadata } from "next";
import { WelcomeFlow } from "@/components/welcome";

export const metadata: Metadata = { title: "Welcome" };

export default function Page() {
	return <WelcomeFlow />;
}
