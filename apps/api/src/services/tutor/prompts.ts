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

/** What each instruction is called in Settings, Tutor: what it is about for the learner, not its file name. */
const TITLES: Record<string, string> = {
	system: "Who the tutor is",
	"prober:10-probe-doctrine": "Finding your level",
	"shared:05-app": "About Renfy",
	"shared:10-voice": "Tone of voice",
	"shared:15-accuracy": "Getting facts right",
	"shared:16-mental-model": "Your thinking, out loud",
	"shared:20-question-tools": "How it asks questions",
	"shared:25-confidence": "How sure you are",
	"shared:45-web": "Using the web",
	"shared:40-formatting": "How lessons are laid out",
	"shared:50-files": "Your files and pictures",
	"plugins:drawing": "Your drawings",
	"plugins:rich-code": "Chemistry and music notation",
	"teacher:05-method": "How it teaches",
	"teacher:10-planning": "Planning a lesson",
	"teacher:20-teaching": "One step at a time",
	"teacher:28-predictions": "Predict, then check",
	"teacher:30-question-principles": "What makes a good check",
	"teacher:60-background-work": "Work in the background",
	"plugins:coding-teacher": "Coding questions",
	"practice:00-base": "Who the tutor is in practice",
	"practice:10-doctrine": "How practice works",
	"plugins:coding-practice": "Coding problems",
};

function fragmentTitle(file: string): string {
	const known = TITLES[fragmentKey(file)];
	if (known) return known;
	// A new fragment without a title yet: its file name, readable.
	const name = file.replace(/\.md$/, "").split("/").pop()!;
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
