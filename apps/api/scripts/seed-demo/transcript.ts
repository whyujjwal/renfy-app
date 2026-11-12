/**
 * Builds a tutor chat the way the runner stores one, and refuses to build anything the app could not replay.
 *
 * The rules it keeps are the ones in services/tutor/runner.ts:
 * - the first message is the learner's opening, marked `opening`;
 * - a reply may hold at most one question; the learner's next message answers it, and carries the results of the
 *   reply's other tool calls (which the reply keeps in `meta.pendingResults` until then);
 * - a reply with tool calls and no question is followed at once by a message of their results, then the tutor goes on;
 * - `probe_done` hands the lesson to the teacher; a plan is written with `plan_init`, and a question about a plan
 *   node must name one of its nodes.
 *
 * Messages carry offsets in seconds from the start of the chat. `schedule` turns them into real times.
 */
import { codeSubmissionText, type CodeRun } from "@renfy/core/plugins";
import type { TutorAgent } from "@renfy/core/contract";
import { HANDOFF_RESULT } from "../../src/services/tutor/runner.ts";
import { parsePlan, type Plan } from "../../src/services/tutor/plan.ts";
import { BACKGROUND_NOTE } from "../../src/services/tutor/teaching.ts";
import { GRADED_TOOLS, NODE_TOOLS, PROBLEM_TOOLS, QUESTION_TOOLS } from "../../src/services/tutor/tools.ts";
import type { Block, MessageMeta } from "../../src/services/tutor/types.ts";

export interface BuiltMessage {
	id: string;
	seq: number;
	role: "user" | "assistant";
	content: Block[];
	meta: MessageMeta | null;
	/** Seconds after the chat started. */
	offset: number;
}

export type WorkKind = "research" | "visual" | "demo";

export interface BuiltJob {
	toolUseId: string;
	kind: WorkKind;
	/** What the learner sees: the question for research, the title for a figure or a demonstration. */
	title: string;
	messageId: string;
	/** The brief the tutor sent. */
	input: Record<string, unknown>;
}

export interface Delivery {
	messageId: string;
	toolUseIds: string[];
}

interface PendingQuestion {
	use: Block;
	results: Array<{ tool_use_id: string; content: string; is_error?: boolean }>;
}

const alphabet = "abcdefghijklmnopqrstuvwxyz0123456789";
const toolUseId = (): string => `toolu_${Array.from({ length: 24 }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join("")}`;
const uuid = (): string => crypto.randomUUID();

export const text = (t: string): Block => ({ type: "text", text: t });
export const tool = (name: string, input: Record<string, unknown>): Block => ({ type: "tool_use", id: toolUseId(), name, input });

const toolResult = (id: string, content: string): Block => ({ type: "tool_result", tool_use_id: id, content });

const WHAT: Record<WorkKind, string> = { research: "The notes", visual: "The figure", demo: "The demonstration" };
const startedText = (kind: WorkKind) =>
	`Started in the background. Carry on with the lesson and do not wait or mention waiting. ${WHAT[kind]} will ${kind === "research" ? "arrive later as a message from the system; cite the sources when you use them" : "appear in the lesson when ready, and you will be told"}.`;

const CONCLUDE_RESULT =
	"Recorded. The learner now sees your model solution. Say your closing words about his work and end your turn. Do not pose another problem until he asks for the next one.";

/** A small, steady pseudo-random wobble so gaps between messages do not all look alike. */
const wobble = (n: number, range: number): number => (Math.imul(n + 1, 2654435761) >>> 0) % range;

export class Transcript {
	readonly messages: BuiltMessage[] = [];
	readonly labels = new Map<string, string>();
	readonly jobs: BuiltJob[] = [];
	readonly deliveries: Delivery[] = [];
	plan: Plan | null = null;
	agent: TutorAgent;
	private clock = 0;
	private pending: PendingQuestion | null = null;
	private problemOpen: string | null = null;

	constructor(agent: TutorAgent = "prober") {
		this.agent = agent;
	}

	private push(role: "user" | "assistant", content: Block[], meta: MessageMeta | null, secs: number, label?: string): BuiltMessage {
		this.clock += secs;
		const m: BuiltMessage = { id: uuid(), seq: this.messages.length + 1, role, content, meta: meta && Object.keys(meta).length ? meta : null, offset: this.clock };
		this.messages.push(m);
		if (label) {
			if (this.labels.has(label)) throw new Error(`the label ${label} is used twice`);
			this.labels.set(label, m.id);
		}
		return m;
	}

	private assistantSecs = (given?: number) => given ?? 22 + wobble(this.messages.length, 30);
	private learnerSecs = (given?: number) => given ?? 70 + wobble(this.messages.length, 110);

	/** The learner's first message. */
	opening(words: string): this {
		if (this.messages.length) throw new Error("the opening comes first");
		this.push("user", [text(words)], { kind: "opening" }, 0);
		return this;
	}

	/** One reply from the tutor. */
	tutor(blocks: Block[], opts: { label?: string; secs?: number } = {}): this {
		if (this.pending) throw new Error("a question is open: answer it before the tutor speaks again");
		if (this.messages.at(-1)?.role !== "user") throw new Error("the tutor replies to the learner, or to tool results");
		const uses = blocks.filter((b) => b.type === "tool_use");
		const questions = uses.filter((u) => QUESTION_TOOLS.has(String(u.name)));
		if (questions.length > 1) throw new Error("ask one question at a time");

		const results: PendingQuestion["results"] = [];
		let handedOver = false;
		for (const use of uses) {
			const name = String(use.name);
			const input = (use.input ?? {}) as Record<string, unknown>;
			const id = String(use.id);
			if (QUESTION_TOOLS.has(name)) {
				this.checkQuestion(name, input, id);
				continue;
			}
			if (name === "plan_init") {
				const parsed = parsePlan(String(input.mermaid ?? ""));
				if (!parsed.ok) throw new Error(`plan_init: ${parsed.error}`);
				this.plan = parsed.plan;
				results.push({ tool_use_id: id, content: `Plan saved. Node ids: ${parsed.plan.nodes.map((n) => n.id).join(", ")}.` });
			} else if (name === "probe_done") {
				if (this.agent !== "prober") throw new Error("only the prober hands over");
				handedOver = true;
				results.push({ tool_use_id: id, content: HANDOFF_RESULT });
			} else if (name === "conclude") {
				if (!this.problemOpen) throw new Error("there is no open problem to conclude");
				this.problemOpen = null;
				results.push({ tool_use_id: id, content: CONCLUDE_RESULT });
			} else if (name === "research" || name === "visual" || name === "demo") {
				if (this.agent !== "teacher") throw new Error("only the teacher sends work to the background");
				const title = (name === "research" ? String(input.question ?? "") : String(input.title ?? "")).trim();
				if (!title) throw new Error(`${name} needs its question or title`);
				this.jobs.push({ toolUseId: id, kind: name, title, messageId: "", input });
				results.push({ tool_use_id: id, content: startedText(name) });
			} else {
				throw new Error(`the builder does not know the tool ${name}`);
			}
		}

		const assistant = this.push("assistant", blocks, questions.length && results.length ? { pendingResults: results } : null, this.assistantSecs(opts.secs), opts.label);
		for (const job of this.jobs) if (job.messageId === "" && uses.some((u) => u.id === job.toolUseId)) job.messageId = assistant.id;

		const question = questions[0];
		if (question) {
			this.pending = { use: question, results };
			return this;
		}
		if (uses.length > 0) {
			// The runner answers these itself, a moment later, and the tutor carries on in the same turn.
			this.push("user", results.map((r) => toolResult(r.tool_use_id, r.content)), { kind: handedOver ? "handoff" : "tool-result" }, 1);
			if (handedOver) this.agent = "teacher";
		}
		return this;
	}

	private checkQuestion(name: string, input: Record<string, unknown>, id: string): void {
		if (GRADED_TOOLS.has(name)) {
			const options = (Array.isArray(input.options) ? input.options : []) as Array<{ value?: unknown; label?: unknown }>;
			const values = options.map((o) => String(o.value));
			const correct = (Array.isArray(input.correctAnswer) ? input.correctAnswer : []).map(String);
			if (options.length < 2) throw new Error(`${name} needs at least two options`);
			if (options.some((o) => typeof o.label !== "string" || !o.label.trim())) throw new Error(`${name} has an option with no label`);
			if (new Set(values).size !== values.length) throw new Error(`${name} has two options with one value`);
			if (correct.length === 0 || correct.some((v) => !values.includes(v))) throw new Error(`${name}: correctAnswer must name an option`);
			if (input.multiSelect !== true && correct.length !== 1) throw new Error(`${name}: exactly one option can be correct`);
			if (typeof input.explanation !== "string" || !input.explanation.trim()) throw new Error(`${name} needs an explanation`);
		}
		if ((name === "recall" || name === "explain") && !String(input.correctAnswer ?? "").trim()) throw new Error(`${name} needs the committed answer`);
		if (name === "coding_question" || name === "coding_problem") {
			if (!String(input.language ?? "").trim() || !String(input.modelSolution ?? "").trim()) throw new Error(`${name} needs a language and a model solution`);
		}
		if (NODE_TOOLS.has(name)) {
			if (!this.plan) throw new Error(`${name} comes after the plan`);
			const node = String(input.nodeId ?? "");
			if (!this.plan.nodes.some((n) => n.id === node)) throw new Error(`${name}: ${node} is not a node of the plan`);
			this.plan = { ...this.plan, current: node };
		}
		if (PROBLEM_TOOLS.has(name)) {
			if (this.problemOpen) throw new Error("a problem is already open");
			if (this.agent !== "practitioner") throw new Error("only the practitioner poses problems");
			this.problemOpen = id;
		}
	}

	private take(): PendingQuestion {
		if (!this.pending) throw new Error("there is no open question to answer");
		const p = this.pending;
		this.pending = null;
		return p;
	}

	private withPending(p: PendingQuestion, answer: Block): Block[] {
		return [...p.results.map((r) => toolResult(r.tool_use_id, r.content)), answer];
	}

	/**
	 * The learner answers the open question: option values for a multiple choice question (graded here, as the
	 * server does), words for the rest. `sure` is how sure they said they were, 1 to 3.
	 */
	answer(value: string | string[], opts: { sure?: 1 | 2 | 3; secs?: number } = {}): this {
		const peek = this.pending;
		if (!peek) throw new Error("there is no open question to answer");
		const name = String(peek.use.name);
		if (PROBLEM_TOOLS.has(name)) throw new Error("a problem is answered with think() or submit()");
		if (name === "coding_question") throw new Error("a coding question is answered with answerCode()");
		const p = this.take();
		const id = String(p.use.id);
		const input = (p.use.input ?? {}) as Record<string, unknown>;
		const secs = this.learnerSecs(opts.secs);
		if (GRADED_TOOLS.has(name) && name !== "explain" && name !== "recall") {
			const picked = (Array.isArray(value) ? value : [value]).filter((v) => v !== "");
			const options = (input.options as Array<{ value: string }>).map((o) => o.value);
			if (picked.length === 0 || picked.some((v) => !options.includes(v))) throw new Error(`${picked.join(",")} is not one of the options`);
			if (input.multiSelect !== true && picked.length > 1) throw new Error("pick one answer");
			const correctValues = (input.correctAnswer as unknown[]).map(String);
			const correct = picked.length === correctValues.length && picked.every((v) => correctValues.includes(v));
			const result = JSON.stringify({ result: correct ? "correct" : "incorrect", picked, ...(opts.sure ? { confidence: `${opts.sure} of 3` } : {}) });
			this.push(
				"user",
				this.withPending(p, toolResult(id, result)),
				{ kind: "answer", toolUseId: id, grade: { correct, answer: picked, ...(opts.sure ? { confidence: opts.sure } : {}) }, answer: picked, ...(opts.sure ? { confidence: opts.sure } : {}) },
				secs,
			);
			return this;
		}
		const words = Array.isArray(value) ? value.join(", ") : value;
		if (!words.trim()) throw new Error("write an answer");
		this.push(
			"user",
			this.withPending(p, toolResult(id, `The learner answered:\n${words}${opts.sure ? `\n(Sure: ${opts.sure} of 3)` : ""}`)),
			{ kind: "answer", toolUseId: id, answer: words, ...(opts.sure ? { confidence: opts.sure } : {}) },
			secs,
		);
		return this;
	}

	/** The learner's code for a coding question, and what their browser reported from the tests. */
	answerCode(code: string, run?: CodeRun, opts: { secs?: number } = {}): this {
		if (!this.pending || this.pending.use.name !== "coding_question") throw new Error("there is no coding question open");
		const p = this.take();
		const id = String(p.use.id);
		const input = (p.use.input ?? {}) as Record<string, unknown>;
		const words = codeSubmissionText({ language: String(input.language), code, run });
		this.push("user", this.withPending(p, toolResult(id, words)), { kind: "answer", toolUseId: id, answer: code, ...(run ? { run } : {}) }, this.learnerSecs(opts.secs));
		return this;
	}

	/** Words typed into the message box. If a question is open, they stand in for its answer. */
	say(words: string, opts: { secs?: number } = {}): this {
		if (this.problemOpen) throw new Error("while a problem is open the learner's words are their thinking: use think()");
		const secs = this.learnerSecs(opts.secs);
		if (this.pending) {
			const p = this.take();
			const id = String(p.use.id);
			this.push("user", this.withPending(p, toolResult(id, `The learner did not use the options and wrote instead:\n${words}`)), { kind: "text", typed: true, toolUseId: id, answer: words }, secs);
			return this;
		}
		this.push("user", [text(words)], { kind: "text" }, secs);
		return this;
	}

	/** The learner's thinking about an open problem. */
	think(words: string, opts: { secs?: number } = {}): this {
		if (!this.problemOpen || this.agent !== "practitioner") throw new Error("there is no problem open");
		const secs = this.learnerSecs(opts.secs);
		const line = `Your thinking:\n${words}`;
		if (this.pending && PROBLEM_TOOLS.has(String(this.pending.use.name))) {
			const p = this.take();
			const id = String(p.use.id);
			this.push("user", this.withPending(p, toolResult(id, line)), { kind: "thinking", toolUseId: id, answer: words }, secs);
		} else {
			if (this.pending) throw new Error("answer the open question first");
			this.push("user", [text(line)], { kind: "thinking", answer: words }, secs);
		}
		return this;
	}

	/**
	 * Finished background work, handed to the tutor by the system once the learner has nothing open. The message is
	 * hidden from the learner; the tutor's reply to it is not.
	 */
	jobResults(items: Array<{ toolUseId: string; body: string }>, opts: { secs?: number } = {}): this {
		if (this.pending) throw new Error("the learner has a question to answer first");
		const parts = items.map((i) => {
			const job = this.jobs.find((j) => j.toolUseId === i.toolUseId);
			if (!job) throw new Error(`no background job for ${i.toolUseId}`);
			return `<background_result kind="${job.kind}" title=${JSON.stringify(job.title)}>\n${i.body}\n</background_result>`;
		});
		const m = this.push("user", [text(`${BACKGROUND_NOTE}\n\n${parts.join("\n\n")}`)], { kind: "job-result" }, opts.secs ?? 40);
		this.deliveries.push({ messageId: m.id, toolUseIds: items.map((i) => i.toolUseId) });
		return this;
	}

	/** True while the last message is a question waiting for the learner, or a problem they have not concluded. */
	get waiting(): boolean {
		return this.pending !== null || this.problemOpen !== null;
	}

	get lastOffset(): number {
		return this.clock;
	}

	/** Real times for every message, starting at `start` and stretched by `scale`. */
	schedule(start: Date, scale = 1): Date[] {
		return this.messages.map((m) => new Date(start.getTime() + Math.round(m.offset * 1000 * scale)));
	}
}
