import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { fontClasses } from "./fonts";
import { THEME_SCRIPT } from "@/lib/theme";
import { SITE_NAME, siteUrl } from "@/lib/site";
import { Providers } from "./providers";
import "katex/dist/katex.min.css";
import "./globals.css";

export const metadata: Metadata = {
	// Full addresses for canonical links and link previews come from SITE_URL.
	metadataBase: new URL(siteUrl()),
	applicationName: SITE_NAME,
	title: { default: "Renfy", template: "%s - Renfy" },
	description: "Learn hard subjects properly, with a patient tutor that teaches the best free material from where you are.",
	openGraph: { type: "website", siteName: SITE_NAME, locale: "en_US" },
	twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
	width: "device-width",
	initialScale: 1,
	themeColor: [
		{ media: "(prefers-color-scheme: light)", color: "#0593c6" },
		{ media: "(prefers-color-scheme: dark)", color: "#04618a" },
	],
};

export default function RootLayout({ children }: { children: ReactNode }) {
	return (
		<html lang="en" suppressHydrationWarning className={fontClasses}>
			<head>
				<script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
			</head>
			<body>
				<Providers>{children}</Providers>
			</body>
		</html>
	);
}
