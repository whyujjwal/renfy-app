/**
 * Rich code blocks, the tutor's half: it only needs to know the fences the lesson page can draw. The drawing is
 * done in the learner's browser from the code, never on the server.
 */
import type { TutorPlugin } from "./define.ts";

export const richCodeBlocks: TutorPlugin = {
	id: "rich-code-blocks",
	prompts: {
		prober: ["plugins/rich-code.md"],
		teacher: ["plugins/rich-code.md"],
		practitioner: ["plugins/rich-code.md"],
	},
};
