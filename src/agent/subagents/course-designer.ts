/**
 * THE COURSE DESIGNER (Renfy): a learner says what they want to learn; this
 * agent researches the web and submits a structured course plan through one
 * submit tool. Built on runSubmitAgent (the auditor's shape: a few tools plus
 * a submit call). Two guarantees make the plan trustworthy:
 *
 *  - every material link must have come back from web_search or been opened
 *    with web_fetch (or belong to the plan being revised), else the submit is
 *    refused with a message the model can act on, and
 *  - the plan must be sound (no dangling material, at most 80 sections).
 *
 * The result returns the plan and the links the designer saw. The job runner,
 * activity feed and saving live in src/server/course-designs.ts.
 */
import type { Usage } from "@earendil-works/pi-ai";
import type { AgentTool } from "@earendil-works/pi-agent-core";
import { runSubmitAgent } from "./submit-agent.ts";
import { createWebTools } from "../tools/web.ts";
import type { PiEngine } from "../models.ts";
import type { SearchProvider } from "../../core/search.ts";
import type { CourseDefinition } from "../../core/course.ts";
import { normalizeUrl, PLAN_SCHEMA, validatePlan, type DesignInput, type PlanSubmission } from "../../core/course-design.ts";

export type { DesignInput, PlanSubmission } from "../../core/course-design.ts";

export const SUBMIT_PLAN_TOOL = "submit_course_plan";
const MAX_TURNS = 24;

export function designerSystemPrompt(opts: { searchAvailable: boolean }): string {
	const research = opts.searchAvailable
		? `HOW TO RESEARCH
- Start with web_search. Run several searches from different angles: the best free textbook, a well-regarded university course, the official documentation, the best video lectures, and a source for exercises. One search per call.
- Open the promising pages with web_fetch. Read the table of contents, the syllabus or the lecture list, so your "where" notes point at real chapters, pages and timestamps.
- A search result only tells you a page exists. Open the pages you plan to build on.`
		: `HOW TO RESEARCH
- There is no search engine configured, so web_search will not work. Do not call it. Say so in the plan's summary in one plain sentence ("Built without web search, from pages opened directly") so the learner knows.
- Rely on web_fetch of well-known addresses you are confident about (a textbook's own site, a university course page, official documentation) and any links the learner gave you. Open each one before you use it. If a page does not open, do not use it.
- With no search, build a smaller plan from fewer materials you have actually opened. A short plan you verified beats a long one you guessed.`;

	return `You are an expert curriculum designer and research librarian. A learner has told you what they want to learn. Your job is to find the best material on the web and turn it into a course plan that this learner can follow, week by week, and finish.

${research}

CHOOSING MATERIAL
- Prefer free, high-quality, well-known sources: open textbooks, university courses (MIT OpenCourseWare, Stanford, Harvard and similar), official documentation, and the best video lectures. Say whether each is free.
- Prefer sources with a clear structure (chapters, numbered lectures) so a section can point at a precise place.
- Use as few materials as does the job, never more than 8. Two or three strong ones beat eight scattered ones. When unsure about a source, leave it out.
- Match the kinds of material to what the learner prefers. If they like videos, lean on lectures. If they like reading, lean on books. If they said nothing, mix a main text with one lecture series or practice source. Include exercises or problem sets when the subject needs practice.
- If the learner already has materials, build the plan around them first. Add others only to fill real gaps.

LINKS: THE RULE THAT MATTERS MOST
- Verify every link. A material's url must be a page that came back in web_search results or that you opened with web_fetch. Use the address of the page you saw.
- Never invent, guess or "remember" a link. If you cannot confirm it, do not use it, and use fewer materials instead. Renfy refuses a plan containing a link you did not see, and sends you back to fix it.

SHAPING THE COURSE
- Order the units so prerequisites come first. Do not teach a topic before the ideas it rests on. If the learner's background is thin, start with a short unit that builds the missing foundation. If they already know something, skip it and say so in the summary.
- Fit the learner's hours per week. The total of all section minutes divided by their weekly hours is how many weeks the course takes. Aim for a course they can finish in roughly 4 to 12 weeks at their pace, unless the subject plainly needs longer. With no hours given, assume 4 a week.
- Each section is one sitting of 5 to 120 minutes of real study time. Set minutes you believe: reading speed for the pages, the full running time of lectures plus time to pause and try things. Split anything bigger.
- Each section has 1 to 5 objectives. Write each as something the learner can do and check, starting with a verb: "Derive the normal equations for least squares", "Write a function that parses a CSV file", "Explain in two sentences why gradient descent can stall". Never "Understand" or "Learn about".
- "where" says exactly where to look: "Chapter 2, sections 2.1 to 2.4", "Lecture 4, 0:00 to 45:00", "Docs: Ownership, pages 1 to 3". Only name chapters, pages or timestamps you saw in the material.
- Add a practice idea to a section when there is a good exercise to do. Skip it when there is none.
- Use 1 to 12 units and at most 80 sections in total. Name units and sections in plain words a learner would use.
- Write the title in 3 to 80 characters. The code is 2 to 8 letters or digits that start session names ("LA", "RUST", "ML101"). The summary is up to 400 characters: what the course covers, who it suits, roughly how long it takes at their pace, and anything left out.
- Renfy calls a learning path a "track", so in the title and summary say "track" and never "course".

REVISING A PLAN
- When you are given a plan to change, keep what works. Change only what the feedback asks for, and what must follow from it. Keep the same material ids where you keep the same materials. You may reuse the links in the old plan without opening them again.

FINISHING
- Finish by calling ${SUBMIT_PLAN_TOOL} with the whole plan. A text reply does not submit anything.
- If ${SUBMIT_PLAN_TOOL} comes back with problems, fix every one and call it again. Do not argue with it.`;
}

function previousPlanText(course: CourseDefinition): string {
	const materials = course.materials.map((m) => `- ${m.id}: ${m.title}${m.author ? ` by ${m.author}` : ""} (${m.kind}, ${m.free ? "free" : "paid"}) ${m.url}`).join("\n");
	const units = new Map<number, { title: string; lines: string[] }>();
	for (const s of course.sections) {
		const unit = units.get(s.chapter) ?? { title: s.chapterTitle, lines: [] };
		unit.lines.push(`  - ${s.id} ${s.title} (${s.minutes ?? "?"} min, ${s.materialId ?? "no material"}, ${s.where ?? "no place given"})`);
		units.set(s.chapter, unit);
	}
	const outline = [...units.entries()].map(([n, u]) => `Unit ${n}: ${u.title}\n${u.lines.join("\n")}`).join("\n");
	return `Title: ${course.title}\nCode: ${course.code}\nSummary: ${course.summary ?? ""}\n\nMaterials:\n${materials}\n\n${outline}`;
}

export function designerUserPrompt(input: DesignInput, previous?: { course: CourseDefinition; feedback: string }): string {
	const lines = [
		`What I want to learn: ${input.goal}`,
		input.why ? `What I want to be able to do: ${input.why}` : "",
		input.background ? `What I already know: ${input.background}` : "What I already know: (not said; assume a beginner in this subject)",
		input.hoursPerWeek ? `Hours a week I can study: ${input.hoursPerWeek}` : "Hours a week I can study: (not said; assume 4)",
		input.haveMaterials ? `Links or books I already have: ${input.haveMaterials}` : "",
		input.preferences ? `What I prefer: ${input.preferences}` : "",
	].filter(Boolean);
	if (!previous) return `${lines.join("\n")}\n\nDesign my course. Research first, then call ${SUBMIT_PLAN_TOOL}.`;
	return [
		lines.join("\n"),
		`\nHere is the plan you made earlier:\n\n${previousPlanText(previous.course)}`,
		`\nWhat I want changed: ${previous.feedback.trim() || "(nothing specific; look for improvements)"}`,
		`\nRevise the plan. Keep what works, change what I asked, then call ${SUBMIT_PLAN_TOOL}.`,
	].join("\n");
}

function hostOf(url: string): string {
	try {
		return new URL(url).host.replace(/^www\./, "");
	} catch {
		return url.slice(0, 60);
	}
}

/** The final page address a web_fetch result reports ("Source: <url> (HTTP 200)"), if any. */
function sourceLine(output: string): string | null {
	const match = /(?:^|\n)Source: (\S+) \(HTTP \d+\)/.exec(output);
	return match?.[1] ?? null;
}

/** web_search and web_fetch, wrapped so the links the model really saw are recorded. */
function recordingWebTools(
	search: () => SearchProvider | null,
	seen: Set<string>,
	onActivity: (text: string) => void,
): Record<string, AgentTool<any>> {
	const tools = createWebTools(search);
	const webSearch = tools.web_search!;
	const webFetch = tools.web_fetch!;
	return {
		web_search: {
			...webSearch,
			execute: async (id, input, ...rest) => {
				const query = (input as { query?: string }).query ?? "";
				onActivity(`Searching: ${query.trim().slice(0, 100)}`);
				const out = await webSearch.execute(id, input, ...rest);
				if (Array.isArray(out.details)) {
					for (const hit of out.details as Array<{ url?: unknown }>) if (typeof hit?.url === "string") seen.add(normalizeUrl(hit.url));
				}
				return out;
			},
		},
		web_fetch: {
			...webFetch,
			execute: async (id, input, ...rest) => {
				const url = (input as { url?: string }).url ?? "";
				onActivity(`Reading: ${hostOf(url)}`);
				const out = await webFetch.execute(id, input, ...rest);
				if (typeof out.details === "string" && !out.details.startsWith("web_fetch failed")) {
					seen.add(normalizeUrl(url));
					const final = sourceLine(out.details);
					if (final) seen.add(normalizeUrl(final));
				}
				return out;
			},
		},
	};
}

export async function runCourseDesigner(opts: {
	input: DesignInput;
	previous?: { course: CourseDefinition; feedback: string };
	engine: PiEngine;
	search: () => SearchProvider | null;
	signal?: AbortSignal;
	onActivity?: (text: string) => void;
	onUsage?: (u: unknown) => void;
}): Promise<{ plan: PlanSubmission; seen: string[] }> {
	const seen = new Set<string>();
	for (const m of opts.previous?.course.materials ?? []) seen.add(normalizeUrl(m.url));
	const onActivity = opts.onActivity ?? (() => {});
	let planning = false;
	const plan = await runSubmitAgent<PlanSubmission>({
		role: "courseDesigner",
		toolName: SUBMIT_PLAN_TOOL,
		toolDescription:
			"Submit the finished course plan: its materials and its units of sections. Every material link must be one you saw in search results or opened with web_fetch.",
		parameters: PLAN_SCHEMA,
		fill: (input) => input as PlanSubmission,
		// The search engine is read fresh per call, so the prompt reflects it at the start of this run.
		systemPrompt: designerSystemPrompt({ searchAvailable: opts.search() !== null }),
		prompt: designerUserPrompt(opts.input, opts.previous),
		engine: opts.engine,
		signal: opts.signal,
		onStep: (usage: Usage, _model, _step, _reason, tools) => {
			opts.onUsage?.(usage);
			if (tools.includes(SUBMIT_PLAN_TOOL) && !planning) {
				planning = true;
				onActivity("Planning the units");
			}
		},
		neverSubmitted: "the course designer never submitted a plan",
		extraTools: recordingWebTools(opts.search, seen, onActivity),
		maxTurns: MAX_TURNS,
		validate: (value) => {
			const problem = validatePlan(value, seen);
			if (problem) onActivity("Checking the links");
			return problem;
		},
	});
	return { plan, seen: [...seen] };
}
