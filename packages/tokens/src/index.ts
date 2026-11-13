/** Renfy design tokens. Values mirror tokens.css; test/tokens.test.ts checks the copies match. */

export interface ColorTokens {
	shell: string;
	background: string;
	card: string;
	foreground: string;
	mutedForeground: string;
	border: string;
	secondary: string;
	accent: string;
	primary: string;
	primaryEdge: string;
	/** Text and icons on a primary button. */
	primaryForeground: string;
	/** The Sky Blue itself, for fills and art. */
	brand: string;
	brandSoft: string;
	/** Hot Pink: marks "now" only, never buttons, links or errors. */
	now: string;
	nowDeep: string;
	nowSoft: string;
	destructive: string;
	success: string;
	warning: string;
	input: string;
	stageLine: string;
	/** Gradient stops for the hero stage (temporary until phase 3). */
	stage: { from: string; mid: string; to: string; css: string };
}

export { contrast } from "./contrast.ts";

export const colors: { light: ColorTokens; dark: ColorTokens } = {
	light: {
		shell: "#f2f9fc",
		background: "#fcffff",
		card: "#fcffff",
		foreground: "#062c40",
		mutedForeground: "#547080",
		border: "#dbe9f0",
		secondary: "#f2f9fc",
		accent: "#e6f3f9",
		primary: "#0477a2",
		primaryEdge: "#036a91",
		primaryForeground: "#ffffff",
		brand: "#0593c6",
		brandSoft: "#d9f0f9",
		now: "#d83995",
		nowDeep: "#b32478",
		nowSoft: "#fce6f2",
		destructive: "#c42b2b",
		success: "#0f7d5c",
		warning: "#a15c07",
		input: "#7c97a6",
		stageLine: "#dbe9f0",
		stage: {
			from: "#e6f3f9",
			mid: "#f2f9fc",
			to: "#fcffff",
			css: "linear-gradient(180deg, #e6f3f9 0%, #fcffff 100%)",
		},
	},
	dark: {
		shell: "#041722",
		background: "#062433",
		card: "#0a2d3f",
		foreground: "#eaf6fb",
		mutedForeground: "#8fb3c4",
		border: "#134258",
		secondary: "#0a2d3f",
		accent: "#0f3950",
		primary: "#2aaee0",
		primaryEdge: "#55c2ea",
		primaryForeground: "#041722",
		brand: "#2aaee0",
		brandSoft: "rgb(5 147 198 / 0.18)",
		now: "#f26bb5",
		nowDeep: "#f79ccb",
		nowSoft: "rgb(216 57 149 / 0.2)",
		destructive: "#f2707a",
		success: "#3fd19d",
		warning: "#f2b24c",
		input: "#5a8299",
		stageLine: "#134258",
		stage: {
			from: "#0a2d3f",
			mid: "#08293a",
			to: "#062433",
			css: "linear-gradient(180deg, #0a2d3f 0%, #062433 100%)",
		},
	},
};

export type TrackColorName = "cobalt" | "coral" | "mint" | "violet" | "sun";

/** The five track colours, in the order tracks are given them. */
export const TRACK_COLOR_NAMES: readonly TrackColorName[] = ["cobalt", "coral", "mint", "violet", "sun"];

export interface TrackColorTokens {
	fill: { light: string; dark: string };
	text: { light: string; dark: string };
}

export const trackColors: Record<TrackColorName, TrackColorTokens> = {
	cobalt: { fill: { light: "#2f5bff", dark: "#4d74ff" }, text: { light: "#2449e0", dark: "#93abff" } },
	coral: { fill: { light: "#ff6b4a", dark: "#ff6b4a" }, text: { light: "#c8401f", dark: "#ff9179" } },
	mint: { fill: { light: "#2cc69a", dark: "#2cc69a" }, text: { light: "#0f7d5c", dark: "#56d8b0" } },
	violet: { fill: { light: "#7b61ff", dark: "#8e78ff" }, text: { light: "#5b43d6", dark: "#b3a4ff" } },
	sun: { fill: { light: "#ffc53d", dark: "#ffc53d" }, text: { light: "#8a6400", dark: "#ffd166" } },
};

function hash(text: string): number {
	let h = 0;
	for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) >>> 0;
	return h;
}

/** A track's colour: the same on every page. Dive into Deep Learning (`d2l`) keeps the blue. */
export function trackColor(id: string): TrackColorName {
	return id === "d2l" ? "cobalt" : TRACK_COLOR_NAMES[hash(id) % TRACK_COLOR_NAMES.length]!;
}

/** Corner radii in pixels: small controls up to the hero stage. */
export const radii = [8, 10, 12, 16, 20, 28] as const;

export const fonts = {
	display: "Bricolage Grotesque",
	ui: "Instrument Sans",
	prose: "Source Sans 3",
	mono: "JetBrains Mono",
} as const;

/** Type sizes in pixels. */
export const typeScale = { xs: 11, sm: 12.5, base: 14, lg: 16, xl: 20, "2xl": 25, "3xl": 32 } as const;

/** Names of the pre-rendered equipment pictures in assets/gym (file is `<name>.webp`). */
export const equipment = [
	"cards",
	"book",
	"cube",
	"dumbbell",
	"kettlebell-cobalt",
	"kettlebell-coral",
	"kettlebell-mint",
	"kettlebell-violet",
	"kettlebell-sun",
	"kettlebell-ghost",
	"book-closed-cobalt",
	"book-closed-coral",
	"book-closed-mint",
	"book-closed-violet",
	"book-closed-sun",
	"notebook",
	"pencil",
	"stopwatch",
] as const;

export type EquipmentName = (typeof equipment)[number];
