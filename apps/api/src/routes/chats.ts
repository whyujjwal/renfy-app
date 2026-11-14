/**
 * The tutor routes: start a chat, read it, stream a turn, finish a review, delete.
 * Everything is scoped to the signed-in learner, so another learner's id is just "no such chat".
 */
import { and, desc, eq, ilike, isNull } from "drizzle-orm";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { streamSSE } from "hono/streaming";
import { z } from "zod";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import {
	ChatPurposes,
	RenameChatBody,
	StartChatBody,
	TurnInput,
	type ChatPurpose,
	type ChatSummary,
	type ChatView,
	type TutorAgent,
	type TutorStreamEvent,
} from "@renfy/core/contract";
import { chatMessages, chats, sectionReviews, type Chat } from "@renfy/db";
import { jsonError, platformOf, validate, type AppEnv } from "../http.ts";
import { nowOf } from "../lib/deps.ts";
import { track } from "../lib/events.ts";
import { graphContextText, pickContext, pickedTitle } from "@renfy/core/graph";
import { admit } from "../services/budget.ts";
import { loadGraph } from "../services/graph/store.ts";
import { loadLearner, saveSectionUpdate } from "../services/learner.ts";
import { openingFor } from "../services/tutor/opening.ts";
import { finishReview } from "../services/tutor/review.ts";
import { prepareTurn, TutorError } from "../services/tutor/runner.ts";
import { loadChat, loadMessages } from "../services/tutor/store.ts";
import { transcriptContext } from "../services/tutor/teaching.ts";
import { toTranscript } from "../services/tutor/transcript.ts";

const router = new Hono<AppEnv>();

const STALE_RUNNING_MS = 10 * 60_000;

function summaryOf(c: Chat): ChatSummary {
	return {
		id: c.id,
		title: c.title,
		purpose: c.purpose as ChatPurpose,
		agent: c.agent as TutorAgent,
		trackId: c.trackId,
		sectionKey: c.sectionKey,
		updatedAt: c.updatedAt.toISOString(),
	};
}

function fail(c: Parameters<typeof jsonError>[0], err: unknown) {
	if (err instanceof TutorError) return jsonError(c, err.status as ContentfulStatusCode, err.message, err.extra);
	throw err;
}

/** LIKE treats backslash, percent and underscore as pattern characters; put a backslash in front of each so they match themselves. */
function escapeLike(text: string): string {
	return text.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

const TrackQuery = z.string().trim().min(1).max(80).optional();

router.get("/chats", async (c) => {
	const { db } = c.get("deps");
	const user = c.get("user");
	const asked = Number(c.req.query("limit") ?? 20);
	const limit = Number.isFinite(asked) ? Math.min(100, Math.max(1, Math.trunc(asked))) : 20;
	const purpose = c.req.query("purpose");
	if (purpose !== undefined && !(ChatPurposes as readonly string[]).includes(purpose)) return jsonError(c, 400, "Unknown kind of session");
	// A search word is text, not a pattern: LIKE's own characters are escaped, so "%" finds only a percent sign.
	const word = c.req.query("q")?.trim().slice(0, 80);
	// track=<id> keeps one track's sessions; track=free keeps those with no track. The owner check below still applies.
	const trackAsked = TrackQuery.safeParse(c.req.query("track"));
	if (!trackAsked.success) return jsonError(c, 400, "That track is not valid");
	const trackFilter = trackAsked.data === undefined ? undefined : trackAsked.data === "free" ? isNull(chats.trackId) : eq(chats.trackId, trackAsked.data);
	const rows = await db
		.select()
		.from(chats)
		.where(and(eq(chats.userId, user.id), purpose ? eq(chats.purpose, purpose) : undefined, trackFilter, word ? ilike(chats.title, `%${escapeLike(word)}%`) : undefined))
		.orderBy(desc(chats.updatedAt))
		.limit(limit);
	return c.json(rows.map(summaryOf));
});

router.post("/chats", validate(StartChatBody), async (c) => {
	const deps = c.get("deps");
	const { db, env } = deps;
	const user = c.get("user");
	const body = c.req.valid("json");
	const now = nowOf(deps);
	const state = await loadLearner(db, user.id, now);

	let track_ = null as (typeof state.tracks)[number] | null;
	let sectionKey: string | null = null;
	let section = null as (typeof state.tracks)[number]["definition"]["sections"][number] | null;
	if (body.trackId) {
		track_ = state.tracks.find((t) => t.row.id === body.trackId) ?? null;
		if (!track_) return jsonError(c, 404, "No such track");
	}
	if (body.purpose !== "free") {
		if (!track_ || !body.sectionKey) return jsonError(c, 400, "Choose a section first");
	}
	if (track_ && body.sectionKey) {
		section = track_.definition.sections.find((s) => s.id === body.sectionKey) ?? null;
		if (!section) return jsonError(c, 404, "No such section");
		sectionKey = section.id;
	}
	const sectionView = track_ && sectionKey ? track_.view.chapters.flatMap((ch) => ch.sections).find((s) => s.id === sectionKey) : undefined;
	if (body.purpose === "review" && !sectionView?.done) return jsonError(c, 400, "Finish this section before you review it");
	if (body.nodeIds && body.purpose !== "free") return jsonError(c, 400, "Ideas from your graph can only start a free session");
	if (body.purpose === "free" && !body.topic?.trim() && !section && !body.nodeIds) return jsonError(c, 400, "Say what you want to work on");

	// Ideas picked in the learner's own knowledge graph. Another learner's ids are simply not found.
	let picked: ReturnType<typeof pickContext> | null = null;
	if (body.nodeIds) {
		picked = pickContext(await loadGraph(db, user.id), body.nodeIds);
		if (picked.picks.length === 0) return jsonError(c, 404, "Those ideas are not in your graph");
	}

	// Starting something new is refused once the budget is used (a lesson already under way may finish).
	const admission = await admit(db, env, user.id, "turn", {}, now);
	if (!admission.ok) return jsonError(c, 402, admission.notice.title, { code: admission.code, notice: admission.notice });

	const purpose = body.purpose;
	const practising = purpose === "free" && body.kind === "practice";
	const agent: TutorAgent = purpose === "review" || purpose === "workout" || practising ? "practitioner" : "prober";
	const withTakeaway = section ? { ...section, ...(sectionView?.takeaway ? { takeaway: sectionView.takeaway } : {}) } : null;
	const topicWords = body.topic?.trim() || (picked ? picked.picks.map((p) => p.name).join(", ") : undefined);
	const opening = practising
		? section
			? openingFor("workout", track_!.definition, withTakeaway, undefined)
			: openingFor("free", null, null, topicWords, true)
		: purpose === "free" && section
			? openingFor("lesson", track_!.definition, withTakeaway, undefined, false, state.settings.workoutMinutes)
			: openingFor(purpose, track_?.definition ?? null, withTakeaway, topicWords, false, state.settings.workoutMinutes);
	const topic = body.topic?.trim();
	const text = purpose === "free" && section && topic ? `${opening.text} What I want from it: ${topic}` : opening.text;
	const title = picked && !body.topic?.trim() ? pickedTitle(practising ? "Practice: " : "", picked.picks) : opening.title;
	const openingContent = [{ type: "text", text }, ...(picked ? [{ type: "text", text: graphContextText(picked.picks, picked.chains) }] : [])];

	const chatId = crypto.randomUUID();
	await db.transaction(async (tx) => {
		await tx.insert(chats).values({
			id: chatId,
			userId: user.id,
			trackId: track_?.row.id ?? null,
			sectionKey,
			purpose,
			agent,
			title,
			lastLearnerAt: now,
			createdAt: now,
			updatedAt: now,
		});
		await tx.insert(chatMessages).values({
			id: crypto.randomUUID(),
			chatId,
			seq: 1,
			role: "user",
			content: openingContent,
			meta: picked ? { kind: "opening", graphContext: { propositions: picked.picks, chains: picked.chains } } : { kind: "opening" },
			createdAt: now,
		});
	});

	if (purpose === "review" && track_ && sectionKey) {
		await saveSectionUpdate(db, user.id, track_.row.id, sectionKey, { reviewChatId: chatId, ...(body.sure ? { reviewSure: body.sure } : {}) }, now);
	}
	await track(db, {
		userId: user.id,
		name: (purpose === "lesson" || purpose === "free") && !practising ? "lesson_started" : "set_started",
		props: { purpose, trackId: track_?.row.id ?? null, chatId },
		platform: platformOf(c),
	});
	return c.json({ chatId });
});

router.get("/chats/:id", async (c) => {
	const deps = c.get("deps");
	const { db } = deps;
	const user = c.get("user");
	const chat = await loadChat(db, user.id, c.req.param("id"));
	if (!chat) return jsonError(c, 404, "No such chat");
	const messages = await loadMessages(db, chat.id);
	const { items, pending } = toTranscript(messages, await transcriptContext(db, user.id, chat.id, messages));

	let section: ChatView["section"] = null;
	if (chat.trackId && chat.sectionKey) {
		const state = await loadLearner(db, user.id, nowOf(deps));
		const t = state.tracks.find((x) => x.row.id === chat.trackId);
		const s = t?.view.chapters.flatMap((ch) => ch.sections).find((x) => x.id === chat.sectionKey);
		if (t && s) section = { trackId: t.row.id, trackTitle: t.view.title, key: s.id, title: s.title, kind: s.kind === "problem" ? "problem" : "lesson", done: s.done };
	}

	let review: ChatView["review"] = null;
	if (chat.purpose === "review") {
		const [row] = await db
			.select()
			.from(sectionReviews)
			.where(and(eq(sectionReviews.chatId, chat.id), eq(sectionReviews.userId, user.id)))
			.limit(1);
		if (row?.verdict) review = { verdict: row.verdict as "got" | "shaky" | "lost", why: row.note };
	}

	const running = chat.running && !!chat.runningSince && nowOf(deps).getTime() - chat.runningSince.getTime() <= STALE_RUNNING_MS;
	const graphContext = messages[0]?.meta?.graphContext ?? null;
	const view: ChatView = { ...summaryOf(chat), agent: chat.agent as TutorAgent, running, items, pending, review, section, graphContext };
	return c.json(view);
});

// Room for two drawings and a long piece of code, and no more.
const TURN_BODY_LIMIT = 4 * 1024 * 1024;

router.post("/chats/:id/turns", bodyLimit({ maxSize: TURN_BODY_LIMIT, onError: (c) => jsonError(c, 413, "That message is too big. Send a smaller drawing or shorter code.") }), validate(TurnInput), async (c) => {
	const deps = c.get("deps");
	const user = c.get("user");
	let prepared;
	try {
		prepared = await prepareTurn(deps, { userId: user.id, chatId: c.req.param("id"), input: c.req.valid("json") });
	} catch (err) {
		return fail(c, err);
	}

	// The turn starts now and does not depend on this connection. Events are buffered for whoever is listening.
	const queue: TutorStreamEvent[] = [];
	let wake: (() => void) | null = null;
	let finished = false;
	const run = prepared
		.run((event) => {
			queue.push(event);
			wake?.();
		})
		.catch((err) => console.error("[tutor] turn crashed:", err instanceof Error ? err.message : err))
		.finally(() => {
			finished = true;
			wake?.();
		});

	c.header("cache-control", "no-cache");
	c.header("x-accel-buffering", "no");
	return streamSSE(c, async (stream) => {
		let closed = false;
		stream.onAbort(() => {
			closed = true;
		});
		while (!closed) {
			const event = queue.shift();
			if (event) {
				try {
					await stream.writeSSE({ data: JSON.stringify(event) });
				} catch {
					closed = true;
				}
				continue;
			}
			if (finished) break;
			await new Promise<void>((resolve) => {
				wake = resolve;
				if (queue.length || finished) resolve();
			});
			wake = null;
		}
		if (!closed) await run;
	});
});

router.post("/chats/:id/finish-review", async (c) => {
	const deps = c.get("deps");
	try {
		return c.json(await finishReview(deps, c.get("user").id, c.req.param("id")));
	} catch (err) {
		return fail(c, err);
	}
});

router.patch("/chats/:id", validate(RenameChatBody), async (c) => {
	const { db } = c.get("deps");
	const user = c.get("user");
	const [row] = await db
		.select()
		.from(chats)
		.where(and(eq(chats.id, c.req.param("id")), eq(chats.userId, user.id)))
		.limit(1);
	if (!row) return jsonError(c, 404, "No such chat");
	// Renaming is not activity: the session keeps its place in the list.
	const [saved] = await db.update(chats).set({ title: c.req.valid("json").title, updatedAt: row.updatedAt }).where(eq(chats.id, row.id)).returning();
	return c.json(summaryOf(saved!));
});

router.delete("/chats/:id", async (c) => {
	const { db } = c.get("deps");
	const user = c.get("user");
	const gone = await db
		.delete(chats)
		.where(and(eq(chats.id, c.req.param("id")), eq(chats.userId, user.id)))
		.returning({ id: chats.id });
	if (gone.length === 0) return jsonError(c, 404, "No such chat");
	return c.json({ ok: true as const });
});

export default router;
