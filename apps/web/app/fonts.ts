import localFont from "next/font/local";
import { Source_Sans_3 } from "next/font/google";

// Variable fonts shipped in @renfy/tokens (copied from the old app's site assets).
export const display = localFont({
	src: "../../../packages/tokens/assets/site/instrument.woff2",
	variable: "--nf-display",
	weight: "400 700",
	display: "swap",
});

export const ui = localFont({
	src: "../../../packages/tokens/assets/site/instrument.woff2",
	variable: "--nf-ui",
	weight: "400 700",
	display: "swap",
});

export const mono = localFont({
	src: "../../../packages/tokens/assets/site/mono.woff2",
	variable: "--nf-mono",
	weight: "100 800",
	display: "swap",
});

// Only available from Google Fonts; next/font downloads and self-hosts it at build time.
export const prose = Source_Sans_3({
	subsets: ["latin"],
	variable: "--nf-prose",
	display: "swap",
});

export const fontClasses = [display, ui, mono, prose].map((f) => f.variable).join(" ");
