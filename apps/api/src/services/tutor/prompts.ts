/**
 * The tutor's system prompts. Each agent's prompt is its markdown fragments joined in a fixed order,
 * read once. Nothing in it changes between requests (no dates, ids or names), so it caches.
 */
import { readFileSync } from "node:fs";
import type { TutorAgent } from "@renfy/core/contract";
import { TUTOR_PLUGINS } from "./plugins/registry.ts";

const dir = new URL("./prompts/", import.meta.url);
/** Authoring notes in HTML comments are not part of the prompt. */
const read = (file: string) => readFileSync(new URL(file, dir), "utf8").replace(/<!--[\s\S]*?-->/g, "").trim();

const SHARED = ["shared/05-app.md", "shared/10-voice.md", "shared/15-accuracy.md", "shared/16-mental-model.md"];
const QUESTIONS = ["shared/20-question-tools.md", "shared/25-confidence.md"];
const FILES_AND_WORK = "shared/50-files.md";

const FILES: Record<TutorAgent, string[]> = {
	prober: ["system.md", "prober/10-probe-doctrine.md", ...SHARED, ...QUESTIONS, "shared/45-web.md", "shared/40-formatting.md", FILES_AND_WORK],
	teacher: [
		"system.md",
		"teacher/05-method.md",
		"teacher/10-planning.md",
		"teacher/20-teaching.md",
		"teacher/28-predictions.md",
		"teacher/30-question-principles.md",
		...SHARED,
		...QUESTIONS,
		"shared/45-web.md",
		"shared/40-formatting.md",
		FILES_AND_WORK,
		"teacher/60-background-work.md",
	],
	practitioner: ["practice/00-base.md", "practice/10-doctrine.md", ...SHARED, "shared/40-formatting.md", FILES_AND_WORK],
};

const cache = new Map<TutorAgent, string>();

/** The system prompt for an agent. Deterministic. */
export function systemPrompt(agent: TutorAgent): string {
	let text = cache.get(agent);
	if (!text) {
		// The built-in plugins' fragments come last, in the registry's order.
		const plugins = TUTOR_PLUGINS.flatMap((p) => p.prompts?.[agent] ?? []);
		text = [...FILES[agent], ...plugins].map(read).join("\n\n---\n\n");
		cache.set(agent, text);
	}
	return text;
}
