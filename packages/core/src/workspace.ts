/**
 * The workspace endpoints' bodies and views: shortcuts and appearance saved per learner, the speech key,
 * the tutor's editable instructions, and side questions. contract.ts lists the endpoints; the shapes live here
 * so that file stays small.
 */
import { z } from "zod";
import type { Appearance } from "./appearance.ts";
import { HEADING_WEIGHTS, READING_FONTS } from "./appearance.ts";
import type { KeymapOverrides } from "./keyboard.ts";
import type { TutorAgent } from "./contract.ts";

// ------------------------------------------------------------------ shortcuts, appearance, language

export interface WorkspacePrefs {
	/** Only the shortcuts the learner changed. */
	keymap: KeymapOverrides;
	appearance: Appearance;
	dictationLanguage: string;
}

const hex = z.string().max(9).nullable();

/** Each part is saved whole: send the entire keymap or the entire appearance. */
export const UpdateWorkspaceBody = z
	.object({
		keymap: z.record(z.string().max(40), z.string().max(40)),
		appearance: z.object({
			background: hex,
			bold: hex,
			italic: hex,
			readingFont: z.enum(READING_FONTS.map((f) => f.id) as [string, ...string[]]),
			readingSize: z.number().int().min(8).max(40),
			headingWeight: z.union(HEADING_WEIGHTS.map((w) => z.literal(w)) as [z.ZodLiteral<500>, z.ZodLiteral<600>, z.ZodLiteral<700>, z.ZodLiteral<800>]),
			/** Checked by the server against the theme file format, which names the key that is wrong. */
			customTheme: z.unknown().nullable(),
		}),
		dictationLanguage: z.string().max(12),
	})
	.partial();
export type UpdateWorkspaceBody = z.infer<typeof UpdateWorkspaceBody>;

// ------------------------------------------------------------------ dictation

export interface DictationView {
	/** True when a speech key is saved. */
	saved: boolean;
	/** The last four characters of the key, never more. */
	last4: string | null;
	language: string;
}

export const DictationKeyBody = z.object({ key: z.string().trim().min(16).max(200) });
export type DictationKeyBody = z.infer<typeof DictationKeyBody>;

export interface DictationToken {
	/** A short-lived token for the browser to open the speech socket with. Never the key. */
	token: string;
	expiresIn: number;
}

// ------------------------------------------------------------------ the tutor's instructions

export const PROMPT_MAX = 12_000;

export interface PromptSegmentView {
	/** "teacher:20-teaching". Same text, same key, in every agent that uses it. */
	key: string;
	title: string;
	agents: TutorAgent[];
	/** The default text. */
	text: string;
	/** The learner's own text, kept even while switched off. */
	override: string | null;
	/** True when the override is used in this learner's sessions. */
	enabled: boolean;
}

export interface PromptsView {
	segments: PromptSegmentView[];
}

export const PromptOverrideBody = z.object({ text: z.string().max(PROMPT_MAX), enabled: z.boolean().optional() });
export type PromptOverrideBody = z.infer<typeof PromptOverrideBody>;

// ------------------------------------------------------------------ side questions

export const SIDE_QUESTION_MAX = 1000;
export const SIDE_QUOTE_MAX = 2000;

export const SideQuestionBody = z.object({
	question: z.string().trim().min(1).max(SIDE_QUESTION_MAX),
	/** The words from the lesson the question is about, if the learner selected some. */
	quote: z.string().trim().max(SIDE_QUOTE_MAX).optional(),
});
export type SideQuestionBody = z.infer<typeof SideQuestionBody>;

export interface SideQuestionView {
	id: string;
	question: string;
	quote: string | null;
	answer: string;
	createdAt: string;
}
