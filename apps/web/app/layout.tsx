import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { fontClasses } from "./fonts";
import { THEME_SCRIPT } from "@/lib/theme";
import { Providers } from "./providers";
import "katex/dist/katex.min.css";
import "./globals.css";

export const metadata: Metadata = {
	title: { default: "Renfy", template: "%s - Renfy" },
	description: "A patient tutor, a daily workout and spaced reviews, so what you learn stays.",
};

export const viewport: Viewport = {
	width: "device-width",
	initialScale: 1,
	themeColor: [
		{ media: "(prefers-color-scheme: light)", color: "#fbfbf9" },
		{ media: "(prefers-color-scheme: dark)", color: "#131419" },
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
