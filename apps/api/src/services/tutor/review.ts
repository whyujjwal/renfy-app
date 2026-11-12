/**
 * Finishing a spaced review: a one-shot helper-model call reads the session and gives a verdict (got it, shaky,
 * lost it) which is saved once. If the model is slow, unavailable or answers badly, the review closes ungraded.
 */
import { and, eq, isNull } from "drizzle-orm";
import type { ReviewResultView, TranscriptItem } from "@renfy/core/contract";
import { judgePrompt, parseVerdict, type JudgeTurn } from "@renfy/core/review-judge";
import type { ReviewVerdict } from "@renfy/core/study";
import { sectionReviews } from "@renfy/db";
import { nowOf, type AppDeps } from "../../lib/deps.ts";
import { track } from "../../lib/events.ts";
import { admit } from "../budget.ts";
import { courseViewFor } from "../learner.ts";
import { recordUsage } from "../metering.ts";
import { chooseClient, TutorError } from "./runner.ts";
import { loadChat, loadMessages } from "./store.ts";
import { toTranscript } from "./transcript.ts";

export const JUDGE_TIMEOUT_MS = 45_000;

function answerText(item: Extract<TranscriptItem, { type: "question" }>): string {
	const a = item.answered;
	if (!a) return "";
	if (a.dontKnow) return "I don't know.";
	const values = Array.isArray(a.answer) ? a.answer : [a.answer];
	return values.map((v) => item.options?.find((o) => o.value === v)?.label ?? v).join("; ");
}

export function judgeTurns(items: readonly TranscriptItem[]): JudgeTurn[] {
	const turns: JudgeTurn[] = [];
	for (const item of items) {
		if (item.type === "tutor") turns.push({ from: "tutor", text: item.markdown });
		else if (item.type === "learner" || item.type === "thinking") turns.push({ from: "learner", text: item.text });
		else if (item.type === "problem") turns.push({ from: "tutor", text: item.statement });
		else if (item.type === "conclusion") turns.push({ from: "tutor", text: item.verdict });
		else if (item.type === "question") {
			turns.push({ from: "tutor", text: item.question });
			const answer = answerText(item);
			if (answer) turns.push({ from: "learner", text: answer });
		}
	}
	return turns;
}

/** The sample tutor's verdict, read off how the problem ended. */
function simulatedVerdict(items: readonly TranscriptItem[]): { verdict: ReviewVerdict; note: string } | null {
	const end = items.findLast((i) => i.type === "conclusion");
	if (!end || end.type !== "conclusion") return null;
	if (end.outcome === "solved") return { verdict: "got", note: "You solved it without hints." };
	if (end.outcome === "solvedWithHints") return { verdict: "shaky", note: "You got there with some help." };
	return { verdict: "lost", note: "This one did not come back yet. It will return soon." };
}

async function judgeWithModel(
	client: Awaited<ReturnType<typeof chooseClient>>["client"],
	deps: AppDeps,
	prompt: { system: string; user: string },
	timeoutMs: number,
): Promise<{ text: string; model: string; usage: Record<string, number> } | null> {
	const controller = new AbortController();
	let timer: ReturnType<typeof setTimeout> | undefined;
	const timeout = new Promise<null>((resolve) => {
		timer = setTimeout(() => {
			controller.abort();
			resolve(null);
		}, timeoutMs);
	});
	try {
		const call = client.messages
			.create(
				{ model: deps.env.HELPER_MODEL, max_tokens: 200, system: prompt.system, messages: [{ role: "user", content: prompt.user }] },
				{ signal: controller.signal },
			)
			.then((r) => ({
				text: r.content.filter((b) => b.type === "text").map((b) => String(b.text ?? "")).join(""),
				model: r.model ?? deps.env.HELPER_MODEL,
				usage: (r.usage ?? {}) as Record<string, number>,
			}))
			.catch((err) => {
				console.error("[tutor] review judge failed:", err instanceof Error ? err.message : err);
				return null;
			});
		return await Promise.race([call, timeout]);
	} finally {
		clearTimeout(timer);
	}
}

export async function finishReview(deps: AppDeps, userId: string, chatId: string, opts: { timeoutMs?: number } = {}): Promise<ReviewResultView> {
	const { db, env } = deps;
	const now = nowOf(deps);
	const chat = await loadChat(db, userId, chatId);
	if (!chat) throw new TutorError(404, "No such chat");
	if (chat.purpose !== "review" || !chat.trackId || !chat.sectionKey) throw new TutorError(400, "This chat is not a review");

	const nextDue = async () => {
		const view = await courseViewFor(db, userId, chat.trackId!, now);
		const section = view?.chapters.flatMap((c) => c.sections).find((s) => s.id === chat.sectionKey);
		return section?.review?.dueOn ?? null;
	};

	const [row] = await db
		.select()
		.from(sectionReviews)
		.where(and(eq(sectionReviews.chatId, chat.id), eq(sectionReviews.userId, userId)))
		.limit(1);
	if (row?.verdict) return { verdict: row.verdict as ReviewVerdict, why: row.note, nextDue: await nextDue() };

	const { items } = toTranscript(await loadMessages(db, chat.id));
	const turns = judgeTurns(items);
	const learnerSpoke = turns.some((t) => t.from === "learner");
	let result: { verdict: ReviewVerdict; note: string } | null = null;

	if (learnerSpoke) {
		const admission = await admit(db, env, userId, "judge", { chatId: chat.id }, now);
		if (!admission.ok) throw new TutorError(402, admission.notice.title, { code: admission.code, notice: admission.notice });

		const choice = await chooseClient(deps, userId);
		if (choice.simulated) {
			result = simulatedVerdict(items);
		} else {
			const prompt = judgePrompt({ sectionTitle: chat.title, problem: items.some((i) => i.type === "problem"), turns });
			const reply = await judgeWithModel(choice.client, deps, prompt, opts.timeoutMs ?? JUDGE_TIMEOUT_MS);
			if (reply) {
				await recordUsage(db, { userId, chatId: chat.id, work: "judge", model: reply.model, usage: reply.usage, ownKey: choice.ownKey, now }).catch(() => undefined);
				result = parseVerdict(reply.text);
			}
		}
	}

	if (result && row) {
		// Saved once: only a review with no verdict yet takes one.
		const saved = await db
			.update(sectionReviews)
			.set({ verdict: result.verdict, note: result.note })
			.where(and(eq(sectionReviews.id, row.id), isNull(sectionReviews.verdict)))
			.returning({ id: sectionReviews.id });
		if (saved.length > 0) {
			await track(db, { userId, name: "review_answered", props: { verdict: result.verdict, sure: row.sure ?? null } });
		} else {
			const [again] = await db.select().from(sectionReviews).where(eq(sectionReviews.id, row.id)).limit(1);
			if (again?.verdict) result = { verdict: again.verdict as ReviewVerdict, note: again.note ?? "" };
		}
	}

	return { verdict: result?.verdict ?? null, why: result?.note ?? null, nextDue: await nextDue() };
}
