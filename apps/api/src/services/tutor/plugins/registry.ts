/** The built-in plugins that add something to the tutor, in a fixed order (the order is part of what caches). */
import { codingQuestions } from "./coding.ts";
import type { TutorPlugin } from "./define.ts";
import { drawingPad } from "./drawing.ts";
import { richCodeBlocks } from "./rich-code.ts";

export const TUTOR_PLUGINS: readonly TutorPlugin[] = [codingQuestions, drawingPad, richCodeBlocks];

const all = <K extends "questionTools" | "nodeTools" | "problemTools">(key: K) => TUTOR_PLUGINS.flatMap((p) => p[key] ?? []);

export const PLUGIN_QUESTION_TOOLS = all("questionTools");
export const PLUGIN_NODE_TOOLS = all("nodeTools");
export const PLUGIN_PROBLEM_TOOLS = all("problemTools");
