/**
 * Stored messages -> what the learner sees. The one rule that matters: an unanswered question or an open
 * problem never carries its answer, explanation or model solution.
 */
import type { CodeSpec, QuestionOption, TranscriptItem } from "@renfy/core/contract";
import { isRunnableLanguage } from "@renfy/core/plugins";
import { drawingIds, isDrawingNote } from "./plugins/drawing.ts";
import { GRADED_TOOLS, NODE_TOOLS, PROBLEM_TOOLS, QUESTION_TOOLS } from "./tools.ts";
import { parsePlan } from "./plan.ts";
import { isTeachingTool, teachingItem, type TranscriptContext } from "./teaching.ts";
import type { Block, StoredMessage } from "./types.ts";

const TOOL_LABEL = { probe: "probe", recall: "recall", quiz: "quiz", explain: "explain", ask_user_question: "ask", coding_question: "code" } as const;

const asString = (v: unknown) => (typeof v === "string" ? v : "");
const asOptions = (v: unknown): QuestionOption[] =>
	Array.isArray(v)
		? v.flatMap((o) => {
				const r = o as Record<string, unknown>;
				return typeof r?.label === "string" && typeof r?.value === "string"
					? [{ label: r.label, value: r.value, ...(typeof r.description === "string" ? { description: r.description } : {}) }]
					: [];
			})
		: [];

/** How the editor opens for a coding question or problem. The tests and the model solution stay on the server. */
export function codeSpecOf(input: Record<string, unknown>): CodeSpec {
	const language = asString(input.language).trim();
	const tests = input.tests as { code?: unknown } | undefined;
	return {
		language,
		...(asString(input.starterCode) ? { starterCode: asString(input.starterCode) } : {}),
		runnable: isRunnableLanguage(language) && typeof tests?.code === "string" && tests.code.trim() !== "",
	};
}

export interface Pending {
	/** The tool_use block waiting for the learner. */
	toolUse: Block;
	/** The assistant message it is in. */
	messageId: string;
}

/** Ids of tool calls the server refused with an error result. They never reach the learner. */
export function refusedIds(messages: readonly StoredMessage[]): Set<string> {
	const ids = new Set<string>();
	for (const m of messages) {
		for (const r of m.meta?.pendingResults ?? []) if (r.is_error) ids.add(r.tool_use_id);
		if (m.role !== "user") continue;
		for (const b of m.content) if (b.type === "tool_result" && b.is_error === true) ids.add(String(b.tool_use_id));
	}
	return ids;
}

/** The question tool call that still needs an answer (the last message is an assistant message holding one). */
export function pendingToolUse(messages: readonly StoredMessage[]): Pending | null {
	const last = messages.at(-1);
	if (!last || last.role !== "assistant") return null;
	const refused = refusedIds(messages);
	const use = last.content.find((b) => b.type === "tool_use" && QUESTION_TOOLS.has(String(b.name)) && !refused.has(String(b.id)));
	return use ? { toolUse: use, messageId: last.id } : null;
}

/** The problem that has been posed and not concluded or dismissed, if any. */
export interface OpenProblem {
	id: string;
	statement: string;
	modelSolution: string;
	/** Which tool posed it: "problem" or a plugin's, such as "coding_problem". */
	tool: string;
	input: Record<string, unknown>;
}

export function openProblem(messages: readonly StoredMessage[]): OpenProblem | null {
	const refused = refusedIds(messages);
	let open: OpenProblem | null = null;
	for (const m of messages) {
		if (m.role === "assistant") {
			for (const b of m.content) {
				if (b.type !== "tool_use" || refused.has(String(b.id))) continue;
				const input = (b.input ?? {}) as Record<string, unknown>;
				if (PROBLEM_TOOLS.has(String(b.name))) open = { id: String(b.id), statement: asString(input.statement), modelSolution: asString(input.modelSolution), tool: String(b.name), input };
				else if (b.name === "conclude") open = null;
			}
		} else if (m.meta?.kind === "dismiss") open = null;
	}
	return open;
}

export function toTranscript(messages: readonly StoredMessage[], ctx?: TranscriptContext): { items: TranscriptItem[]; pending: string | null } {
	const items: TranscriptItem[] = [];
	const refused = refusedIds(messages);
	const questionAt = new Map<string, number>();
	const problems = new Map<string, { statement: string; modelSolution: string; mode: "recall" | "discrimination" | "composition"; language: string }>();
	let openId: string | null = null;
	const at = (m: StoredMessage) => m.createdAt.toISOString();

	for (const m of messages) {
		if (m.role === "assistant") {
			m.content.forEach((b, index) => {
				if (b.type === "text") {
					const text = asString(b.text).trim();
					if (text) items.push({ type: "tutor", id: `${m.id}:${index}`, markdown: text, at: at(m) });
					return;
				}
				if (b.type !== "tool_use" || refused.has(String(b.id))) return;
				const id = String(b.id);
				const input = (b.input ?? {}) as Record<string, unknown>;
				const name = String(b.name);
				if (name in TOOL_LABEL) {
					const tool = TOOL_LABEL[name as keyof typeof TOOL_LABEL];
					const stage = input.stage === "predict" || input.stage === "check" ? input.stage : undefined;
					const options = asOptions(input.options);
					questionAt.set(id, items.length);
					items.push({
						type: "question",
						id,
						tool,
						...(stage ? { stage } : {}),
						question: asString(input.question),
						...(asString(input.details) ? { details: asString(input.details) } : {}),
						...(options.length ? { options } : {}),
						...(input.multiSelect === true ? { multiSelect: true } : {}),
						...(name === "coding_question" ? { code: codeSpecOf(input) } : {}),
						at: at(m),
					});
				} else if (name === "plan_init") {
					const parsed = parsePlan(asString(input.mermaid));
					if (parsed.ok) items.push({ type: "plan", id, mermaid: parsed.plan.mermaid, nodes: parsed.plan.nodes, at: at(m) });
				} else if (PROBLEM_TOOLS.has(name)) {
					const mode = ["recall", "discrimination", "composition"].includes(asString(input.mode)) ? (input.mode as "recall") : "recall";
					problems.set(id, { statement: asString(input.statement), modelSolution: asString(input.modelSolution), mode, language: name === "coding_problem" ? asString(input.language) : "" });
					openId = id;
					items.push({ type: "problem", id, statement: asString(input.statement), mode, at: at(m), open: true, ...(name === "coding_problem" ? { code: codeSpecOf(input) } : {}) });
				} else if (isTeachingTool(name)) {
					const shown = teachingItem(b, at(m), ctx);
					if (shown) items.push(shown);
				} else if (name === "conclude") {
					const closed = openId ? problems.get(openId) : undefined;
					if (openId) closeProblem(items, openId);
					const outcome = asString(input.outcome);
					items.push({
						type: "conclusion",
						id,
						outcome: (["solved", "solvedWithHints", "movedOn", "surrendered"].includes(outcome) ? outcome : "movedOn") as "solved",
						verdict: asString(input.verdict),
						...(closed ? { modelSolution: closed.modelSolution } : {}),
						at: at(m),
					});
					openId = null;
				}
			});
			continue;
		}

		// A learner message.
		const meta = m.meta;
		const kind = meta?.kind;
		if (kind === "opening" || kind === "handoff" || kind === "tool-result" || kind === "next" || kind === "job-result") continue;
		if (kind === "dismiss") {
			const closed = openId ? problems.get(openId) : undefined;
			if (openId) closeProblem(items, openId);
			items.push({
				type: "conclusion",
				id: `${m.id}:dismiss`,
				outcome: "dismissed",
				verdict: "You moved on without answering.",
				...(closed ? { modelSolution: closed.modelSolution } : {}),
				at: at(m),
			});
			openId = null;
			continue;
		}
		if (kind === "answer" && meta?.toolUseId) {
			const idx = questionAt.get(meta.toolUseId);
			const q = idx === undefined ? undefined : items[idx];
			const stored = findToolUse(messages, meta.toolUseId);
			if (q && q.type === "question" && stored) {
				const input = (stored.input ?? {}) as Record<string, unknown>;
				const answer = meta.answer ?? meta.grade?.answer ?? "";
				const graded = GRADED_TOOLS.has(String(stored.name));
				const correctValues = Array.isArray(input.correctAnswer) ? (input.correctAnswer as unknown[]).map(String) : [];
				const correctText = graded
					? correctValues.map((v) => asOptions(input.options).find((o) => o.value === v)?.label ?? v).join("; ")
					: asString(input.correctAnswer);
				const drawings = drawingIds(m);
				q.answered = {
					answer,
					...(meta.confidence ? { confidence: meta.confidence } : {}),
					...(meta.dontKnow ? { dontKnow: true } : {}),
					...(graded && meta.grade ? { correct: meta.grade.correct } : {}),
					...(correctText ? { correctAnswer: correctText } : {}),
					...(asString(input.explanation) ? { explanation: asString(input.explanation) } : {}),
					...(stored.name === "coding_question" && asString(input.modelSolution) ? { modelSolution: asString(input.modelSolution) } : {}),
					...(meta.run ? { run: meta.run } : {}),
					...(drawings.length ? { drawings } : {}),
				};
			}
			continue;
		}
		const text = userText(m);
		const drawings = drawingIds(m);
		const withDrawings = drawings.length ? { drawings } : {};
		if (kind === "code") {
			const code = typeof meta?.answer === "string" ? meta.answer : "";
			const language = meta?.language || (openId ? problems.get(openId)?.language : "") || "text";
			if (code) {
				items.push({
					type: "submission",
					id: `${m.id}:0`,
					language,
					code,
					...(meta?.thinking ? { thinking: meta.thinking } : {}),
					...(meta?.run ? { run: meta.run } : {}),
					at: at(m),
					...withDrawings,
				});
			}
			continue;
		}
		if (kind === "thinking") {
			if (text) items.push({ type: "thinking", id: `${m.id}:0`, text, at: at(m), ...withDrawings });
			continue;
		}
		// Plain text, or text typed in place of an answer: the question counts as answered by what he wrote.
		if (meta?.typed && meta.toolUseId) {
			const idx = questionAt.get(meta.toolUseId);
			const q = idx === undefined ? undefined : items[idx];
			if (q && q.type === "question") {
				q.answered = { answer: text, ...(drawings.length ? { drawings } : {}) };
				continue;
			}
		}
		const files = meta?.files ?? [];
		if (text || files.length) items.push({ type: "learner", id: `${m.id}:0`, text, at: at(m), ...(files.length ? { files } : {}), ...withDrawings });
	}

	// The plan shows where the lesson is: the latest node a question was about.
	const plans = items.filter((i) => i.type === "plan");
	const lastPlan = plans.at(-1);
	if (lastPlan && lastPlan.type === "plan") {
		let current: string | undefined;
		let seenPlan = false;
		for (const m of messages) {
			if (m.role !== "assistant") continue;
			for (const b of m.content) {
				if (b.type !== "tool_use" || refused.has(String(b.id))) continue;
				if (b.name === "plan_init" && b.id === lastPlan.id) seenPlan = true;
				else if (seenPlan && NODE_TOOLS.has(String(b.name))) {
					const node = asString((b.input as Record<string, unknown>)?.nodeId);
					if (lastPlan.nodes.some((n) => n.id === node)) current = node;
				}
			}
		}
		if (current) lastPlan.current = current;
	}

	const waiting = pendingToolUse(messages);
	const pending = waiting && !refused.has(String(waiting.toolUse.id)) ? String(waiting.toolUse.id) : openId;
	return { items, pending };
}

function closeProblem(items: TranscriptItem[], id: string): void {
	const p = items.find((i) => i.type === "problem" && i.id === id);
	if (p && p.type === "problem") p.open = false;
}

function findToolUse(messages: readonly StoredMessage[], id: string): Block | undefined {
	for (const m of messages) if (m.role === "assistant") for (const b of m.content) if (b.type === "tool_use" && b.id === id) return b;
	return undefined;
}

/** The words the learner typed in a user message. */
function userText(m: StoredMessage): string {
	const meta = m.meta;
	if (meta?.kind === "thinking" || meta?.typed) {
		if (typeof meta.answer === "string") return meta.answer;
	}
	const parts: string[] = [];
	for (const b of m.content) if (b.type === "text" && !isDrawingNote(asString(b.text))) parts.push(asString(b.text));
	return parts.join("\n").trim();
}
