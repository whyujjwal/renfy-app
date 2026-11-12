export const SUBJECTS = ["Python", "SQL", "Linear algebra", "Calculus", "Statistics", "Machine learning", "Git", "Algorithms", "Economics", "JavaScript", "Deep learning"];

/** The eleven ready-made tracks; the counts are the section counts in the content library, and each card leads to /learn/<slug>. */
export const TRACKS: Array<{ name: string; slug: string; chip: string; tint: string; book: string; pat: number }> = [
	{ name: "Python", slug: "python", chip: "24 sections", tint: "sky", book: "cobalt", pat: 1 },
	{ name: "JavaScript", slug: "javascript", chip: "22 sections", tint: "butter", book: "sun", pat: 2 },
	{ name: "SQL", slug: "sql", chip: "22 sections", tint: "rose", book: "coral", pat: 3 },
	{ name: "Git", slug: "git", chip: "22 sections", tint: "sage", book: "mint", pat: 1 },
	{ name: "Classic algorithm problems", slug: "algorithms", chip: "33 problems", tint: "lilac", book: "violet", pat: 2 },
	{ name: "Linear algebra", slug: "linear-algebra", chip: "17 sections", tint: "mint", book: "mint", pat: 3 },
	{ name: "Calculus", slug: "calculus", chip: "11 sections", tint: "peach", book: "coral", pat: 1 },
	{ name: "Statistics", slug: "statistics", chip: "18 sections", tint: "sand", book: "sun", pat: 2 },
	{ name: "Machine learning", slug: "machine-learning", chip: "85 sections", tint: "sky", book: "violet", pat: 3 },
	{ name: "Dive into Deep Learning", slug: "deep-learning", chip: "189 sections", tint: "rose", book: "cobalt", pat: 1 },
	{ name: "Economics", slug: "economics", chip: "124 sections", tint: "butter", book: "mint", pat: 2 },
];

export const SETS: Array<{ tint: string; img: string; title: string; lines: string[]; chip: string; foot: string }> = [
	{ tint: "rose", img: "cards", title: "Bring it back", lines: ["Reviews of what you finished earlier", "At most a third of your time", "Answers first, then the check"], chip: "about 5 min", foot: "Warm up" },
	{ tint: "butter", img: "book", title: "Learn one thing well", lines: ["One new section, in order", "A tutor that explains and asks", "It waits for you to think"], chip: "about 15 min", foot: "Learn" },
	{ tint: "sky", img: "dumbbell", title: "Try it yourself", lines: ["Three problems on the last section", "Hints when you are stuck", "Never the spoiler"], chip: "about 10 min", foot: "Practise" },
];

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
	["Tracks for any subject", "Eleven ready-made tracks, or one designed around your goal."],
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
		a: "Eleven ready-made tracks cover Python, JavaScript, SQL, Git, classic algorithm problems, linear algebra, calculus, statistics, machine learning, deep learning and economics. You can also paste a reading list, or describe a goal and have a track designed for it.",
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
