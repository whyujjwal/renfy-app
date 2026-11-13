import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import type { ReactNode } from "react";
import { Providers } from "./providers";
import "./globals.css";

const display = localFont({
	src: "../../../packages/tokens/assets/site/instrument.woff2",
	weight: "400 700",
	variable: "--font-display",
	display: "swap",
});
const ui = localFont({
	src: "../../../packages/tokens/assets/site/instrument.woff2",
	weight: "400 700",
	variable: "--font-ui",
	display: "swap",
});
const mono = localFont({
	src: "../../../packages/tokens/assets/site/mono.woff2",
	weight: "100 800",
	variable: "--font-mono",
	display: "swap",
});

export const metadata: Metadata = { title: "Renfy admin", description: "How people use Renfy." };
export const viewport: Viewport = { width: "device-width", initialScale: 1 };

// Applies the saved theme before first paint so there is no flash.
const themeScript = `try{var t=localStorage.getItem("renfy-admin-theme");if(t==="light"||t==="dark")document.documentElement.classList.add(t)}catch(e){}`;

export default function RootLayout({ children }: { children: ReactNode }) {
	return (
		<html lang="en" className={`${display.variable} ${ui.variable} ${mono.variable}`} suppressHydrationWarning>
			<head>
				<script dangerouslySetInnerHTML={{ __html: themeScript }} />
			</head>
			<body className="min-h-dvh">
				<Providers>{children}</Providers>
			</body>
		</html>
	);
}
