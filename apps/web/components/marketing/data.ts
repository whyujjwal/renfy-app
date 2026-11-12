export const SUBJECTS = ["Python", "SQL", "Linear algebra", "Calculus", "Statistics", "Machine learning", "Git", "Algorithms", "Economics", "JavaScript", "Deep learning"];

/** The eleven ready-made tracks; the counts are the section counts in the content library. */
export const TRACKS: Array<{ name: string; chip: string; tint: string; book: string; pat: number }> = [
	{ name: "Python", chip: "24 sections", tint: "sky", book: "cobalt", pat: 1 },
	{ name: "JavaScript", chip: "22 sections", tint: "butter", book: "sun", pat: 2 },
	{ name: "SQL", chip: "22 sections", tint: "rose", book: "coral", pat: 3 },
	{ name: "Git", chip: "22 sections", tint: "sage", book: "mint", pat: 1 },
	{ name: "Classic algorithm problems", chip: "33 problems", tint: "lilac", book: "violet", pat: 2 },
	{ name: "Linear algebra", chip: "17 sections", tint: "mint", book: "mint", pat: 3 },
	{ name: "Calculus", chip: "11 sections", tint: "peach", book: "coral", pat: 1 },
	{ name: "Statistics", chip: "18 sections", tint: "sand", book: "sun", pat: 2 },
	{ name: "Machine learning", chip: "85 sections", tint: "sky", book: "violet", pat: 3 },
	{ name: "Dive into Deep Learning", chip: "189 sections", tint: "rose", book: "cobalt", pat: 1 },
	{ name: "Economics", chip: "124 sections", tint: "butter", book: "mint", pat: 2 },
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
