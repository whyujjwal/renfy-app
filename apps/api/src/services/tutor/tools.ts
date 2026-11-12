/**
 * The tutor's tools, as Anthropic client tools with strict JSON Schemas, plus the two server tools.
 * Which agent gets which tool is fixed here. Question tools end the turn; the rest return a result and the turn goes on.
 */
import type { TutorAgent } from "@renfy/core/contract";
import { PLUGIN_NODE_TOOLS, PLUGIN_PROBLEM_TOOLS, PLUGIN_QUESTION_TOOLS, TUTOR_PLUGINS } from "./plugins/registry.ts";
import { teachingToolsFor } from "./teaching.ts";

export type ToolName =
	| "probe"
	| "recall"
	| "ask_user_question"
	| "probe_done"
	| "quiz"
	| "explain"
	| "plan_init"
	| "problem"
	| "conclude";

/** Tools whose call ends the turn: the learner answers them. */
export const QUESTION_TOOLS: ReadonlySet<string> = new Set(["probe", "recall", "ask_user_question", "quiz", "explain", "problem", ...PLUGIN_QUESTION_TOOLS]);
/** Tools that pose a practice problem (the core one and the built-in plugins'). */
export const PROBLEM_TOOLS: ReadonlySet<string> = new Set(["problem", ...PLUGIN_PROBLEM_TOOLS]);
/** Question tools that belong to a plan node: they carry a stage and a nodeId. */
export const NODE_TOOLS: ReadonlySet<string> = new Set(["quiz", "explain", ...PLUGIN_NODE_TOOLS]);
/** Multiple choice tools the server grades. */
export const GRADED_TOOLS: ReadonlySet<string> = new Set(["probe", "quiz"]);

const str = (description: string) => ({ type: "string", description });
const optionSchema = (withDescription: boolean) => ({
	type: "object",
	additionalProperties: false,
	properties: {
		label: str("What the learner reads. A bare claim; LaTeX allowed."),
		value: str("A short stable id for this option, such as a, b, c."),
		...(withDescription ? { description: str("An optional second line under the label.") } : {}),
	},
	required: ["label", "value"],
});

const questionCore = {
	question: str("The question, markdown and LaTeX."),
	details: str("Optional extra context shown under the question."),
};
const choiceFields = {
	...questionCore,
	options: { type: "array", description: "Two or more options.", items: optionSchema(false) },
	multiSelect: { type: "boolean", description: "True when more than one option is correct." },
	explanation: str("Why the correct option is correct. Written before correctAnswer. Shown only after the learner answers."),
	correctAnswer: { type: "array", items: { type: "string" }, description: "The value of each correct option. Exactly one unless multiSelect." },
};
const recallFields = {
	...questionCore,
	correctAnswer: str("The committed answer with its reasoning. Shown only after the learner answers."),
};
const stageFields = {
	stage: { type: "string", enum: ["predict", "check"], description: "predict before you teach the step, check after." },
	nodeId: str("The id of the plan node this question is about."),
};

function tool(name: ToolName, description: string, properties: Record<string, unknown>, required: string[]) {
	return {
		name,
		description,
		strict: true,
		eager_input_streaming: true,
		input_schema: { type: "object", additionalProperties: false, properties, required },
	};
}

const T = {
	probe: tool(
		"probe",
		"Ask one graded multiple choice question to measure what the learner already knows. Ends your turn. The server grades the answer and tells you the result.",
		choiceFields,
		["question", "options", "explanation", "correctAnswer"],
	),
	recall: tool(
		"recall",
		"Ask one free-text question to measure what the learner already knows. Ends your turn. Commit the correct answer first; grade his words strictly against it.",
		recallFields,
		["question", "correctAnswer"],
	),
	ask_user_question: tool(
		"ask_user_question",
		"Ask one ungraded question, for example about his goal. He can always type his own answer. Ends your turn.",
		{
			...questionCore,
			options: { type: "array", items: optionSchema(true), description: "Optional suggested answers." },
			multiSelect: { type: "boolean" },
		},
		["question"],
	),
	probe_done: tool(
		"probe_done",
		"Call once when you have measured enough. Hands the lesson to the teacher, who plans from your assessment. Never call it with a question open.",
		{
			assessment: {
				type: "object",
				additionalProperties: false,
				properties: {
					strands: {
						type: "array",
						items: {
							type: "object",
							additionalProperties: false,
							properties: { strand: str("A thing the lesson depends on."), assessment: str("What he holds and where his edge is.") },
							required: ["strand", "assessment"],
						},
					},
					summary: str("One short paragraph on his goal and starting point."),
				},
				required: ["strands"],
			},
		},
		["assessment"],
	),
	quiz: tool(
		"quiz",
		"Ask one graded multiple choice question about a plan node, as a prediction before teaching a step or a check after. Ends your turn. The server grades the answer.",
		{ ...choiceFields, ...stageFields },
		["question", "options", "explanation", "correctAnswer", "stage", "nodeId"],
	),
	explain: tool(
		"explain",
		"Ask one free-text question about a plan node, as a prediction before teaching a step or a check after. Ends your turn. Grade his words strictly against the committed answer.",
		{ ...recallFields, ...stageFields },
		["question", "correctAnswer", "stage", "nodeId"],
	),
	plan_init: tool(
		"plan_init",
		"Write or rewrite the lesson plan as a mermaid graph TD block. Nodes look like id[Title] with short slug ids. The learner sees it as a live diagram.",
		{ mermaid: str("The mermaid source, starting with graph TD.") },
		["mermaid"],
	),
	problem: tool(
		"problem",
		"Pose one practice problem. Ends your turn. Only one problem may be open at a time. Solve it yourself first and commit the model solution.",
		{
			statement: str("What the learner sees, markdown and LaTeX."),
			mode: { type: "string", enum: ["recall", "discrimination", "composition"] },
			target: { type: "array", items: { type: "string" }, description: "Optional: the ideas this problem exercises, in a few plain words each." },
			modelSolution: str("Your committed solution. Hidden from the learner until you conclude."),
		},
		["statement", "mode", "modelSolution"],
	),
	conclude: tool(
		"conclude",
		"End the open problem and record how it went. The learner then sees your model solution. After the result, say your closing words and end your turn.",
		{
			outcome: { type: "string", enum: ["solved", "solvedWithHints", "movedOn", "surrendered"] },
			verdict: str("Plain verdict on his work. Localise the break without giving the correction."),
			rung: { type: "string", enum: ["R0", "R1", "R2", "R3", "R4", "R5"], description: "The highest hint rung used." },
			missClass: { type: "string", enum: ["cue", "discrimination", "execution", "careless", "structural"] },
			retest: { type: "boolean", description: "True when this idea should come back in a fresh form." },
		},
		["outcome", "verdict"],
	),
};

export const SERVER_TOOLS = [
	{ type: "web_search_20260209", name: "web_search" },
	{ type: "web_fetch_20260209", name: "web_fetch" },
];

const CLIENT_TOOLS: Record<TutorAgent, ToolName[]> = {
	prober: ["probe", "recall", "ask_user_question", "probe_done"],
	teacher: ["quiz", "explain", "ask_user_question", "plan_init"],
	practitioner: ["problem", "conclude"],
};

/**
 * Every client tool an agent has, in a fixed order so the list caches: the core tools, then the
 * teaching tools (files, background work), then the built-in plugins' tools in the registry's order.
 * The Anthropic list, the neutral specs and the allowed names all come from this one list.
 */
function clientTools(agent: TutorAgent) {
	return [...CLIENT_TOOLS[agent].map((n) => T[n]), ...teachingToolsFor(agent), ...pluginToolsFor(agent)];
}

/** The tool list sent to the model for an agent. Fixed order, so it caches. */
export function toolsFor(agent: TutorAgent) {
	return [...clientTools(agent), ...SERVER_TOOLS];
}

/** Every client tool the agent may call. */
export function clientToolNames(agent: TutorAgent): ReadonlySet<string> {
	return new Set<string>(clientTools(agent).map((t) => t.name));
}

/** The agent's client tools in the neutral shape the model layer takes (no Anthropic-only fields). */
export function clientToolSpecs(agent: TutorAgent): Array<{ name: string; description: string; schema: Record<string, unknown> }> {
	return clientTools(agent).map((t) => ({ name: t.name, description: t.description, schema: t.input_schema as unknown as Record<string, unknown> }));
}

/** The built-in plugins' tools for an agent, in the registry's fixed order. */
function pluginToolsFor(agent: TutorAgent) {
	return TUTOR_PLUGINS.flatMap((p) => (p.agentTools?.[agent] ?? []).map((name) => p.tools!.find((t) => t.name === name)!));
}
