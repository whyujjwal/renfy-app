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

/** Every fragment of an agent's prompt, in order: its own files, then the built-in plugins' in the registry's order. */
function fragmentsFor(agent: TutorAgent): string[] {
	return [...FILES[agent], ...TUTOR_PLUGINS.flatMap((p) => p.prompts?.[agent] ?? [])];
}

const cache = new Map<TutorAgent, string>();

/** The system prompt for an agent. Deterministic. */
export function systemPrompt(agent: TutorAgent): string {
	let text = cache.get(agent);
	if (!text) {
		text = fragmentsFor(agent).map(read).join("\n\n---\n\n");
		cache.set(agent, text);
	}
	return text;
}

// ------------------------------------------------------------------ per-learner wording (workspace restore)
// A learner can replace the text of any fragment for their own sessions. The fragment list above stays the
// one source of order; other agents adding a fragment to FILES get it listed and editable with no change here.

/** "teacher/20-teaching.md" is "teacher:20-teaching"; "system.md" is "system". */
export function fragmentKey(file: string): string {
	return file.replace(/\.md$/, "").replace(/\//g, ":");
}

export interface PromptFragmentInfo {
	key: string;
	title: string;
	agents: TutorAgent[];
	text: string;
}

/** Every fragment any agent uses, in first-use order, with its default text and the agents that include it. */
export function promptFragments(): PromptFragmentInfo[] {
	const out = new Map<string, PromptFragmentInfo>();
	for (const agent of ["prober", "teacher", "practitioner"] as const) {
		for (const file of fragmentsFor(agent)) {
			const key = fragmentKey(file);
			const have = out.get(key);
			if (have) have.agents.push(agent);
			else out.set(key, { key, title: fragmentTitle(file), agents: [agent], text: read(file) });
		}
	}
	return [...out.values()];
}

function fragmentTitle(file: string): string {
	const name = file.replace(/\.md$/, "").split("/").pop()!;
	if (name === "system") return "Base instructions";
	const words = name.replace(/^\d+-/, "").replace(/-/g, " ");
	return words.charAt(0).toUpperCase() + words.slice(1);
}

/** The default text of one fragment by key, or null when there is none. Used by other prompts that share a fragment. */
export function defaultFragment(key: string): string | null {
	const file = (["prober", "teacher", "practitioner"] as const).flatMap(fragmentsFor).find((f) => fragmentKey(f) === key);
	return file ? read(file) : null;
}

/**
 * An agent's prompt with a learner's own wording swapped in, fragment by fragment. A fragment with no override
 * keeps its default; an override that is empty leaves the fragment out. With no overrides this is exactly
 * systemPrompt(agent).
 */
export function composePrompt(agent: TutorAgent, overrides: ReadonlyMap<string, string>): string {
	if (overrides.size === 0) return systemPrompt(agent);
	return fragmentsFor(agent)
		.map((file) => {
			const mine = overrides.get(fragmentKey(file));
			return (mine ?? read(file)).trim();
		})
		.filter(Boolean)
		.join("\n\n---\n\n");
}
