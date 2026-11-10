/**
 * Finish review (Renfy): when a learner closes a spaced review, the helper
 * model reads the session and says how it went (Got it, Shaky, Lost it). The
 * verdict is saved on that review and sets the next one. If the model can't
 * be asked, the review still closes, without a result.
 */
import { normalizeContext } from "@earendil-works/pi-ai";
import { applyReviewVerdict, type CourseView } from "../core/course.ts";
import { judgePrompt, parseVerdict, type JudgeTurn } from "../core/review-judge.ts";
import { failedOutputCallIds, userFacingTextOf, type RenfyMessage } from "../core/native-messages.ts";
import type { ReviewVerdict } from "../core/study.ts";
import type { PiEngine } from "../agent/models.ts";
import { readCourseProgressFor, writeCourseProgressFor } from "../store/courses.ts";
import { admit, refusalText, sessionIsOpen } from "./budget.ts";
import { engineWithGate } from "./course-designs.ts";
import { courseById, courseViewById } from "./courses.ts";
import { republishProfile } from "./profile.ts";
import { stores } from "./stores.ts";

export interface JudgeDeps {
	/** One helper-model call. Resolves with the reply text, or rejects. */
	ask(prompt: { system: string; user: string }, signal: AbortSignal): Promise<string>;
	/** null when the call may run; otherwise the plain reason it can't. */
	refuse(): string | null;
}

export type FinishOutcome =
	| { ok: true; verdict: ReviewVerdict | null; note: string; view: CourseView }
	| { ok: false; status: 400 | 404; error: string };

const TIMEOUT_MS = 45_000;
const SESSION_ID = /^[A-Za-z0-9_-]+$/;
const UNGRADED = "This review is saved without a result";

function isError(e: PiEngine | undefined | { error: string }): e is { error: string } {
	return e !== undefined && "error" in e;
}

/** One plain call: system + user text in, the reply text out. Spend is counted by the engine's guard. */
async function askOnce(engine: PiEngine, prompt: { system: string; user: string }, signal: AbortSignal): Promise<string> {
	const context = normalizeContext({ systemPrompt: prompt.system, messages: [{ role: "user", content: prompt.user, timestamp: Date.now() }], tools: [] });
	const stream = engine.streamFn(engine.model, context, { signal } as never);
	for await (const event of stream) {
		if (event.type === "done") {
			return event.message.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
		}
		if (event.type === "error") throw new Error(event.error.errorMessage ?? "the model call failed");
	}
	throw new Error("the model stream ended without a result");
}

/** The deps for a real call. `sessionUpdatedAt` lets a review that is in progress finish past a used-up budget. */
function realDeps(sessionUpdatedAt: string | undefined): JudgeDeps {
	const engine = engineWithGate("reviewJudge");
	return {
		refuse: () => {
			if (engine === undefined) return "Choose a helper model in Settings → AI first.";
			if (isError(engine)) return engine.error;
			const refusal = admit("review", sessionIsOpen(sessionUpdatedAt));
			return refusal ? refusalText(refusal) : null;
		},
		ask: (prompt, signal) => askOnce(engine as PiEngine, prompt, signal),
	};
}

/** The learner's and the tutor's own words, in order. No tool output, no system text. */
function transcriptOf(messages: readonly RenfyMessage[]): JudgeTurn[] {
	const failed = failedOutputCallIds(messages);
	const turns: JudgeTurn[] = [];
	for (const m of messages) {
		if (m.role !== "user" && m.role !== "assistant") continue;
		const content = m.role === "user" && Array.isArray(m.content) ? m.content.filter((b) => b.type === "text") : m.content;
		const text = userFacingTextOf(content, failed).join("\n\n").trim();
		if (text) turns.push({ from: m.role === "user" ? "learner" : "tutor", text });
	}
	return turns;
}

/** Ask with a 45 second limit that also stops a fake that ignores the signal. */
async function askWithin(deps: JudgeDeps, prompt: { system: string; user: string }): Promise<string> {
	const controller = new AbortController();
	let timer: ReturnType<typeof setTimeout> | undefined;
	const timeout = new Promise<never>((_, reject) => {
		timer = setTimeout(() => {
			controller.abort();
			reject(new Error("the judge timed out"));
		}, TIMEOUT_MS);
	});
	try {
		return await Promise.race([deps.ask(prompt, controller.signal), timeout]);
	} finally {
		clearTimeout(timer);
	}
}

export async function finishReview(courseId: string, body: unknown, deps?: JudgeDeps): Promise<FinishOutcome> {
	const course = courseById(courseId);
	if (!course) return { ok: false, status: 404, error: "No such track" };
	const b = typeof body === "object" && body !== null && !Array.isArray(body) ? (body as Record<string, unknown>) : {};
	if (typeof b.sectionId !== "string" || b.sectionId === "") return { ok: false, status: 400, error: "sectionId is required" };
	if (typeof b.chatId !== "string" || !SESSION_ID.test(b.chatId)) return { ok: false, status: 400, error: "chatId is not a session id" };
	const section = course.sections.find((s) => s.id === b.sectionId);
	if (!section) return { ok: false, status: 404, error: "No such section" };
	const entry = readCourseProgressFor(course.id).sections[section.id];
	const index = entry?.reviewChatIds?.indexOf(b.chatId) ?? -1;
	const chat = index >= 0 ? stores.chatStore.getChat(b.chatId) : null;
	if (!entry || index < 0 || !chat) return { ok: false, status: 404, error: "No such review" };
	const view = () => courseViewById(course.id)!;

	const saved = entry.reviewResults?.[index];
	if (saved?.verdict) return { ok: true, verdict: saved.verdict, note: saved.note ?? "", view: view() };

	const ungraded = (reason: string): FinishOutcome => ({ ok: true, verdict: null, note: reason, view: view() });
	const prompt = judgePrompt({ sectionTitle: section.title, problem: section.kind === "problem", turns: transcriptOf(chat.messages) });
	let reply: string;
	try {
		const judge = deps ?? realDeps(chat.updatedAt);
		const refusal = judge.refuse();
		if (refusal) return ungraded(`${UNGRADED}: ${refusal}`);
		reply = await askWithin(judge, prompt);
	} catch (err) {
		console.error(`[renfy] review judge failed: ${err instanceof Error ? err.message : String(err)}`);
		return ungraded(`${UNGRADED}. The tutor couldn't judge it this time.`);
	}
	const parsed = parseVerdict(reply);
	if (!parsed) return ungraded(`${UNGRADED}. The tutor couldn't judge it this time.`);
	writeCourseProgressFor(course.id, applyReviewVerdict(readCourseProgressFor(course.id), section.id, b.chatId, parsed.verdict, parsed.note));
	republishProfile();
	return { ok: true, verdict: parsed.verdict, note: parsed.note, view: view() };
}
