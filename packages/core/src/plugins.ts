/**
 * THE BUILT-IN PLUGINS, pure half. LearnHarness let people install plugins. A hosted app cannot run strangers'
 * code on a shared server, so Renfy ships four of those plugins as first-party features: flashcards, coding
 * questions, the drawing pad and rich code blocks. This file holds what they share: the list (so a fifth can be
 * added by the Renfy team later), the shape of a drawing and of a test run sent with a turn, and the words that
 * tell the tutor what it was given.
 *
 * Nothing here runs code. A test run is reported by the learner's own browser; the server only stores it.
 */
import { z } from "zod";

// ------------------------------------------------------------------ the list

export interface BuiltInPlugin {
	id: "flashcards" | "coding-questions" | "drawing-pad" | "rich-code-blocks";
	name: string;
	/** One plain sentence, shown where a learner could ask what it does. */
	summary: string;
}

/** The registration shape. Adding a plugin means adding a row here and the files it names (see docs). */
export const BUILT_IN_PLUGINS: readonly BuiltInPlugin[] = [
	{ id: "flashcards", name: "Flashcards", summary: "Cards you write or make from a lesson, brought back on the same schedule as Recall." },
	{ id: "coding-questions", name: "Coding questions", summary: "The tutor asks you to write code, and JavaScript answers are tested in your own browser." },
	{ id: "drawing-pad", name: "Drawing pad", summary: "Draw your working or your answer, and the tutor reads the picture." },
	{ id: "rich-code-blocks", name: "Rich code blocks", summary: "Lessons can show chemical structures and music written as code." },
] as const;

// ------------------------------------------------------------------ drawings

/** Most drawings that go with one message. */
export const MAX_DRAWINGS = 2;
/** The most bytes one drawing may hold after decoding. The pad exports at most 2000 by 2000 pixels. */
export const MAX_DRAWING_BYTES = 1_000_000;

const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;

/** A drawing sent with a turn: a PNG, base64 without a data: prefix. */
export const TurnImage = z.object({
	mediaType: z.literal("image/png"),
	data: z
		.string()
		.min(16)
		.max(Math.ceil((MAX_DRAWING_BYTES * 4) / 3) + 8)
		.regex(BASE64)
		.refine((d) => isPng(d), { message: "That drawing could not be read" }),
});
export type TurnImage = z.infer<typeof TurnImage>;

/** Bytes after decoding a base64 string. */
export function decodedSize(base64: string): number {
	const pad = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
	return Math.floor((base64.length * 3) / 4) - pad;
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** True for base64 that starts with the PNG signature and is not over the size cap. The label alone is never trusted. */
export function isPng(base64: string): boolean {
	if (!BASE64.test(base64) || base64.length < 16 || decodedSize(base64) > MAX_DRAWING_BYTES) return false;
	try {
		const head = atob(base64.slice(0, 12));
		return PNG_SIGNATURE.every((byte, i) => head.charCodeAt(i) === byte);
	} catch {
		return false;
	}
}

// ------------------------------------------------------------------ code runs

/** What the learner's own browser reports after running a test. The server only keeps it. */
export const CodeRun = z.object({
	status: z.enum(["passed", "failed", "error"]),
	summary: z.string().max(400),
	output: z.string().max(4000),
});
export type CodeRun = z.infer<typeof CodeRun>;

/** The languages a browser can test without anything installed. */
const RUNNABLE = new Set(["javascript", "js"]);

export function isRunnableLanguage(language: string): boolean {
	return RUNNABLE.has(language.trim().toLowerCase());
}

/** What the tutor is told about a run. It is an observation, never a verdict. */
export function describeRun(run: CodeRun | null | undefined): string {
	if (!run) return "No tests were run on this code, so read it yourself.";
	const head =
		run.status === "passed"
			? "The tests passed."
			: run.status === "failed"
				? "The tests failed."
				: "The tests could not run, which can be a fault in the tests or in the code.";
	return [
		`Test run in the learner's own browser (reported by the page, not checked by the server): ${head} ${run.summary}`.trim(),
		run.output.trim() ? `Output:\n${run.output.trim()}` : "",
		"A test result is an observation, not proof that the code is right or wrong.",
	]
		.filter(Boolean)
		.join("\n");
}

/** A fence long enough that the code cannot close it. */
export function codeFence(code: string): string {
	const longest = Math.max(0, ...(code.match(/`+/g) ?? []).map((m) => m.length));
	return "`".repeat(Math.max(3, longest + 1));
}

/** The words the tutor reads for a code submission: the code, the learner's thinking and the run. */
export function codeSubmissionText(args: { language: string; code: string; thinking?: string; run?: CodeRun | null }): string {
	const fence = codeFence(args.code);
	const lang = args.language.trim().toLowerCase().replace(/[^a-z0-9+#-]/g, "") || "text";
	const parts = [`The learner submitted this ${lang} code:`, `${fence}${lang}\n${args.code}\n${fence}`];
	if (args.thinking?.trim()) parts.push(`Their thinking:\n${args.thinking.trim()}`);
	parts.push(describeRun(args.run));
	return parts.join("\n\n");
}
