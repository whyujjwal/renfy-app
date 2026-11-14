import type { ProfileBlock } from "@renfy/core/profile";

/** What each part of the page is called where the learner switches it on or off. */
export const BLOCK_LABELS: Record<ProfileBlock, string> = {
	numbers: "The numbers",
	days: "Days studied",
	shelf: "The shelf",
	graph: "Knowledge graph",
	topics: "Areas and topics",
	takeaways: "In my own words",
	problems: "Problems solved",
	papers: "Papers read",
	authored: "Tracks I wrote",
	lately: "Lately",
};

/** One line on what a switch controls, for Settings. */
export const BLOCK_HINTS: Record<ProfileBlock, string> = {
	numbers: "Ideas, sessions, hours, problems, papers and tracks finished.",
	days: "A year of days you studied, as small tiles.",
	shelf: "The tracks you are on and the ones you finished, and the track you are learning now.",
	graph: "Your knowledge graph, and the argument you chose below.",
	topics: "Your ideas by area, and the topics you covered most.",
	takeaways: "Only the takeaways you chose to share.",
	problems: "The problems you solved lately.",
	papers: "The papers you read.",
	authored: "Tracks you wrote and added to the community catalogue.",
	lately: "The last month, a line at a time.",
};
