import { SIDE_QUESTION_MAX } from "@renfy/core/workspace";
import { problemOf, type Problem } from "@/components/common/problem";

export { SIDE_QUESTION_MAX };
export const SIDE_INTRO = "Ask about something in the lesson. It does not change the lesson, and the tutor will not mark it.";
export const SIDE_EMPTY = "Nothing asked yet. Type a question below.";
export const SIDE_FAILURE = "The tutor could not answer that. Try again in a moment.";
export const SIDE_PLACEHOLDER = "What does this word mean here?";

export const canAsk = (text: string, busy: boolean) => text.trim().length > 0 && !busy;
export const askLabel = (busy: boolean) => (busy ? "Asking" : "Ask");
export const sideProblem = (err: unknown): Problem => problemOf(err, SIDE_FAILURE);
