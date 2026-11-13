/** Renfy's inks: every picture is printed in these and nothing else. Pink marks exactly one element. */
export const INK = {
	navy: "#062c40",
	sky: "#0593c6",
	deepSky: "#04618a",
	lightSky: "#8fd3ee",
	paleSky: "#bfe6f5",
	palerSky: "#d9f0f9",
	white: "#fcffff",
	pink: "#d83995",
} as const;

export type Ink = (typeof INK)[keyof typeof INK];

/** The papers a cover is printed on, lightest to darkest. Vary them along a shelf so neighbours differ. */
export const PAPERS = [INK.palerSky, INK.paleSky, INK.sky, INK.deepSky, INK.navy] as const;

export type Paper = (typeof PAPERS)[number];

/** Every ink, for checking that a picture uses nothing else. */
export const INKS = Object.values(INK);
