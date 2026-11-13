import type { TrackArea } from "@renfy/core/course";
import { LEARN_PAGES, learnShelves, listWords, plural, type LearnPage } from "./learn-data";

/** How many cards the home shelf shows under "Every shelf", before "all tracks". With the built-for-you card it fills three rows of three. */
const HOME_TRACKS = 8;

/** How many tracks each area's tab shows at most, before the built-for-you card. */
const PER_AREA = 5;

/** A few tracks for the home page, taken one from each shelf in turn so the page shows the range. */
export function homeTracks(pages: readonly LearnPage[] = LEARN_PAGES, max = HOME_TRACKS): LearnPage[] {
	const shelves = learnShelves(pages).map((g) => [...g.pages]);
	const out: LearnPage[] = [];
	while (out.length < max && shelves.some((g) => g.length > 0)) {
		for (const g of shelves) {
			const next = g.shift();
			if (next && out.length < max) out.push(next);
		}
	}
	return out;
}

/** The home shelf's tabs after "Every shelf": one per area that has a track, in the shelves' order. */
export const SHELF_TABS: ReadonlyArray<{ area: TrackArea | null; label: string }> = learnShelves().map((g) => ({ area: g.area, label: g.label }));

/**
 * A curated track's card on the home shelf; each leads to /learn/<slug>. The first few of each area, in the
 * shelves' order: an area's tab shows its own, and "Every shelf" shows the `home` ones (one from each shelf in turn).
 * `level` is the card's second line. (Not the book's title: the home page's copy never says "course", and one
 * title does.)
 */
export const TRACKS: Array<{ id: string; name: string; slug: string; level: string; chip: string; hours: number; area: TrackArea | null; home: boolean; book: string; page: LearnPage }> = (() => {
	const home = new Set(homeTracks().map((p) => p.slug));
	return learnShelves().flatMap((g) =>
		g.pages.slice(0, PER_AREA).map((p) => ({
			id: p.id,
			name: p.subject,
			slug: p.slug,
			level: p.levelLabel ?? p.areaLabel ?? "",
			chip: plural(p.count, p.unit),
			hours: p.hours,
			area: p.area,
			home: home.has(p.slug),
			book: p.book,
			page: p,
		})),
	);
})();

/** The shelves the curated tracks sit on, in words: "computer systems, maths and machine learning". */
export const SHELF_WORDS: string = listWords(learnShelves().flatMap((g) => (g.area ? [/^[A-Z][a-z]/.test(g.label) ? g.label.toLowerCase() : g.label] : [])));

/** How the tutor teaches, in four steps: the home page's "How it works" and a track page's "How it is taught". */
export const HOW_STEPS: ReadonlyArray<{ name: string; what: string }> = [
	{
		name: "Find where you are",
		what: "Before it teaches, the tutor asks about the ideas your goal rests on. Your answers, how sure you felt and how you reasoned show it where your understanding runs out.",
	},
	{
		name: "Map the way to your goal",
		what: "From there it works out what has to come before what, and draws that as a map you can see during the session, with where you are on it.",
	},
	{
		name: "Learn one step at a time",
		what: "The tutor explains one step, then asks you to reason it out before going further. A mix-up gets sorted out before anything is built on it.",
	},
	{
		name: "Practise until you can use it",
		what: "Separate practice sessions set problems that leave you to recall which idea fits. When you are stuck, the hints come one small step at a time.",
	},
];

/**
 * What makes the tutor different, on the home page: only what the app does today. `kind` is the piece of
 * equipment drawn beside it. The knowledge graph has its own, larger card.
 */
export const FEATS: ReadonlyArray<{ title: string; what: string; kind: "pencil" | "notebook" | "molecule" | "book" | "cube" | "cards" }> = [
	{
		kind: "pencil",
		title: "Think out loud",
		what: "Answer in your own words, typed or spoken, and say how sure you are. The tutor reads how you got there, not only whether you were right.",
	},
	{
		kind: "notebook",
		title: "Bring your own files",
		what: "Attach a PDF, or a photo of your notes or a page, and the tutor works from it with you.",
	},
	{
		kind: "molecule",
		title: "Figures and live demonstrations",
		what: "When words are not enough, the tutor draws a figure or builds a small interactive demonstration you can try in the lesson.",
	},
	{
		kind: "book",
		title: "Research in the background",
		what: "Ask it to look into something and carry on. It reads around the question while you work, and brings back what it found.",
	},
	{
		kind: "cube",
		title: "Your own AI, or ours",
		what: "Use the tutoring that comes with Renfy, or connect a key from any AI provider and choose the models yourself.",
	},
	{
		kind: "cards",
		title: "Your data is yours",
		what: "Download your tracks, sessions and knowledge graph as one file whenever you like. Renfy is open source.",
	},
];

/** What every plan includes, on the pricing page. */
export const INCLUDED: Array<[string, string]> = [
	["Tracks for any subject", "Curated tracks on free material, or one designed around your goal."],
	["A tutor that starts where you are", "It asks what you know first, then teaches one step at a time."],
	["Practice sessions", "Problems on what you learned, with hints rather than answers."],
	["A knowledge graph", "What you were taught, kept as ideas and the reasoning between them."],
	["Research and diagrams", "Background research, diagrams and small demonstrations when they help."],
	["Your data is yours", "Download a full backup whenever you like."],
];

/** The questions people (and the AI assistants they ask) have before trying Renfy. Shown on the home page and given to search engines as they are. */
export const LANDING_QUESTIONS: ReadonlyArray<{ q: string; a: string }> = [
	{
		q: "What is Renfy?",
		a: "Renfy is a study app with an AI tutor. You pick a track built on free books, lectures and papers, or describe a goal and have one built. The tutor works out what you already know, teaches from there one step at a time, and checks your reasoning as you go.",
	},
	{
		q: "How is this different from asking a chatbot to teach me?",
		a: "A chatbot answers what you ask. Renfy keeps your place in a track, asks before it explains, waits for your reasoning, and keeps what it taught you in a knowledge graph, so the next session builds on the last one instead of starting over.",
	},
	{
		q: "How long is a session?",
		a: "Most take about half an hour, and you can stop and come back later. There is no daily target and no schedule: start a session when you have time, and the track keeps your place.",
	},
	{
		q: "What can I learn?",
		a: `${plural(LEARN_PAGES.length, "curated track")} cover ${SHELF_WORDS}, from foundations to advanced. You can also paste a reading list, or describe a goal and have a track designed for it.`,
	},
	{
		q: "Does Renfy give me the answers?",
		a: "No. The tutor explains, asks and waits for you to think. When you are stuck it gives a hint, not the solution, because working it out is how you come to understand it.",
	},
	{
		q: "Can I use my own AI?",
		a: "Yes. In Settings you can connect a key from any AI provider and choose the models the tutor uses.",
	},
	{
		q: "Can I try it before signing up?",
		a: "Yes. You can try one sample lesson on this page with no account. A new account then starts with a 7-day free trial, and no card is asked for.",
	},
];

/** The home page's questions: with pricing off, Renfy is free and no trial is mentioned. */
export function landingQuestions(pricing: boolean): ReadonlyArray<{ q: string; a: string }> {
	if (pricing) return LANDING_QUESTIONS;
	return LANDING_QUESTIONS.map((x) =>
		x.q === "Can I try it before signing up?" ? { q: x.q, a: "Yes. You can try one sample lesson on this page with no account. Renfy is free to use, and no card is asked for." } : x,
	);
}
