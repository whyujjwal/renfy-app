/**
 * One tutor turn. `prepareTurn` does everything that can be refused (not yours, still answering, budget,
 * a bad answer) and saves the learner's input; the `run` it returns then talks to the model, saves what
 * comes back and streams it. The run is never tied to the HTTP request: if the phone locks or the tab
 * closes the turn still finishes and is saved, and opening the chat again shows it.
 */
import Anthropic from "@anthropic-ai/sdk";
import type { BetaMessageStreamParams } from "@anthropic-ai/sdk/resources/beta/messages/messages";
import { and, eq, lt, or } from "drizzle-orm";
import type { BudgetNotice } from "@renfy/core/budget";
import type { TurnInput, TutorAgent, TutorStreamEvent } from "@renfy/core/contract";
import { chats, subscriptions, type Chat } from "@renfy/db";
import { nowOf, type AppDeps } from "../../lib/deps.ts";
import { track } from "../../lib/events.ts";
import { admit } from "../budget.ts";
import { recordUsage } from "../metering.ts";
import { ownKeyFor } from "../own-key.ts";
import { parsePlan, type Plan } from "./plan.ts";
import { systemPrompt } from "./prompts.ts";
import { simulatedClient, SIMULATED_MODEL } from "./simulated.ts";
import { appendMessage, deleteMessage, loadChat, loadMessages, setMessageMeta } from "./store.ts";
import { attachFiles, hasUndelivered, isTeachingTool, runTeachingTool, takeJobResults, toModelMessages, undeliver } from "./teaching.ts";
import { clientToolNames, GRADED_TOOLS, QUESTION_TOOLS, toolsFor } from "./tools.ts";
import { openProblem, pendingToolUse, toTranscript } from "./transcript.ts";
import type { Block, MessageMeta, StoredMessage, TutorClient } from "./types.ts";

export class TutorError extends Error {
	constructor(
		readonly status: 400 | 402 | 404 | 409,
		message: string,
		readonly extra: { code?: string; notice?: BudgetNotice } = {},
	) {
		super(message);
	}
}

/** A turn that has been accepted. Call `run` once. */
export interface PreparedTurn {
	chatId: string;
	run(emit: (event: TutorStreamEvent) => void): Promise<void>;
}

/** Longest a turn may hold the chat. A turn that died with the server is let go after this. */
const STALE_RUNNING_MS = 10 * 60_000;
/** Most model calls in one turn (a safety stop for tool loops). */
const MAX_STEPS = 10;

const HANDOFF_RESULT =
	"The assessment is saved and the lesson now passes to the teacher. Plan the lesson from it: write the plan map with plan_init, present the approach in a few sentences, and end your reply. Do not teach yet.";

// ------------------------------------------------------------------ the learner's input

const toolResult = (id: string, content: string | Block[], isError = false): Block => ({
	type: "tool_result",
	tool_use_id: id,
	content,
	...(isError ? { is_error: true } : {}),
});

function withPending(pending: StoredMessage, answer: Block): Block[] {
	const earlier = (pending.meta?.pendingResults ?? []).map((r) => toolResult(r.tool_use_id, r.content, r.is_error === true));
	return [...earlier, answer];
}

interface Built {
	content: Block[];
	meta: MessageMeta;
}

function buildUserMessage(
	input: Exclude<TurnInput, { type: "start" }>,
	messages: StoredMessage[],
	agent: TutorAgent,
): Built {
	const pending = pendingToolUse(messages);
	const pendingMsg = pending ? messages.find((m) => m.id === pending.messageId)! : null;
	const open = openProblem(messages);

	if (input.type === "answer") {
		if (!pending || !pendingMsg || pending.toolUse.id !== input.toolUseId) throw new TutorError(400, "That question is not waiting for an answer");
		const name = String(pending.toolUse.name);
		const spec = (pending.toolUse.input ?? {}) as Record<string, unknown>;
		if (name === "problem") throw new TutorError(400, "Send your thinking for a problem");
		const confidence = input.confidence;
		const dontKnow = input.dontKnow === true;
		if (GRADED_TOOLS.has(name)) {
			const options = (Array.isArray(spec.options) ? spec.options : []) as Array<{ value: string }>;
			const values = (Array.isArray(input.answer) ? input.answer : [input.answer]).filter((v) => v !== "");
			if (!dontKnow) {
				if (values.length === 0) throw new TutorError(400, "Pick an answer first");
				if (values.some((v) => !options.some((o) => o.value === v))) throw new TutorError(400, "That is not one of the options");
				if (spec.multiSelect !== true && values.length > 1) throw new TutorError(400, "Pick one answer");
			}
			const correctValues = (Array.isArray(spec.correctAnswer) ? spec.correctAnswer : []).map(String);
			const picked = dontKnow ? [] : values;
			const correct = !dontKnow && picked.length === correctValues.length && picked.every((v) => correctValues.includes(v));
			const text = JSON.stringify({
				result: dontKnow ? "did not know" : correct ? "correct" : "incorrect",
				picked,
				...(confidence ? { confidence: `${confidence} of 3` } : {}),
			});
			return {
				content: withPending(pendingMsg, toolResult(input.toolUseId, text)),
				meta: { kind: "answer", toolUseId: input.toolUseId, grade: { correct, answer: picked, ...(confidence ? { confidence } : {}), ...(dontKnow ? { dontKnow } : {}) }, answer: picked, ...(confidence ? { confidence } : {}), ...(dontKnow ? { dontKnow } : {}) },
			};
		}
		const words = Array.isArray(input.answer) ? input.answer.join(", ") : input.answer;
		if (!dontKnow && !words.trim()) throw new TutorError(400, "Write an answer first");
		const text = dontKnow ? "The learner said they do not know." : `The learner answered:\n${words}${confidence ? `\n(Sure: ${confidence} of 3)` : ""}`;
		return {
			content: withPending(pendingMsg, toolResult(input.toolUseId, text)),
			meta: { kind: "answer", toolUseId: input.toolUseId, answer: words, ...(confidence ? { confidence } : {}), ...(dontKnow ? { dontKnow } : {}) },
		};
	}

	if (input.type === "thinking" || (input.type === "text" && agent === "practitioner" && open && (!pending || pending.toolUse.name === "problem"))) {
		const text = input.type === "thinking" ? input.text : (input as { text: string }).text;
		if (agent !== "practitioner" || !open) throw new TutorError(400, "There is no problem open");
		const words = `Your thinking:\n${text}`;
		if (pending && pendingMsg && pending.toolUse.name === "problem") {
			return {
				content: withPending(pendingMsg, toolResult(String(pending.toolUse.id), words)),
				meta: { kind: "thinking", toolUseId: String(pending.toolUse.id), answer: text },
			};
		}
		if (pending) throw new TutorError(400, "Answer the open question first");
		return { content: [{ type: "text", text: words }], meta: { kind: "thinking", answer: text } };
	}

	if (input.type === "next") {
		if (agent !== "practitioner") throw new TutorError(400, "There is no problem to move on from");
		if (open && pending && pendingMsg && pending.toolUse.name === "problem") {
			return {
				content: withPending(pendingMsg, toolResult(String(pending.toolUse.id), "The learner dismissed this problem and asked for the next one. It is concluded. Pose the next problem per the selection rules, or wrap up if the arc is complete.")),
				meta: { kind: "dismiss", toolUseId: String(pending.toolUse.id) },
			};
		}
		if (pending) throw new TutorError(400, "Answer the open question first");
		if (open) {
			return {
				content: [{ type: "text", text: "I dismissed the open problem. Next problem." }],
				meta: { kind: "dismiss" },
			};
		}
		return { content: [{ type: "text", text: "Next problem." }], meta: { kind: "next" } };
	}

	// text
	const text = (input as { text: string }).text;
	if (pending && pendingMsg) {
		const id = String(pending.toolUse.id);
		return {
			content: withPending(pendingMsg, toolResult(id, `The learner did not use the options and wrote instead:\n${text}`)),
			meta: { kind: "text", typed: true, toolUseId: id, answer: text },
		};
	}
	return { content: [{ type: "text", text }], meta: { kind: "text" } };
}

// ------------------------------------------------------------------ choosing the model client

export interface ClientChoice {
	client: TutorClient;
	ownKey: boolean;
	simulated: boolean;
}

/** The learner's own key if they are on that plan, else the owner's key, else the simulated tutor. */
export async function chooseClient(deps: AppDeps, userId: string): Promise<ClientChoice> {
	const key = await ownKeyFor(deps.db, deps.env, userId);
	if (key) {
		const make = deps.makeAnthropic ?? ((k: string) => new Anthropic({ apiKey: k }) as unknown as NonNullable<AppDeps["anthropic"]>);
		return { client: make(key) as unknown as TutorClient, ownKey: true, simulated: false };
	}
	const [sub] = await deps.db.select({ plan: subscriptions.plan }).from(subscriptions).where(eq(subscriptions.userId, userId)).limit(1);
	// An Own key learner with no usable key never spends the owner's key.
	if (deps.anthropic && sub?.plan !== "own_key") return { client: deps.anthropic as unknown as TutorClient, ownKey: false, simulated: false };
	return { client: simulatedClient(), ownKey: false, simulated: true };
}

// ------------------------------------------------------------------ preparing a turn

/** What prepareTurn takes: a learner turn, or the system handing finished background work to the tutor. */
export type TurnRequest = TurnInput | { type: "jobs" };

export async function prepareTurn(deps: AppDeps, args: { userId: string; chatId: string; input: TurnRequest }): Promise<PreparedTurn> {
	const { db, env } = deps;
	const now = nowOf(deps);
	const chat = await loadChat(db, args.userId, args.chatId);
	if (!chat) throw new TutorError(404, "No such chat");
	const stale = chat.runningSince ? now.getTime() - chat.runningSince.getTime() > STALE_RUNNING_MS : true;
	if (chat.running && !stale) throw new TutorError(409, "The tutor is still answering");

	const messages = await loadMessages(db, chat.id);
	const agent = chat.agent as TutorAgent;
	const input = args.input;
	let built: Built | null = null;
	if (input.type === "start") {
		const only = messages.length === 1 && messages[0]!.meta?.kind === "opening";
		if (!only) throw new TutorError(400, "This chat has already started");
	} else {
		if (messages.length === 0) throw new TutorError(400, "This chat has not started");
		if (input.type === "jobs") {
			if (pendingToolUse(messages)) throw new TutorError(409, "The learner has a question to answer first");
			built = { content: [], meta: { kind: "job-result" } };
		} else {
			built = buildUserMessage(input, messages, agent);
			if (input.type === "text" && input.fileIds?.length) {
				const attached = await attachFiles(db, args.userId, input.fileIds);
				if (!attached.ok) throw new TutorError(attached.status, attached.error);
				built = { content: [...built.content, ...attached.blocks], meta: { ...built.meta, files: attached.refs } };
			}
			// A message with only files has no words; the model may not be sent an empty text block.
			built = { ...built, content: built.content.filter((b) => !(b.type === "text" && !String(b.text ?? "").trim())) };
		}
	}

	// Budget, before any model call. A refusal is calm and carries the notice.
	const admission = await admit(db, env, args.userId, "turn", { chatId: chat.id }, now);
	if (!admission.ok) {
		throw new TutorError(402, admission.notice.title, { code: admission.code, notice: admission.notice });
	}

	// One turn at a time: take the chat only if nobody else just did.
	const locked = await db
		.update(chats)
		.set({ running: true, runningSince: now })
		.where(
			and(
				eq(chats.id, chat.id),
				or(eq(chats.running, false), lt(chats.runningSince, new Date(now.getTime() - STALE_RUNNING_MS))),
			),
		)
		.returning({ id: chats.id });
	if (locked.length === 0) throw new TutorError(409, "The tutor is still answering");

	let history = messages;
	let userRow: StoredMessage | null = null;
	let choice: ClientChoice;
	try {
		choice = await chooseClient(deps, args.userId);
		if (built) {
			// Finished background work goes to the tutor with the learner's next message.
			const delivered = await takeJobResults(db, chat.id, now);
			if (delivered.ids.length) built = { content: [...built.content, ...delivered.blocks], meta: { ...built.meta, jobIds: delivered.ids } };
			if (built.content.length === 0) throw new TutorError(409, "There is nothing to send");
			userRow = await appendMessage(db, chat.id, { seq: (messages.at(-1)?.seq ?? 0) + 1, role: "user", content: built.content, meta: built.meta }, now);
			history = [...messages, userRow];
		}
		await db.update(chats).set({ lastLearnerAt: now, updatedAt: now }).where(eq(chats.id, chat.id));
	} catch (err) {
		await releaseChat(deps, chat.id);
		throw err;
	}

	return {
		chatId: chat.id,
		run: (emit) => runTurn(deps, { userId: args.userId, chat, history, userRow, choice, emit }),
	};
}

async function releaseChat(deps: AppDeps, chatId: string): Promise<void> {
	try {
		await deps.db.update(chats).set({ running: false, runningSince: null, updatedAt: nowOf(deps) }).where(eq(chats.id, chatId));
	} catch (err) {
		console.error("[tutor] could not release chat", chatId, err instanceof Error ? err.message : err);
	}
}

// ------------------------------------------------------------------ running a turn

interface RunArgs {
	userId: string;
	chat: Chat;
	history: StoredMessage[];
	/** The learner's message saved for this turn, removed again if the model never answered. */
	userRow: StoredMessage | null;
	choice: ClientChoice;
	emit: (event: TutorStreamEvent) => void;
}

function calmError(err: unknown, ownKey: boolean): { message: string; code: string } {
	const status = (err as { status?: number })?.status;
	if (status === 401 || status === 403) {
		return ownKey
			? { message: "Your own key was not accepted. Check it in Settings.", code: "own_key" }
			: { message: "The tutor is not available right now. Please try again later.", code: "unavailable" };
	}
	if (status === 429 || status === 529 || status === 503) return { message: "The tutor is busy. Try again in a moment.", code: "busy" };
	return { message: "The tutor could not answer. Try again.", code: "failed" };
}

export async function runTurn(deps: AppDeps, args: RunArgs): Promise<void> {
	const { db, env } = deps;
	const { chat, choice } = args;
	// A closed connection must never stop the turn: emitting is best effort.
	const emit = (event: TutorStreamEvent) => {
		try {
			args.emit(event);
		} catch {
			/* the client went away; the turn carries on */
		}
	};
	let history = args.history;
	let agent = chat.agent as TutorAgent;
	let plan = (chat.plan as Plan | null) ?? null;
	let savedAssistant = false;
	let failed = false;
	const seen = new Set(toTranscript(history).items.map((i) => i.id));
	const nextSeq = () => (history.at(-1)?.seq ?? 0) + 1;

	const emitNewItems = () => {
		for (const item of toTranscript(history).items) {
			if (seen.has(item.id)) continue;
			seen.add(item.id);
			if (item.type !== "tutor" && item.type !== "learner") emit({ type: "item", item });
		}
	};

	try {
		for (let step = 0; step < MAX_STEPS; step++) {
			emit({ type: "status", status: "thinking" });
			const rowId = crypto.randomUUID();
			const params = {
				model: env.TUTOR_MODEL,
				max_tokens: 16000,
				system: [{ type: "text", text: systemPrompt(agent), cache_control: { type: "ephemeral" } }],
				tools: toolsFor(agent),
				tool_choice: { type: "auto", disable_parallel_tool_use: true },
				messages: await toModelMessages(db, args.userId, history),
				output_config: { effort: env.TUTOR_EFFORT },
				betas: ["server-side-fallback-2026-07-01", "compact-2026-01-12"],
				fallbacks: "default",
				context_management: { edits: [{ type: "compact_20260112" }] },
			} as unknown as BetaMessageStreamParams;

			const stream = choice.client.beta.messages.stream(params);
			const writing = new Set<number>();
			for await (const ev of stream) {
				if (ev.type === "content_block_start" && ev.content_block) {
					const t = ev.content_block.type;
					if (t === "server_tool_use") emit({ type: "status", status: "searching" });
					else if (t === "thinking") emit({ type: "status", status: "thinking" });
				} else if (ev.type === "content_block_delta" && ev.delta?.type === "text_delta" && ev.delta.text && ev.index !== undefined) {
					if (!writing.has(ev.index)) {
						writing.add(ev.index);
						emit({ type: "status", status: "writing" });
					}
					emit({ type: "text", itemId: `${rowId}:${ev.index}`, delta: ev.delta.text });
				}
			}
			const final = await stream.finalMessage();

			if (!choice.simulated) {
				await recordUsage(db, {
					userId: args.userId,
					chatId: chat.id,
					work: "turn",
					model: final.model || env.TUTOR_MODEL,
					usage: final.usage ?? {},
					ownKey: choice.ownKey,
					now: nowOf(deps),
				}).catch((err) => console.error("[tutor] could not record usage:", err instanceof Error ? err.message : err));
			}

			const stop = final.stop_reason;
			if (stop === "refusal") {
				emit({ type: "error", message: "The tutor can't help with that. Try asking in a different way.", code: "refusal" });
				return;
			}
			let content = final.content;
			if (stop === "max_tokens") {
				// A tool call cut off in the middle cannot be replayed.
				content = content.filter((b) => b.type !== "tool_use" && b.type !== "server_tool_use");
			}
			if (content.length === 0) {
				if (stop === "max_tokens") emit({ type: "error", message: "The answer was cut short. Try again.", code: "max_tokens" });
				return;
			}

			let row = await appendMessage(db, chat.id, { id: rowId, seq: nextSeq(), role: "assistant", content }, nowOf(deps));
			history = [...history, row];
			savedAssistant = true;

			if (stop === "max_tokens") {
				emit({ type: "error", message: "The answer was cut short. Ask me to carry on.", code: "max_tokens" });
				emitNewItems();
				break;
			}
			if (stop === "pause_turn" || stop === "compaction") continue;

			const uses = content.filter((b) => b.type === "tool_use");
			if (uses.length === 0) {
				emitNewItems();
				break;
			}

			// Run every client tool call. Question tools are checked here and answered by the learner.
			const results: Array<{ tool_use_id: string; content: string | Block[]; is_error?: boolean }> = [];
			const allowed = clientToolNames(agent);
			const before = history.slice(0, -1);
			const open = openProblem(before);
			let question: Block | null = null;
			let handedOver = false;
			for (const use of uses) {
				const id = String(use.id);
				const name = String(use.name);
				const input = (use.input ?? {}) as Record<string, unknown>;
				const refuse = (text: string) => results.push({ tool_use_id: id, content: text, is_error: true });
				if (!allowed.has(name)) {
					refuse(`${name} is not available to you. Use only the tools you were given.`);
					continue;
				}
				if (isTeachingTool(name)) {
					const ran = await runTeachingTool({ deps, userId: args.userId, chatId: chat.id, toolUseId: id, paid: !choice.simulated }, name, input);
					results.push({ tool_use_id: id, content: ran.content, ...(ran.isError ? { is_error: true } : {}) });
					continue;
				}
				if (QUESTION_TOOLS.has(name)) {
					if (question) {
						refuse("Ask one question at a time. Ask this one after he has answered.");
						continue;
					}
					const problem = checkQuestion(name, input, plan, open !== null);
					if (problem) {
						refuse(problem);
						continue;
					}
					if (name === "quiz" || name === "explain") {
						plan = { ...plan!, current: String(input.nodeId) };
						await db.update(chats).set({ plan }).where(eq(chats.id, chat.id));
					}
					question = use;
					continue;
				}
				if (name === "plan_init") {
					const parsed = parsePlan(String(input.mermaid ?? ""));
					if (!parsed.ok) {
						refuse(parsed.error);
						continue;
					}
					plan = parsed.plan;
					await db.update(chats).set({ plan }).where(eq(chats.id, chat.id));
					results.push({ tool_use_id: id, content: `Plan saved. Node ids: ${parsed.plan.nodes.map((n) => n.id).join(", ")}.` });
				} else if (name === "probe_done") {
					handedOver = true;
					results.push({ tool_use_id: id, content: HANDOFF_RESULT });
				} else if (name === "conclude") {
					if (!open) {
						refuse("There is no open problem to conclude.");
						continue;
					}
					results.push({
						tool_use_id: id,
						content: "Recorded. The learner now sees your model solution. Say your closing words about his work and end your turn. Do not pose another problem until he asks for the next one.",
					});
					const outcome = String(input.outcome);
					if (outcome === "solved" || outcome === "solvedWithHints") void track(db, { userId: args.userId, name: "practice_solved", props: { chatId: chat.id, outcome } });
				}
			}

			if (question) {
				// The learner's answer will carry the results of the other calls in this reply.
				if (results.length) {
					const meta: MessageMeta = {
						pendingResults: results.map((r) => ({ ...r, content: typeof r.content === "string" ? r.content : r.content.map((b) => (b.type === "text" ? String(b.text) : "[a picture]")).join("\n") })),
					};
					await setMessageMeta(db, row.id, meta);
					row = { ...row, meta };
					history = [...history.slice(0, -1), row];
				}
				emitNewItems();
				break;
			}

			const user = await appendMessage(
				db,
				chat.id,
				{ seq: nextSeq(), role: "user", content: results.map((r) => toolResult(r.tool_use_id, r.content, r.is_error === true)), meta: { kind: handedOver ? "handoff" : "tool-result" } },
				nowOf(deps),
			);
			history = [...history, user];
			emitNewItems();
			if (handedOver) {
				agent = "teacher";
				await db.update(chats).set({ agent }).where(eq(chats.id, chat.id));
			}
		}
		const view = toTranscript(history);
		emit({ type: "done", agent, pending: view.pending });
	} catch (err) {
		console.error(`[tutor] turn in chat ${chat.id} failed:`, err instanceof Error ? err.message : err);
		// If nothing of the model's answer was saved, take the learner's input back so they can send it again.
		failed = true;
		if (!savedAssistant && args.userRow) {
			await deleteMessage(db, args.userRow.id).catch(() => undefined);
			// Background results that rode on that message go back to waiting.
			if (args.userRow.meta?.jobIds?.length) await undeliver(db, args.userRow.meta.jobIds).catch(() => undefined);
		}
		const calm = calmError(err, choice.ownKey);
		emit({ type: "error", message: calm.message, code: calm.code });
	} finally {
		await releaseChat(deps, chat.id);
		// Work that finished during this turn goes to the tutor now, if nothing is waiting on the learner.
		if (!failed && !choice.simulated) {
			void hasUndelivered(db, chat.id)
				.then((has) => (has ? wakeTutor(deps, args.userId, chat.id) : undefined))
				.catch(() => undefined);
		}
	}
}

/**
 * Hand finished background work to the tutor and let it carry on, with nobody listening: the answer is saved
 * and shows when the learner looks. Does nothing when the learner has a question open, the tutor is busy,
 * the budget is used, or this server has no AI key.
 */
export async function wakeTutor(deps: AppDeps, userId: string, chatId: string): Promise<boolean> {
	try {
		if ((await chooseClient(deps, userId)).simulated) return false;
		const prepared = await prepareTurn(deps, { userId, chatId, input: { type: "jobs" } });
		await prepared.run(() => undefined);
		return true;
	} catch (err) {
		if (!(err instanceof TutorError)) console.error("[tutor] could not wake the tutor:", err instanceof Error ? err.message : err);
		return false;
	}
}

/** Checks a question tool call beyond its schema. Returns what to tell the model, or null when it is fine. */
function checkQuestion(name: string, input: Record<string, unknown>, plan: Plan | null, problemOpen: boolean): string | null {
	if (GRADED_TOOLS.has(name)) {
		const options = (Array.isArray(input.options) ? input.options : []) as Array<{ value?: unknown }>;
		const values = options.map((o) => String(o.value));
		const correct = (Array.isArray(input.correctAnswer) ? input.correctAnswer : []).map(String);
		if (options.length < 2) return "A multiple choice question needs at least two options.";
		if (new Set(values).size !== values.length) return "Each option needs its own value.";
		if (correct.length === 0 || correct.some((v) => !values.includes(v))) return "correctAnswer must list the values of the correct options.";
		if (input.multiSelect !== true && correct.length !== 1) return "Exactly one option can be correct unless multiSelect is true.";
	}
	if (name === "recall" || name === "explain") {
		if (!String(input.correctAnswer ?? "").trim()) return "Commit the correct answer before you ask.";
	}
	if (name === "quiz" || name === "explain") {
		if (!plan) return "Write the plan with plan_init before you quiz.";
		const node = String(input.nodeId ?? "");
		if (!plan.nodes.some((n) => n.id === node)) return `nodeId must be one of the plan's node ids: ${plan.nodes.map((n) => n.id).join(", ")}.`;
	}
	if (name === "problem" && problemOpen) return "A problem is already open. Conclude it before you pose another.";
	return null;
}
