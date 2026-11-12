/** The places to go from Today beyond the workout: one list, one row each. */
export interface Entry {
	href: "/sessions" | "/cards" | "/graph";
	title: string;
	detail: string;
}

export const ENTRIES: readonly Entry[] = [
	{ href: "/sessions", title: "Sessions", detail: "Start one on anything, or pick up an earlier one" },
	{ href: "/cards", title: "Cards", detail: "Questions you want to remember, and cards to review" },
	{ href: "/graph", title: "Knowledge graph", detail: "The ideas you have learned and how they connect" },
];
