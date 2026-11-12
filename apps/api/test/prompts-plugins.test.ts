import { describe, expect, it } from "vitest";
import { composePrompt, promptFragments, systemPrompt } from "../src/services/tutor/prompts.ts";

/**
 * The built-in plugins add their own instructions (when to use coding_question, how to read a drawing).
 * A learner who rewords any other instruction must keep them, and can reword them too.
 */
describe("the built-in plugins' instructions", () => {
	it("stay in the tutor's prompt when the learner has changed other wording", () => {
		const changed = composePrompt("teacher", new Map([["teacher:20-teaching", "Teach briefly."]]));
		expect(changed).toContain("Teach briefly.");
		expect(changed).toContain("coding_question");
	});

	it("are listed and can be reworded like the others", () => {
		const keys = promptFragments().map((f) => f.key);
		expect(keys).toEqual(expect.arrayContaining(["plugins:coding-teacher", "plugins:coding-practice", "plugins:drawing"]));
		expect(composePrompt("practitioner", new Map([["plugins:coding-practice", "My own coding rules."]]))).toContain("My own coding rules.");
	});

	it("are listed in Settings under names a learner understands, not file names", () => {
		const title = new Map(promptFragments().map((f) => [f.key, f.title]));
		expect(title.get("prober:10-probe-doctrine")).toBe("Finding your level");
		expect(title.get("shared:05-app")).toBe("About Renfy");
		expect(title.get("plugins:coding-teacher")).toBe("Coding questions");
		for (const t of title.values()) expect(t).not.toMatch(/doctrine|^App$|^Base$|^Rich code$/i);
	});

	it("leave the default prompt unchanged when nothing is reworded", () => {
		expect(composePrompt("teacher", new Map())).toBe(systemPrompt("teacher"));
	});
});
