/**
 * The tutor without a model. Used when there is no Anthropic key (the owner's or the learner's).
 * It speaks the same stream the real client does and follows the same flow, so every part of the turn
 * runner, the grading and the transcript is exercised: the prober asks one question and hands over, the
 * teacher writes a three step plan, teaches a paragraph and quizzes once, the practitioner poses one problem
 * and concludes. Nothing is metered.
 */
import type { TutorAgent } from "@renfy/core/contract";
import type { Block, ModelMessage, ModelStream, StreamEvent, TutorClient } from "./types.ts";

export const SIMULATED_MODEL = "simulated";
export const SAMPLE_NOTICE = "This is a sample lesson because no AI key is set up.";

const delay = (ms: number) => (ms > 0 ? new Promise<void>((r) => setTimeout(r, ms)) : Promise.resolve());

function delayMs(): number {
	const raw = Number(process.env.TUTOR_SIM_DELAY_MS ?? "15");
	return Number.isFinite(raw) ? raw : 15;
}

/** A stream that plays a finished message as the events the API would have sent. Also used by test fakes. */
export function streamOf(message: Omit<ModelMessage, "id" | "model"> & Partial<Pick<ModelMessage, "id" | "model">>, pause = delayMs()): ModelStream {
	const final: ModelMessage = { id: message.id ?? `msg_${crypto.randomUUID()}`, model: message.model ?? SIMULATED_MODEL, ...message };
	async function* events(): AsyncGenerator<StreamEvent> {
		yield { type: "message_start" };
		for (const [index, block] of final.content.entries()) {
			yield { type: "content_block_start", index, content_block: block.type === "text" ? { ...block, text: "" } : block };
			if (block.type === "text") {
				const text = String(block.text ?? "");
				for (let i = 0; i < text.length; i += 12) {
					await delay(pause);
					yield { type: "content_block_delta", index, delta: { type: "text_delta", text: text.slice(i, i + 12) } };
				}
			}
			yield { type: "content_block_stop", index };
		}
		yield { type: "message_stop" };
	}
	return Object.assign(events(), { finalMessage: () => Promise.resolve(final) }) as ModelStream;
}

interface Step {
	text: string;
	tool?: { name: string; input: Record<string, unknown> };
}

type Msg = { role: string; content: unknown };

const blocksOf = (m: Msg): Block[] => (Array.isArray(m.content) ? (m.content as Block[]) : [{ type: "text", text: String(m.content) }]);
const usedTools = (messages: Msg[]) =>
	new Set(messages.filter((m) => m.role === "assistant").flatMap(blocksOf).filter((b) => b.type === "tool_use").map((b) => String(b.name)));

/** What the simulated agent says next, from the conversation so far. */
export function nextStep(agent: TutorAgent, messages: Msg[]): Step {
	const used = usedTools(messages);
	const last = messages.at(-1);
	const lastIsToolResult = !!last && last.role === "user" && blocksOf(last).some((b) => b.type === "tool_result");

	if (agent === "prober") {
		if (!used.has("probe")) {
			return {
				text: "A quick question first, so the lesson starts in the right place.",
				tool: {
					name: "probe",
					input: {
						question: "When you meet an idea you do not know yet, which first step helps most?",
						options: [
							{ label: "Memorise its wording before anything else", value: "a" },
							{ label: "Ask what it is for and what it builds on", value: "b" },
							{ label: "Skip it and come back much later", value: "c" },
						],
						explanation: "Knowing what an idea is for and what it builds on gives you somewhere to attach it. Wording alone is easy to lose.",
						correctAnswer: ["b"],
					},
				},
			};
		}
		return {
			text: "Thank you. That is enough for a first look.",
			tool: {
				name: "probe_done",
				input: {
					assessment: {
						strands: [{ strand: "Starting point", assessment: "Sample assessment: ready to begin from the basics." }],
						summary: "Sample probe. No AI key is set up, so nothing was measured.",
					},
				},
			},
		};
	}

	if (agent === "teacher") {
		if (!used.has("plan_init")) {
			return {
				text: "Here is the plan, in three steps.",
				tool: { name: "plan_init", input: { mermaid: "graph TD\n  start[Start here] --> core[The main idea]\n  core --> use[Use it]" } },
			};
		}
		if (!used.has("quiz")) {
			return {
				text: `${SAMPLE_NOTICE}\n\nThe full tutor would teach you from the material, one small step at a time, and check each step before going on. Here the lesson is one paragraph: start from what you already know, add one new idea, then test that you can use it.`,
				tool: {
					name: "quiz",
					input: {
						question: "In the sample lesson, what comes right after the new idea?",
						options: [
							{ label: "A test that you can use it", value: "a" },
							{ label: "A new unrelated topic", value: "b" },
						],
						explanation: "Each step is checked before the next one is built on it.",
						correctAnswer: ["a"],
						stage: "check",
						nodeId: "core",
					},
				},
			};
		}
		return { text: `That is the end of the sample lesson. ${SAMPLE_NOTICE} With a key, the tutor carries on from here.` };
	}

	// practitioner
	if (!used.has("problem")) {
		return {
			text: `${SAMPLE_NOTICE} Here is one practice problem.`,
			tool: {
				name: "problem",
				input: {
					statement: "In your own words, explain the main idea of this section in two sentences.",
					mode: "recall",
					modelSolution: "A good answer names the main idea and says what it is used for.",
				},
			},
		};
	}
	if (!used.has("conclude")) {
		return {
			text: "",
			tool: {
				name: "conclude",
				input: { outcome: "solved", verdict: "Sample verdict: you gave an answer. The full tutor would check it against the material.", retest: false },
			},
		};
	}
	if (lastIsToolResult) return { text: "That is the problem done. When you are ready, ask for the next one." };
	return { text: "This sample tutor only has one problem to give. With an AI key set up, it would pose the next one here." };
}

function agentOf(tools: Array<{ name?: string }> = []): TutorAgent {
	const names = new Set(tools.map((t) => t.name));
	if (names.has("probe_done")) return "prober";
	if (names.has("plan_init")) return "teacher";
	return "practitioner";
}

export function simulatedClient(): TutorClient {
	return {
		beta: {
			messages: {
				stream(params) {
					const agent = agentOf(params.tools as Array<{ name?: string }>);
					const step = nextStep(agent, params.messages as unknown as Msg[]);
					const content: Block[] = [];
					if (step.text) content.push({ type: "text", text: step.text });
					if (step.tool) content.push({ type: "tool_use", id: `toolu_sim_${crypto.randomUUID().slice(0, 12)}`, name: step.tool.name, input: step.tool.input });
					return streamOf({ content, stop_reason: step.tool ? "tool_use" : "end_turn", usage: {} });
				},
			},
		},
		messages: {
			async create() {
				return { content: [{ type: "text", text: "" }] };
			},
		},
	};
}
