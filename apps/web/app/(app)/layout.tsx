import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AppGate } from "@/components/shell/app-gate";

// The signed-in app is private: nothing here belongs in a search result.
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function AppLayout({ children }: { children: ReactNode }) {
	return <AppGate>{children}</AppGate>;
}
