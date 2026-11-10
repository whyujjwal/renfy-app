import type { Metadata } from "next";
import { Bricolage_Grotesque, Instrument_Sans, JetBrains_Mono, Source_Sans_3 } from "next/font/google";
import Script from "next/script";
import "katex/dist/katex.min.css";
import "./globals.css";
import { AppShell, SidebarProvider } from "@/components/sidebar";
import { ActivityProvider } from "@/components/activity-dock";
import { ServerEventsProvider } from "@/components/server-events";
import { AppearanceProvider } from "@/components/settings/appearance";
import UpdateBanner from "@/components/update-banner";
import { readSettingsRecord } from "@/src/server";
import { themeClassFor } from "@/src/core";

// RENFY mind gym: Instrument Sans for the interface, Bricolage Grotesque for
// titles, Source Sans 3 for lesson reading (the plan diagram's text metrics
// are fitted to it), JetBrains Mono for code.
const ui = Instrument_Sans({ subsets: ["latin"], variable: "--font-instrument" });
const display = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-bricolage", axes: ["opsz"] });
const reading = Source_Sans_3({ subsets: ["latin"], variable: "--font-sans3" });
const code = JetBrains_Mono({ subsets: ["latin"], variable: "--font-jetbrains" });

export const metadata: Metadata = {
	title: "Renfy",
	description: "Study hard things with an AI tutor that remembers what you know.",
};

/** Mode "system" follows the OS before first paint (no flash of the wrong theme). */
const SYSTEM_MODE_SCRIPT =
	"(function(){var d=document.documentElement;if(!d.classList.contains('renfy-system'))return;" +
	"var m=window.matchMedia('(prefers-color-scheme: dark)').matches;d.classList.add(m?'dark':'light');})();";

export default function RootLayout({ children }: { children: React.ReactNode }) {
	// The mode is server-rendered from the settings record, so a light-mode
	// learner never sees a dark flash on load.
	const theme = themeClassFor(readSettingsRecord()?.appearance?.mode);
	return (
		<html
			lang="en"
			suppressHydrationWarning
			className={`${theme} ${ui.variable} ${display.variable} ${reading.variable} ${code.variable}`}
		>
			<body className="min-h-dvh antialiased">
			<Script id="renfy-system-mode" strategy="beforeInteractive">{SYSTEM_MODE_SCRIPT}</Script>
			{/* The notification channel rides OUTSIDE everything: sidebar, dock,
				 and pages all subscribe as the polls retire (push S3, 2026-10-02). */}
			<ServerEventsProvider>
				<AppearanceProvider>
					<SidebarProvider>
						<ActivityProvider>
							<AppShell>{children}</AppShell>
						</ActivityProvider>
					</SidebarProvider>
				</AppearanceProvider>
			</ServerEventsProvider>
			{/* Auto-update banner (Wave C): fixed card, Electron-only pushes. */}
			<UpdateBanner />
		</body>
		</html>
	);
}
