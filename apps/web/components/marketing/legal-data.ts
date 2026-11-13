import type { PublicConfig } from "@renfy/core/contract";
import { SOURCE_COOKIE_DAYS } from "@renfy/core/source";
import type { LegalFacts } from "@/lib/legal";

/**
 * The words of the terms and privacy pages. They are written from what the app does, and they change
 * with how it is set up: payments are only mentioned while plans are on, Google only while Google
 * sign-in is on. Anything only the owner knows (who runs it, the contact address, the law) comes
 * from LegalFacts.
 *
 * These are plain-language drafts for the owner to review. They are not legal advice.
 */
export type LegalBlock = string | { list: string[] };

export interface LegalSection {
	id: string;
	title: string;
	body: LegalBlock[];
}

export interface LegalDoc {
	slug: "privacy" | "terms";
	title: string;
	/** The day the words last changed, as shown on the page. */
	updated: string;
	lede: string;
	/** The page in a few plain lines. */
	short: string[];
	sections: LegalSection[];
}

export const LEGAL_UPDATED = "12 November 2026";

const list = (...items: Array<string | false | null | undefined>): LegalBlock => ({ list: items.filter((i): i is string => Boolean(i)) });

export function privacyDoc(facts: LegalFacts, config: Pick<PublicConfig, "pricing" | "googleSignIn">): LegalDoc {
	const { operator, contact, hosting, minAge } = facts;
	return {
		slug: "privacy",
		title: "Privacy",
		updated: LEGAL_UPDATED,
		lede: "What Renfy keeps about you, why, where it goes, and how to take it with you or delete it.",
		short: [
			"Renfy keeps your account, what you and the tutor write, and your progress, so it can teach you and bring things back at the right time.",
			"Your sessions are sent to an AI provider to get the tutor's replies. That is Anthropic, unless you connect your own AI.",
			"There is no advertising and no tracking by other companies, and your data is not sold.",
			"You can download everything, or delete your account and everything in it, from Settings.",
		],
		sections: [
			{
				id: "who",
				title: "Who runs Renfy",
				body: [`${operator} runs this Renfy and decides how your data is used. If you have a question about your data, write to ${contact}.`],
			},
			{
				id: "what",
				title: "What Renfy keeps",
				body: [
					"Your account:",
					list(
						"Your name, your email address and your time zone.",
						"Your password, stored only in a scrambled form that cannot be read back.",
						config.googleSignIn && "If you sign in with Google: your name, your email address and your Google account id, as Google gives them.",
						"Each time you sign in: your IP address and the kind of browser or device, kept with that sign-in.",
					),
					"Your learning:",
					list(
						"Your tracks, what you have finished, and your reviews.",
						"Your sessions with the tutor: everything you and the tutor write, your answers, and how sure you said you were.",
						"Your takeaways, flashcards, learning log and weekly reflections.",
						"Pictures, PDFs and drawings you add to a session.",
						"The knowledge graph Renfy builds from your sessions and notes.",
						"Your settings, such as your goal, your shortcuts, your theme and any tutor wording you changed.",
					),
					"How Renfy is used:",
					list(
						"A short record of things you do, such as signing up, finishing a day or writing a takeaway, so we can see whether Renfy works. It stays in Renfy's own database.",
						"How much AI each session used, so that fair-use limits work.",
						"Where you first came from: the site that linked to you, a campaign name if the link had one, and the first page you saw. No identifier is kept with it.",
					),
				],
			},
			{
				id: "where",
				title: "Where your data goes",
				body: [
					"Renfy shares your data only with the services it needs to work. Each one gets only what its job needs.",
					list(
						"The AI tutor. To get a reply, Renfy sends the session, and any files you added to it, to Anthropic, which makes the Claude models.",
						"Your own AI. If you add your own provider key or connect your computer, your sessions go to that provider or to your computer instead. Your keys are stored encrypted, and Renfy only ever shows their last four characters.",
						"Email. Resend delivers the emails Renfy sends you, such as the one that confirms your address. It receives your email address and the message.",
						"Dictation. If you turn it on with your own Deepgram key, your voice goes from your browser straight to Deepgram. Renfy does not receive or keep the audio.",
						"Web search. If you add your own search key, the tutor's searches go to the search service you chose.",
						config.pricing && "Payments. Stripe handles payments. It receives your email address and what you bought. Renfy never sees your card number.",
						`Hosting. Renfy's servers and database run on ${hosting ?? "a cloud hosting provider"}.`,
					),
					"Renfy does not sell your data, and does not share it for advertising.",
				],
			},
			{
				id: "cookies",
				title: "Cookies and browser storage",
				body: [
					`Renfy uses two cookies. One keeps you signed in. The other remembers, for ${SOURCE_COOKIE_DAYS} days, where you first came from; it holds no identifier.`,
					"Your browser also stores a few of your preferences, such as light or dark.",
					"Renfy sets no advertising or tracking cookies, and loads no trackers from other companies.",
				],
			},
			{
				id: "profile",
				title: "Your public profile",
				body: ["Your profile is private unless you publish it. If you do, the page shows only what you chose in Settings, and anyone with the link can see it. You can unpublish it at any time."],
			},
			{
				id: "sharing",
				title: "Sharing a track",
				body: [
					"When you share a track with the community, its title, description, sections and links, and your name, are visible to other learners once it is approved. Your progress, takeaways and sessions are never shared.",
					"You can withdraw a track at any time, and it is no longer shown. Learners who already added it keep their own copy.",
				],
			},
			{
				id: "how-long",
				title: "How long Renfy keeps it",
				body: [
					"Renfy keeps your data for as long as you have an account.",
					"When you delete your account, your data is deleted from Renfy's database straight away. Copies in backups go when those backups expire. Renfy keeps a count that an account was deleted, with nothing that points to you.",
				],
			},
			{
				id: "choices",
				title: "Your choices",
				body: [
					list(
						"Download your data. Settings, Your data gives you a file with your account, your tracks, your sessions and your notes.",
						`Correct it. You can change your name and your profile in Settings. To change your email address, write to ${contact}.`,
						"Delete your account. Settings, Account deletes your account and everything in it. This cannot be undone.",
					),
					`Depending on where you live, the law may give you more rights over your data, such as the right to object to how it is used or to complain to a regulator. Write to ${contact} and we will help.`,
				],
			},
			{
				id: "age",
				title: "Children",
				body: [`Renfy is for people aged ${minAge} and over. If you believe a younger child has made an account, write to ${contact} and we will delete it.`],
			},
			{
				id: "changes",
				title: "Changes to this page",
				body: ["If this page changes in a way that matters, we will change the date at the top and tell you by email before the change takes effect."],
			},
		],
	};
}

export function termsDoc(facts: LegalFacts, config: Pick<PublicConfig, "pricing">): LegalDoc {
	const { operator, contact, law, minAge } = facts;
	return {
		slug: "terms",
		title: "Terms",
		updated: LEGAL_UPDATED,
		lede: "The agreement between you and whoever runs this Renfy. It is short on purpose.",
		short: [
			"Renfy helps you learn. The tutor is an AI and can be wrong, so check anything that matters.",
			"What you write in Renfy is yours.",
			config.pricing ? "The plans and their prices are on the pricing page." : "Renfy is free to use for now, with a fair-use limit on tutoring each month.",
			"Use it for your own learning, and do not misuse it.",
		],
		sections: [
			{
				id: "agreement",
				title: "The agreement",
				body: [`These terms are between you and ${operator}, which runs this Renfy. By creating an account you agree to them. If you do not agree, please do not use Renfy.`],
			},
			{
				id: "account",
				title: "Your account",
				body: [
					list(
						`You must be ${minAge} or older to use Renfy.`,
						"Your account is for you alone. Keep your password to yourself, and tell us if you think someone else has used your account.",
						"Give a real email address. Renfy uses it to confirm your account and to reach you about it.",
					),
				],
			},
			{
				id: "tutor",
				title: "The tutor is an AI",
				body: [
					"The tutor is a computer program. It can be wrong, out of date or misleading, even when it sounds sure. Check anything that matters against the material itself or another source.",
					"Renfy is for learning. It is not medical, legal, financial or other professional advice.",
				],
			},
			{
				id: "yours",
				title: "What you write",
				body: [
					"Your sessions, notes, cards and files are yours. You give Renfy permission to store them and to send them to the AI provider, only so that Renfy can work for you. The privacy page says where they go.",
					"If you publish your profile, what you chose to show is public.",
					"Only add material you have the right to use.",
				],
			},
			{
				id: "fair-use",
				title: "Fair use",
				body: [
					config.pricing
						? "Each plan includes an amount of tutoring. The pricing page and Settings show the plans, their prices and how to cancel."
						: "Renfy is free to use for now. Each account has a monthly allowance of tutoring on Renfy's AI. When it is used, the tutor pauses until the allowance comes back, and you can keep going with your own AI.",
					"Do not:",
					list(
						"use Renfy to break the law or to harm anyone;",
						"try to get into other people's accounts, or into Renfy's systems;",
						"run automated or bulk use, or resell the tutor;",
						"use it to make abusive or illegal material.",
					),
					"We may pause or close an account that does these things.",
				],
			},
			{
				id: "own-ai",
				title: "Your own AI and your computer",
				body: ["If you connect your own AI provider or your own computer, you are responsible for your account with that provider, its terms and what it costs. Renfy only passes your sessions to it and the replies back."],
			},
			{
				id: "materials",
				title: "Learning materials",
				body: ["Tracks point to books, courses and videos made by other people. That material belongs to its owners and is used under their terms. Renfy links to it and does not copy it."],
			},
			{
				id: "open-source",
				title: "Open source",
				body: ["Renfy's code is open source under the AGPL-3.0 licence. You may run and change your own copy under that licence. These terms cover this hosted Renfy only."],
			},
			{
				id: "ending",
				title: "Ending",
				body: ["You can stop at any time and delete your account in Settings. We may suspend or close an account that breaks these terms. If we ever close Renfy, we will give you notice and time to download your data."],
			},
			{
				id: "no-promises",
				title: "No promises about the service",
				body: [
					"We work to keep Renfy running and correct, but it is provided as it is, without a promise that it will always be available, free of mistakes or right for a particular purpose.",
					`As far as the law allows, ${operator} is not liable for losses that come from using Renfy, or from not being able to use it. Nothing here limits rights the law does not let you give up.`,
				],
			},
			...(law ? [{ id: "law", title: "Law", body: [`These terms are governed by the law of ${law}.`] as LegalBlock[] }] : []),
			{
				id: "changes",
				title: "Changes and contact",
				body: ["If these terms change in a way that matters, we will tell you by email before the change takes effect. If you keep using Renfy after that, the new terms apply.", `Questions: write to ${contact}.`],
			},
		],
	};
}
