/**
 * Coding questions, the tutor's half. Two tools, as in LearnHarness: coding_question (the teacher asks the learner to
 * write or edit code) and coding_problem (the practitioner poses a coding practice problem that takes repeated
 * submissions). The model solution is committed with the call and hidden until the learner has answered or the
 * problem is concluded.
 *
 * Nothing here runs code. The tutor may write JavaScript tests; the learner's own browser runs them in a sandbox
 * and reports the result with the answer. For any other language the tutor reads the code itself.
 */
import { isRunnableLanguage } from "@renfy/core/plugins";
import { toolDef, type CallContext, type TutorPlugin } from "./define.ts";

const str = (description: string) => ({ type: "string", description });

const codeFields = {
	language: str("The language to write in, such as javascript, python, c or sql. Any language can be highlighted."),
	starterCode: str("Optional code for the learner to edit. Leave it out for a blank editor."),
	modelSolution: str("Your committed solution as markdown, with the code in a fenced block and a line or two on why. Written with the question, hidden until the learner has answered."),
	tests: {
		type: "object",
		additionalProperties: false,
		description:
			"Optional, JavaScript only. Tests that run in the learner's own browser, never on the server. The body of an async function with these in scope: load(names) returns the named functions or values from the learner's code, assert(condition, message), assertEqual(actual, expected) with a deep comparison, test(name, fn) to group checks, and console.log for output. The tests fail by throwing. Do not put the answer in a comment.",
		properties: { code: str("The test code.") },
		required: ["code"],
	},
};

export const TEST_CODE_MAX = 8000;

const TOOLS = [
	toolDef(
		"coding_question",
		"Ask the learner to write or edit code, as a prediction before teaching a step or a check after. Ends your turn. Give the language, optional starter code, a committed model solution and, for JavaScript, optional tests. You then receive their exact code, and the result of the tests if there were any. Test results are observations, not a verdict.",
		{
			question: str("What to write, markdown and LaTeX."),
			details: str("Optional extra context shown under the question."),
			...codeFields,
			stage: { type: "string", enum: ["predict", "check"], description: "predict before you teach the step, check after." },
			nodeId: str("The id of the plan node this question is about."),
		},
		["question", "language", "modelSolution", "stage", "nodeId"],
	),
	toolDef(
		"coding_problem",
		"Pose one coding practice problem. Ends your turn. Only one problem may be open at a time. Each time the learner submits, you receive their exact code, their thinking and any test result, and the problem stays open for another try. Only conclude closes it. Solve it yourself first and commit the model solution.",
		{
			statement: str("What the learner sees, markdown and LaTeX."),
			mode: { type: "string", enum: ["recall", "discrimination", "composition"] },
			target: { type: "array", items: { type: "string" }, description: "Optional: the ideas this problem exercises, in a few plain words each." },
			...codeFields,
		},
		["statement", "mode", "language", "modelSolution"],
	),
];

function check(_name: string, input: Record<string, unknown>, _ctx: CallContext): string | null {
	if (!String(input.language ?? "").trim()) return "Say which language the learner should write in.";
	if (!String(input.modelSolution ?? "").trim()) return "Commit the model solution before you ask: write it first, as markdown with the code in a fenced block.";
	const tests = input.tests as { code?: unknown } | undefined;
	if (tests !== undefined) {
		const code = String(tests.code ?? "");
		if (!isRunnableLanguage(String(input.language))) return "Only JavaScript tests can run in the learner's browser. Leave tests out for other languages and review the code yourself.";
		if (!code.trim()) return "The tests are empty. Write them, or leave tests out.";
		if (code.length > TEST_CODE_MAX) return `The tests are too long. Keep them under ${TEST_CODE_MAX} characters.`;
	}
	return null;
}

export const codingQuestions: TutorPlugin = {
	id: "coding-questions",
	tools: TOOLS,
	agentTools: { teacher: ["coding_question"], practitioner: ["coding_problem"] },
	questionTools: ["coding_question", "coding_problem"],
	nodeTools: ["coding_question"],
	problemTools: ["coding_problem"],
	prompts: { teacher: ["plugins/coding-teacher.md"], practitioner: ["plugins/coding-practice.md"] },
	check,
};
