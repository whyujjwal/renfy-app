/**
 * Reading a finished stretch of a session, or imported notes, and folding what it teaches into the
 * learner's graph. Ported from LearnHarness (AGPL-3.0, src/agent/subagents/extraction.ts); the
 * model calls go through the model layer's helper (`chooseClient`): Renfy's helper model, or the learner's own
 * Cheap model when they bring their own AI.
 *
 * Each batch runs in order: the extractor reads it and submits ideas and chains; the auditor
 * compares the new ideas with what the graph already holds; the merger (core) writes. A batch is
 * marked as read only when its merge was written, so a failure leaves it to be read again.
 */
import { createHash } from "node:crypto";
import { batchRuns, chunkNotes, coverageOf, createCandidateSearch, auditorPrompt, AUDITOR_PROMPT, NOTES_EXTRACTOR_PROMPT, parseFindings, parseVerdicts, SESSION_EXTRACTOR_PROMPT, sourceDigest, SUBMIT_FINDINGS, SUBMIT_REVIEW, submitFindingsTool, submitReviewTool, type CoverageMessage } from "@renfy/core/graph-extract";
import { mergeFindings, type MergeStats, type SessionFindings } from "@renfy/core/graph";
import type { Chat, Db } from "@renfy/db";
import { nowOf, type AppDeps } from "../../lib/deps.ts";
import { admit } from "../budget.ts";
import { recordUsage } from "../metering.ts";
import { chooseClient, type ClientChoice } from "../tutor/runner.ts";
import { loadChat, loadMessages } from "../tutor/store.ts";
import type { Block, StoredMessage } from "../tutor/types.ts";
import { addCoverage, coveredFingerprints, getSettings, getSource, loadGraph, saveMerge, setCheckpoint } from "./store.ts";

/** The most model calls one batch may make while the extractor corrects itself. */
export const MAX_EXTRACTOR_TRIES = 3;
/** Longest one model call may take. */
export const CALL_TIMEOUT_MS = 120_000;

/** Work that has to wait: the learner's tutoring is used up for now. */
export class GraphDeferred extends Error {
	constructor(
		message: string,
		readonly until: Date,
	) {
		super(message);
	}
}

export const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");

/** How long extraction waits before it asks the budget again. */
export const DEFERRED_RETRY_MS = 30 * 60_000;

export interface ExtractionOutcome {
	status: "done" | "skipped";
	reason?: "off" | "no_chat" | "practice" | "nothing_new" | "below_threshold";
	batches: number;
	stats: MergeStats;
}

const NONE: MergeStats = { nodes: 0, chains: 0, droppedChains: 0 };
const skipped = (reason: NonNullable<ExtractionOutcome["reason"]>): ExtractionOutcome => ({ status: "skipped", reason, batches: 0, stats: NONE });
const add = (a: MergeStats, b: MergeStats): MergeStats => ({ nodes: a.nodes + b.nodes, chains: a.chains + b.chains, droppedChains: a.droppedChains + b.droppedChains });

// ------------------------------------------------------------------ which messages a chat gives

/**
 * The messages extraction reads: the teacher's, after the prober handed over. Practice sessions,
 * reviews and workouts are not read. A session still with the prober has nothing to read yet.
 * Null means "never read this chat".
 */
export function extractableMessages(chat: Pick<Chat, "agent" | "purpose">, messages: readonly StoredMessage[]): CoverageMessage[] | null {
	if (chat.agent === "practitioner" || chat.purpose === "workout" || chat.purpose === "review") return null;
	if (chat.agent !== "teacher") return [];
	let from = 0;
	messages.forEach((m, i) => {
		if (m.role === "user" && m.meta?.kind === "handoff") from = i + 1;
	});
	return messages.slice(from).map((m) => ({ id: m.id, role: m.role, content: m.content as CoverageMessage["content"] }));
}

/** How much unread teacher prose a chat holds, in tokens. Null when the chat is never read. */
export async function uncoveredTokens(db: Db, userId: string, chat: Chat): Promise<number | null> {
	const messages = extractableMessages(chat, await loadMessages(db, chat.id));
	if (messages === null) return null;
	return coverageOf(messages, await coveredFingerprints(db, userId, chat.id), sha256).uncoveredTokens;
}

// ------------------------------------------------------------------ model calls

type ToolDef = { name: string; description: string; input_schema: unknown };

interface Call {
	system: string;
	messages: Array<{ role: "user" | "assistant"; content: unknown }>;
	tool: ToolDef;
}

async function callTool(deps: AppDeps, choice: ClientChoice, userId: string, chatId: string | null, call: Call): Promise<{ content: Block[]; input: unknown } | null> {
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), CALL_TIMEOUT_MS);
	try {
		const reply = await choice.helper.stream({
			model: choice.helperName,
			maxTokens: 8000,
			system: call.system,
			// The stored shape is content blocks; a plain prompt string becomes one text block.
			messages: call.messages.map((m) => ({ role: m.role, content: typeof m.content === "string" ? [{ type: "text", text: m.content }] : (m.content as Block[]) })),
			tools: [{ name: call.tool.name, description: call.tool.description, schema: call.tool.input_schema as Record<string, unknown> }],
			toolChoice: { name: call.tool.name },
			thinking: null,
			cache: "none",
			signal: controller.signal,
		});
		await recordUsage(deps.db, { userId, chatId, work: "graph", model: reply.model || choice.helperName, usage: reply.usage ?? {}, ownKey: choice.ownKey, now: nowOf(deps), env: deps.env }).catch((err) =>
			console.error("[graph] could not record usage:", err instanceof Error ? err.message : err),
		);
		const use = reply.content.find((b) => b.type === "tool_use" && b.name === call.tool.name);
		return { content: reply.content, input: use?.input ?? null };
	} finally {
		clearTimeout(timer);
	}
}

function noteBudget(deps: AppDeps, until?: Date): never {
	throw new GraphDeferred("The budget is used up for now", until ?? new Date(nowOf(deps).getTime() + DEFERRED_RETRY_MS));
}

async function mustAdmit(deps: AppDeps, userId: string): Promise<void> {
	const a = await admit(deps.db, deps.env, userId, "graph", {}, nowOf(deps));
	if (!a.ok) noteBudget(deps);
}

/** The extractor, with the chance to correct itself when its submission fails the checks. */
async function runExtractor(
	deps: AppDeps,
	choice: ClientChoice,
	userId: string,
	chatId: string | null,
	args: { session: boolean; input: string; anchors: ReadonlySet<string> | null; existingIds: ReadonlySet<string> },
): Promise<SessionFindings> {
	const messages: Call["messages"] = [{ role: "user", content: args.input }];
	let lastError = "the extractor did not submit findings";
	for (let attempt = 0; attempt < MAX_EXTRACTOR_TRIES; attempt++) {
		const reply = await callTool(deps, choice, userId, chatId, {
			system: args.session ? SESSION_EXTRACTOR_PROMPT : NOTES_EXTRACTOR_PROMPT,
			messages,
			tool: submitFindingsTool(args.session),
		});
		const use = reply?.content.find((b) => b.type === "tool_use" && b.name === SUBMIT_FINDINGS);
		if (!reply || !use) {
			lastError = "the extractor did not call submit_findings";
			messages.push({ role: "assistant", content: reply?.content ?? [{ type: "text", text: "..." }] });
			messages.push({ role: "user", content: `You did not submit anything. Call ${SUBMIT_FINDINGS} now.` });
			continue;
		}
		const parsed = parseFindings(use.input, { anchors: args.anchors, existingIds: args.existingIds });
		if (parsed.ok) return parsed.findings;
		lastError = parsed.error;
		messages.push({ role: "assistant", content: reply.content });
		messages.push({ role: "user", content: [{ type: "tool_result", tool_use_id: String(use.id), is_error: true, content: parsed.error }] });
	}
	throw new Error(`the extractor could not give valid findings: ${lastError}`);
}

/** The auditor: which of the new ideas does the graph already have? Any failure here means "none", never an error. */
async function runAuditor(deps: AppDeps, choice: ClientChoice, userId: string, chatId: string | null, findings: SessionFindings, existing: Awaited<ReturnType<typeof loadGraph>>) {
	if (existing.nodes.length === 0 || findings.propositions.length === 0) return { links: [] };
	const search = createCandidateSearch(existing.nodes);
	try {
		const reply = await callTool(deps, choice, userId, chatId, {
			system: AUDITOR_PROMPT,
			messages: [{ role: "user", content: auditorPrompt(findings.propositions, search) }],
			tool: submitReviewTool,
		});
		return parseVerdicts(reply?.input, new Set(findings.propositions.map((p) => p.id)), new Set(existing.nodes.map((n) => n.id)));
	} catch (err) {
		if (err instanceof GraphDeferred) throw err;
		console.error("[graph] the auditor failed, so new ideas stay new:", err instanceof Error ? err.message : err);
		return { links: [] };
	}
}

// ------------------------------------------------------------------ the sample extractor

/** Used when no AI key is set up. It takes the first sentence of each passage as an idea, links nothing and invents no argument. */
export function sampleFindings(passages: ReadonlyArray<{ messageId?: string; text: string }>): SessionFindings {
	const propositions = passages.flatMap((p, i) => {
		const sentence = p.text.replace(/\s+/g, " ").trim().match(/^[^.!?]{15,240}[.!?]?/)?.[0]?.trim();
		if (!sentence) return [];
		const name = sentence.split(" ").slice(0, 4).join(" ").replace(/[^\p{L}\p{N} '-]/gu, "").trim() || "Idea";
		return [{ id: `p${i + 1}`, name, statement: sentence.endsWith(".") ? sentence : `${sentence}.`, aliases: [], ...(p.messageId ? { messageId: p.messageId } : {}) }];
	});
	return { propositions, chains: [] };
}

// ------------------------------------------------------------------ one batch

async function foldBatch(
	deps: AppDeps,
	choice: ClientChoice,
	userId: string,
	sourceId: string,
	chatId: string | null,
	batch: { input: string; anchors: ReadonlySet<string> | null; passages: Array<{ messageId?: string; text: string }> },
	stillWanted: () => Promise<boolean>,
	covered: ReadonlyArray<{ fp: string; tokens: number }>,
): Promise<MergeStats> {
	await mustAdmit(deps, userId);
	const state = await loadGraph(deps.db, userId);
	const digest = sourceDigest(state, sourceId);
	const input = digest ? `${digest}\n\n${batch.input}` : batch.input;
	const existingIds = new Set(state.nodes.filter((n) => n.provenance.some((p) => p.chatId === sourceId)).map((n) => n.id));

	let findings: SessionFindings;
	let verdicts: Awaited<ReturnType<typeof runAuditor>>;
	if (choice.simulated) {
		findings = sampleFindings(batch.passages);
		verdicts = { links: [] };
	} else {
		findings = await runExtractor(deps, choice, userId, chatId, { session: batch.anchors !== null, input, anchors: batch.anchors, existingIds });
		await mustAdmit(deps, userId);
		verdicts = await runAuditor(deps, choice, userId, chatId, findings, state);
	}

	// A chat deleted while the model was working must not come back through its ideas.
	if (!(await stillWanted())) return NONE;
	const fresh = await loadGraph(deps.db, userId);
	const merged = mergeFindings(fresh, sourceId, findings, verdicts, { now: nowOf(deps).toISOString() });
	await deps.db.transaction(async (tx) => {
		await saveMerge(tx as unknown as Db, userId, merged);
		await addCoverage(tx as unknown as Db, userId, sourceId, covered, nowOf(deps));
	});
	return merged.stats;
}

// ------------------------------------------------------------------ a session

/** Read the unread teacher prose of one chat. `force` ignores the learner's threshold (the "Add to graph" button). */
export async function extractChat(deps: AppDeps, userId: string, chatId: string, opts: { force?: boolean } = {}): Promise<ExtractionOutcome> {
	const { db } = deps;
	const { settings } = await getSettings(db, userId);
	if (!settings.enabled) return skipped("off");
	const chat = await loadChat(db, userId, chatId);
	if (!chat) return skipped("no_chat");
	const messages = extractableMessages(chat, await loadMessages(db, chat.id));
	if (messages === null) return skipped("practice");

	const cover = coverageOf(messages, await coveredFingerprints(db, userId, chat.id), sha256);
	if (cover.uncovered.length === 0) return skipped("nothing_new");
	if (!opts.force && cover.uncoveredTokens < settings.extractionTokens) return skipped("below_threshold");

	const choice = await chooseClient(deps, userId);
	const runs = batchRuns(cover.slots, cover.uncovered, settings.extractionTokens);
	let stats = NONE;
	const wanted = async () => (await loadChat(db, userId, chat.id)) !== null;
	for (const run of runs) {
		const ids = new Set(run.map((s) => s.message.id));
		const passages = run.flatMap((s) => s.lines.map((line) => ({ messageId: s.message.id, text: line.replace(/^TEACHER \[[^\]]*\]\s*/, "") })));
		stats = add(
			stats,
			await foldBatch(deps, choice, userId, chat.id, chat.id, { input: run.flatMap((s) => s.lines).join("\n\n"), anchors: ids, passages }, wanted, run.map((s) => ({ fp: s.fp, tokens: s.tokens }))),
		);
	}
	await setCheckpoint(db, userId, chat.id, nowOf(deps));
	return { status: "done", batches: runs.length, stats };
}

// ------------------------------------------------------------------ notes

/** Read imported notes, chunk by chunk, in order. `from` skips chunks an earlier attempt already folded in. */
export async function extractNotes(
	deps: AppDeps,
	userId: string,
	sourceId: string,
	text: string,
	title: string,
	opts: { from?: number; onChunkDone?: (done: number) => Promise<void> } = {},
): Promise<ExtractionOutcome> {
	const { settings } = await getSettings(deps.db, userId);
	if (!settings.enabled) return skipped("off");
	const choice = await chooseClient(deps, userId);
	const chunks = chunkNotes(text, settings.extractionTokens);
	let stats = NONE;
	const wanted = async () => (await getSource(deps.db, userId, sourceId)) !== null;
	for (const [i, chunk] of chunks.entries()) {
		if (i < (opts.from ?? 0)) continue;
		const part = chunks.length > 1 ? ` (part ${i + 1} of ${chunks.length})` : "";
		stats = add(
			stats,
			await foldBatch(deps, choice, userId, sourceId, null, { input: `SOURCE (the learner's own notes): ${title}${part}\n\n${chunk}`, anchors: null, passages: chunk.split(/\n{2,}/).map((t) => ({ text: t })) }, wanted, []),
		);
		await opts.onChunkDone?.(i + 1);
	}
	await setCheckpoint(deps.db, userId, sourceId, nowOf(deps));
	return { status: "done", batches: chunks.length, stats };
}
