/** Renfy design tokens. Values mirror tokens.css; keep the two in step. */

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
	brandSoft: string;
	destructive: string;
	success: string;
	warning: string;
	input: string;
	stageLine: string;
	/** Gradient stops for the hero stage: radial from the top right. */
	stage: { from: string; mid: string; to: string; css: string };
}

export const colors: { light: ColorTokens; dark: ColorTokens } = {
	light: {
		shell: "#eeede8",
		background: "#fbfbf9",
		card: "#ffffff",
		foreground: "#15161b",
		mutedForeground: "#5b5e6a",
		border: "#e7e5de",
		secondary: "#f1f0eb",
		accent: "#eceae3",
		primary: "#2f5bff",
		primaryEdge: "#1f43c9",
		brandSoft: "#e8edff",
		destructive: "#d13a45",
		success: "#0f7d5c",
		warning: "#a15c07",
		input: "#d9d7cf",
		stageLine: "#e0e4f3",
		stage: {
			from: "#dfe7ff",
			mid: "#eef2ff",
			to: "#fbfbf9",
			css: "radial-gradient(120% 150% at 88% 0%, #dfe7ff 0%, #eef2ff 36%, #fbfbf9 72%)",
		},
	},
	dark: {
		shell: "#0b0c0f",
		background: "#131419",
		card: "#1a1c23",
		foreground: "#f1f1f4",
		mutedForeground: "#a4a8b6",
		border: "#272a33",
		secondary: "#1f2129",
		accent: "#262933",
		primary: "#4268f5",
		primaryEdge: "#2a47b8",
		brandSoft: "rgb(77 116 255 / 0.18)",
		destructive: "#f2707a",
		success: "#3fd19d",
		warning: "#f2b24c",
		input: "#353945",
		stageLine: "#2a3050",
		stage: {
			from: "#263466",
			mid: "#1b2140",
			to: "#15171d",
			css: "radial-gradient(120% 150% at 88% 0%, #263466 0%, #1b2140 36%, #15171d 72%)",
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
