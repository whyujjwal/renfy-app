/**
 * How a built-in plugin plugs into the tutor. A plugin is a plain object listing the tools it adds, which agent
 * gets them, which of them end the turn, the prompt fragments that say when to use them, and any check beyond the
 * tool's schema. Adding a fifth plugin means writing one more object like the ones in ./registry.ts. Nothing here
 * loads code from anywhere: the list is fixed in the source and reviewed with the rest of the app.
 */
import type { TutorAgent } from "@renfy/core/contract";
import type { BuiltInPlugin } from "@renfy/core/plugins";

/** An Anthropic client tool with a strict schema, the same shape the core tools use. */
export interface ToolDef {
	name: string;
	description: string;
	strict: true;
	eager_input_streaming: true;
	input_schema: { type: "object"; additionalProperties: false; properties: Record<string, unknown>; required: string[] };
}

export function toolDef(name: string, description: string, properties: Record<string, unknown>, required: string[]): ToolDef {
	return {
		name,
		description,
		strict: true,
		eager_input_streaming: true,
		input_schema: { type: "object", additionalProperties: false, properties, required },
	};
}

export interface CallContext {
	/** True when a problem is already open. */
	problemOpen: boolean;
	/** The lesson plan's node ids, or null when there is no plan yet. */
	planNodes: string[] | null;
}

export interface TutorPlugin {
	id: BuiltInPlugin["id"];
	tools?: ToolDef[];
	/** Tool names each agent is given, in order. They follow the core tools, so the list still caches. */
	agentTools?: Partial<Record<TutorAgent, string[]>>;
	/** Tool names whose call ends the turn because the learner answers them. */
	questionTools?: string[];
	/** Question tools that belong to a plan node (they carry a nodeId and a stage). */
	nodeTools?: string[];
	/** Tools that pose a practice problem. */
	problemTools?: string[];
	/** Prompt fragments (paths under prompts/) added to an agent's system prompt, after the core ones. */
	prompts?: Partial<Record<TutorAgent, string[]>>;
	/** Checks a call beyond its schema. Returns what to tell the model, or null when the call is fine. */
	check?(name: string, input: Record<string, unknown>, ctx: CallContext): string | null;
}
