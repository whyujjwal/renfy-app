import type { TrackArea } from "@renfy/core/course";
import { LEARN_PAGES, learnShelves, listWords, plural, type LearnPage } from "./learn-data";

/** The subject of every curated track, for the marquee. */
export const SUBJECTS: string[] = LEARN_PAGES.map((p) => p.subject);

/** How many cards the home shelf shows under "Every shelf", before "all tracks". With the built-for-you card it fills two rows of four. */
const HOME_TRACKS = 7;

/** How many tracks each area's tab shows: with the built-for-you card, one row of four. */
const PER_AREA = 3;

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
export const TRACKS: Array<{ id: string; name: string; slug: string; level: string; chip: string; hours: number; area: TrackArea | null; home: boolean; book: string }> = (() => {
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
		})),
	);
})();

/** The shelves the curated tracks sit on, in words: "computer systems, maths and machine learning". */
export const SHELF_WORDS: string = listWords(learnShelves().flatMap((g) => (g.area ? [/^[A-Z][a-z]/.test(g.label) ? g.label.toLowerCase() : g.label] : [])));

/**
 * The three sets of a day. `foot` is the set's name, `chip` its planned length in words and `minutes` in
 * numbers, `what` the home page's one line on it, `kind` its piece of equipment. The track pages read
 * `title` and `lines`.
 */
export const SETS: Array<{ kind: "cards" | "book" | "dumbbell"; title: string; lines: string[]; what: string; chip: string; minutes: number; foot: string }> = [
	{
		kind: "cards",
		title: "Bring it back",
		lines: ["Reviews of what you finished earlier", "At most a third of your time", "Answers first, then the check"],
		what: "Reviews of what you finished earlier. Answer first, then check.",
		chip: "about 5 min",
		minutes: 5,
		foot: "Warm up",
	},
	{
		kind: "book",
		title: "Learn one thing well",
		lines: ["One new section, in order", "A tutor that explains and asks", "It waits for you to think"],
		what: "One new section, in order, with a tutor that explains, asks, and waits for you to think.",
		chip: "about 15 min",
		minutes: 15,
		foot: "Learn",
	},
	{
		kind: "dumbbell",
		title: "Try it yourself",
		lines: ["Three problems on the last section", "Hints when you are stuck", "Never the spoiler"],
		what: "Three problems on what you just learned. Hints when you are stuck, never the spoiler.",
		chip: "about 10 min",
		minutes: 10,
		foot: "Practise",
	},
];

/** The planned minutes of a whole day, and how many ticks stand for it in the day table. */
export const DAY_MINUTES = SETS.reduce((n, s) => n + s.minutes, 0);
export const DAY_TICKS = 12;

export const FEATS: Array<{ shot: string; alt: string; eyebrow: string; title: string; sub: string; ticks: string[]; flip?: boolean }> = [
	{
		shot: "finish",
		alt: "The set-complete panel after a lesson: what you finished, your takeaway, your week, and a button to the next set.",
		eyebrow: "Spaced reviews",
		title: "Every set ends with a way back.",
		sub: "Finish a lesson and Renfy books it to return after 1, 3, 7, 14, 30 and 60 days, each time as a short check just before it would fade.",
		ticks: ["A calm finish, never a lecture", "The next set is one tap away", "Reviews fill the start of each day"],
	},
	{
		shot: "notebook",
		alt: "The Notebook page: every takeaway you wrote, newest first, with a search box and one filter for each track.",
		eyebrow: "Takeaways and recall",
		title: "Say it in your own words.",
		sub: "End a section with a one-line takeaway. Every one lands in your notebook, and comes back in your reviews and in short recall drills, so you remember your own words instead of rereading.",
		ticks: ["Searchable, and filtered by track", "Recall first, then check", "Yours to download any time"],
		flip: true,
	},
	{
		shot: "progress",
		alt: "The Progress page: this week against your goal, a 26 week calendar and each track's pace.",
		eyebrow: "Your week in review",
		title: "See what held up, and what is fading.",
		sub: "A weekly goal you set, a calendar of the last 26 weeks, and each track's pace and finish estimate. Time is an honest estimate, never padded.",
		ticks: ["Nothing to collect and nothing to chase", "Outside study counts too: log it", "Private unless you share"],
	},
];

export const INCLUDED: Array<[string, string]> = [
	["Three sets a day", "A warm-up of reviews, one lesson, and practice, sized to the time you have."],
	["Tracks for any subject", "Curated tracks from foundations to advanced, or one designed around your goal."],
	["Reviews that come back", "Short checks after 1, 3, 7, 14, 30 and 60 days."],
	["Takeaways and recall", "Your own words, kept in a searchable notebook."],
	["Your week in review", "A weekly goal, a calendar and each track's pace."],
	["Your data is yours", "Download a full backup whenever you like."],
];

/** The questions people (and the AI assistants they ask) have before trying Renfy. Shown on the home page and given to search engines as they are. */
export const LANDING_QUESTIONS: ReadonlyArray<{ q: string; a: string }> = [
	{
		q: "What is Renfy?",
		a: "Renfy is a study app that turns a subject into a short daily workout of three sets: a warm-up of reviews, one new lesson with a patient AI tutor, and practice. What you finish comes back for review after 1, 3, 7, 14, 30 and 60 days, so it stays.",
	},
	{
		q: "How is this different from asking a chatbot to teach me?",
		a: "A chatbot answers when you ask. Renfy plans what to study each day, keeps your place in a track, has you answer before it explains, and brings each section back for review on a schedule, so you still know it weeks later.",
	},
	{
		q: "How much time does it take each day?",
		a: "About half an hour for three sets: around 5 minutes of reviews, 15 for one new section and 10 of practice. Renfy sizes the session to the time you have and tells you when to stop.",
	},
	{
		q: "What can I learn?",
		a: `${plural(LEARN_PAGES.length, "curated track")} cover ${SHELF_WORDS}, from foundations to advanced. You can also paste a reading list, or describe a goal and have a track designed for it.`,
	},
	{
		q: "Does Renfy give me the answers?",
		a: "No. The tutor explains, asks and waits for you to think. When you are stuck it gives a hint, not the solution, because working it out is what makes it stick.",
	},
	{
		q: "Can I try it before signing up?",
		a: "Yes. You can do one sample set on this page with no account. A new account then starts with a 7-day free trial, and no card is asked for.",
	},
];

/** The home page's questions: with pricing off, Renfy is free and no trial is mentioned. */
export function landingQuestions(pricing: boolean): ReadonlyArray<{ q: string; a: string }> {
	if (pricing) return LANDING_QUESTIONS;
	return LANDING_QUESTIONS.map((x) =>
		x.q === "Can I try it before signing up?" ? { q: x.q, a: "Yes. You can do one sample set on this page with no account. Renfy is free to use, and no card is asked for." } : x,
	);
}
