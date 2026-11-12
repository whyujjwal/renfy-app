/**
 * Side questions: a short question about the lesson that does not become part of it. The tutor's answer is
 * written by a tool-less call that sees the lesson as a quoted document (never as its own history), so the
 * lesson's transcript, plan and open question are untouched.
 *
 * Ported from LearnHarness `src/agent/side-chat.ts` and `src/core/side-chat.ts` (AGPL-3.0). Two differences:
 * the main tutor is not shown the side exchanges, and a hidden answer stays hidden because the lesson is
 * read from the same learner-safe transcript the web page gets.
 */
import { readFileSync } from "node:fs";
import { asc, eq } from "drizzle-orm";
import type { TranscriptItem } from "@renfy/core/contract";
import { SIDE_QUESTION_MAX, SIDE_QUOTE_MAX, type SideQuestionView } from "@renfy/core/workspace";
import { sideQuestions } from "@renfy/db";
import { nowOf, type AppDeps } from "../lib/deps.ts";
import { admit } from "./budget.ts";
import { recordUsage } from "./metering.ts";
import { chooseClient, TutorError } from "./tutor/runner.ts";
import { loadChat, loadMessages } from "./tutor/store.ts";
import { toTranscript } from "./tutor/transcript.ts";
import { defaultFragment } from "./tutor/prompts.ts";
import { activeOverrides } from "./workspace.ts";

const dir = new URL("./workspace-prompts/", import.meta.url);
const readLocal = (file: string) => readFileSync(new URL(file, dir), "utf8").trim();

/** The shared fragments the side helper also follows, by the same keys the other agents use, so a learner's wording reaches it too. */
const SHARED = ["shared:10-voice", "shared:15-accuracy", "shared:40-formatting"];

export async function sideInstructions(deps: Pick<AppDeps, "db">, userId: string): Promise<string> {
	const mine = await activeOverrides(deps.db, userId);
	const parts = [readLocal("side-base.md"), ...SHARED.map((key) => mine.get(key) ?? defaultFragment(key) ?? ""), readLocal("side-style.md")];
	return parts.map((p) => p.trim()).filter(Boolean).join("\n\n---\n\n");
}

const optionLine = (o: { label: string }) => `- ${o.label}`;

/** The lesson as plain text for the helper. Open questions and problems show no answer, because the transcript has none. */
export function lessonText(items: readonly TranscriptItem[]): string {
	const lines: string[] = [];
	for (const item of items) {
		switch (item.type) {
			case "tutor":
				if (item.markdown.trim()) lines.push(`Tutor: ${item.markdown.trim()}`);
				break;
			case "learner":
				lines.push(`Learner: ${item.text}`);
				break;
			case "thinking":
				lines.push(`Learner's thinking: ${item.text}`);
				break;
			case "question": {
				const options = item.options?.length ? `\nOptions:\n${item.options.map(optionLine).join("\n")}` : "";
				const a = item.answered;
				if (!a) {
					lines.push(`[OPEN QUESTION, waiting for the learner's answer] ${item.question}${options}`);
				} else {
					const picked = a.dontKnow ? "did not know" : Array.isArray(a.answer) ? a.answer.join(", ") : a.answer;
					const verdict = a.correct === undefined ? "" : a.correct ? " (correct)" : " (incorrect)";
					lines.push(`[Answered question] ${item.question}${options}\nLearner's answer: ${picked}${verdict}${a.explanation ? `\nExplanation: ${a.explanation}` : ""}`);
				}
				break;
			}
			case "plan":
				lines.push(`[Plan] ${item.nodes.map((n) => n.title).join(" > ")}`);
				break;
			case "problem":
				lines.push(`${item.open ? "[OPEN PROBLEM, the learner is working on it]" : "[Problem]"} ${item.statement}`);
				break;
			case "conclusion":
				lines.push(`[Problem concluded] ${item.verdict}${item.modelSolution ? `\nModel solution: ${item.modelSolution}` : ""}`);
				break;
			case "notice":
				break;
		}
	}
	return lines.join("\n\n");
}

const SAMPLE_ANSWER = "This is a sample answer because no AI key is set up.";
/** Most side questions the helper is shown from earlier in the same lesson. */
const KEEP_EARLIER = 8;

const viewOf = (r: typeof sideQuestions.$inferSelect): SideQuestionView => ({ id: r.id, question: r.question, quote: r.quote, answer: r.answer, createdAt: r.createdAt.toISOString() });

export async function listSideQuestions(deps: AppDeps, userId: string, chatId: string): Promise<SideQuestionView[]> {
	const chat = await loadChat(deps.db, userId, chatId);
	if (!chat) throw new TutorError(404, "No such chat");
	const rows = await deps.db.select().from(sideQuestions).where(eq(sideQuestions.chatId, chat.id)).orderBy(asc(sideQuestions.createdAt));
	return rows.map(viewOf);
}

export async function askSideQuestion(deps: AppDeps, userId: string, chatId: string, input: { question: string; quote?: string | undefined }): Promise<SideQuestionView> {
	const { db, env } = deps;
	const now = nowOf(deps);
	const chat = await loadChat(db, userId, chatId);
	if (!chat) throw new TutorError(404, "No such chat");
	const question = input.question.trim().slice(0, SIDE_QUESTION_MAX);
	const quote = input.quote?.trim().slice(0, SIDE_QUOTE_MAX) || null;

	const admission = await admit(db, env, userId, "turn", { chatId: chat.id }, now);
	if (!admission.ok) throw new TutorError(402, admission.notice.title, { code: admission.code, notice: admission.notice });

	const choice = await chooseClient(deps, userId);
	let answer = SAMPLE_ANSWER;
	if (!choice.simulated) {
		const [earlier, messages, system] = await Promise.all([
			db.select().from(sideQuestions).where(eq(sideQuestions.chatId, chat.id)).orderBy(asc(sideQuestions.createdAt)),
			loadMessages(db, chat.id),
			sideInstructions(deps, userId),
		]);
		const lesson = lessonText(toTranscript(messages).items);
		const turns: Array<{ role: "user" | "assistant"; content: string }> = [];
		const first = `<lesson>\n${lesson || "(The lesson has not started yet.)"}\n</lesson>`;
		const history = earlier.slice(-KEEP_EARLIER);
		const ask = (q: string, quoted: string | null) => (quoted ? `The learner is asking about this passage:\n<quote>${quoted}</quote>\n\n${q}` : q);
		turns.push({ role: "user", content: `${first}\n\n${history[0] ? ask(history[0].question, history[0].quote) : ask(question, quote)}` });
		for (const [i, h] of history.entries()) {
			turns.push({ role: "assistant", content: h.answer });
			const next = history[i + 1];
			if (next) turns.push({ role: "user", content: ask(next.question, next.quote) });
			else turns.push({ role: "user", content: ask(question, quote) });
		}
		let reply: Awaited<ReturnType<typeof choice.model.complete>>;
		try {
			// The learner's tutor model, whichever provider it is on, with no tools.
			reply = await choice.model.complete({
				model: choice.modelName,
				maxTokens: 600,
				system,
				messages: turns.map((t) => ({ role: t.role, content: [{ type: "text", text: t.content }] })),
				signal: AbortSignal.timeout(45_000),
			});
		} catch (err) {
			const status = (err as { status?: number })?.status;
			if (status === 401 || status === 403) throw new TutorError(400, choice.ownKey ? "Your own key was not accepted. Check it in Settings." : "The tutor is not available right now. Please try again later.");
			throw new TutorError(409, "The tutor could not answer that. Try again in a moment.");
		}
		answer = reply.text.trim();
		if (!answer) throw new TutorError(409, "The tutor could not answer that. Try again in a moment.");
		await recordUsage(db, { userId, chatId: chat.id, work: "turn", model: reply.model || choice.modelName, usage: reply.usage ?? {}, ownKey: choice.ownKey, now, env }).catch((err) =>
			console.error("[side-chat] could not record usage:", err instanceof Error ? err.message : err),
		);
	}

	const row = { id: crypto.randomUUID(), userId, chatId: chat.id, question, quote, answer, createdAt: now };
	await db.insert(sideQuestions).values(row);
	return viewOf(row);
}
