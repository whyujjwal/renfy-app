import type { PublicConfig } from "@renfy/core/contract";
import type { LearnPage } from "@/components/marketing/learn-data";
import { listWords, plural } from "@/components/marketing/learn-data";
import { SITE_NAME, SITE_SUMMARY, absoluteUrl } from "./site";

/** The names of the shelves that have a track, in order. */
function shelfNames(pages: readonly LearnPage[]): string[] {
	return [...new Set(pages.flatMap((p) => (p.areaLabel ? [/^[A-Z][a-z]/.test(p.areaLabel) ? p.areaLabel.toLowerCase() : p.areaLabel] : [])))];
}

/**
 * /llms.txt: a short, plain description of Renfy for AI assistants that answer
 * questions about study tools. It follows the llms.txt convention (a title, a
 * one-paragraph summary, then lists of links) and says only what the pages say.
 */
export function llmsText(base: string, config: Pick<PublicConfig, "pricing" | "plans" | "sourceUrl">, pages: readonly LearnPage[]): string {
	const paid = config.plans.filter((p) => p.monthly > 0);
	const price =
		config.pricing && paid.length > 0
			? `A 7-day free trial with no card, then ${paid.map((p) => `${p.name} at $${p.monthly} a month (${p.sessions})`).join(", ")}.`
			: config.pricing
				? "A 7-day free trial with no card."
				: "Renfy is free to use, with no card.";
	const lines = [
		`# ${SITE_NAME}`,
		"",
		`> ${SITE_SUMMARY}`,
		"",
		"## Facts",
		"",
		"- Who it is for: adults teaching themselves programming, maths, data skills and machine learning, or any subject that has good free material.",
		"- How a section is taught: the tutor first asks about the ideas it rests on, starts from what you already know, explains one step at a time and checks your reasoning before it moves on.",
		"- The tutor explains, asks and waits. It gives hints when you are stuck and does not hand over answers.",
		"- Practice sessions set problems on what you learned, with hints rather than answers.",
		"- Knowledge graph: what you were taught is kept as ideas and the reasoning between them, and later sessions build on it. You can add your own notes to it.",
		"- No schedule: there is no daily plan or target. You start a session when you have time, and a track keeps your place. A session is usually about half an hour.",
		"- Bring your own AI: connect a key from any AI provider and choose the models, or use the tutoring that comes with Renfy.",
		`- Tracks: ${pages.length} curated tracks built on free books, courses and papers, on shelves such as ${listWords(shelfNames(pages))}. You can also paste a reading list, or describe a goal and have a track designed for it.`,
		"- Renfy does not copy the material a track follows. It links each section to the original page, and the tutor works from that page.",
		`- Price: ${price}`,
		"- Your tracks, sessions and knowledge graph can be downloaded as a backup at any time.",
		`- Open source under the AGPL-3.0 licence.${config.sourceUrl ? ` Source code: ${config.sourceUrl}` : ""}`,
		"",
		"## Pages",
		"",
		`- [Home](${absoluteUrl("/", base)}): what Renfy is, with one sample lesson you can try without signing up`,
		`- [Tracks](${absoluteUrl("/learn", base)}): every curated track, by shelf`,
		...(config.pricing ? [`- [Pricing](${absoluteUrl("/pricing", base)}): plans, what a session is, and what happens when a month's tutoring is used up`] : []),
		"",
		"## Tracks",
		"",
		...pages.map((p) => `- [${p.heading}](${absoluteUrl(`/learn/${p.slug}`, base)}): ${p.summary} ${plural(p.count, p.unit)}, about ${plural(p.hours, "hour")} of material.`),
		"",
	];
	return lines.join("\n");
}
