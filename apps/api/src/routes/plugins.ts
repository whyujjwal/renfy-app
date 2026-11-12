/**
 * Routes for the built-in plugins that live inside a chat: the tests of an open coding question, and the drawings
 * a learner sent. Both are scoped to the signed-in learner, so another learner's chat is just "no such chat".
 */
import { Hono } from "hono";
import { jsonError, type AppEnv } from "../http.ts";
import { findDrawing } from "../services/tutor/plugins/drawing.ts";
import { loadChat, loadMessages } from "../services/tutor/store.ts";
import { openProblem, pendingToolUse } from "../services/tutor/transcript.ts";

const router = new Hono<AppEnv>();

/**
 * The tests the tutor wrote, for the question or problem that is open right now. The browser asks for them when
 * the learner runs them, so they are not in the transcript. They stop being served once the question is answered.
 */
router.get("/chats/:id/tests/:toolUseId", async (c) => {
	const { db } = c.get("deps");
	const chat = await loadChat(db, c.get("user").id, c.req.param("id"));
	if (!chat) return jsonError(c, 404, "No such chat");
	const messages = await loadMessages(db, chat.id);
	const id = c.req.param("toolUseId");
	const waiting = pendingToolUse(messages);
	const open = openProblem(messages);
	let input: Record<string, unknown> | null = null;
	if (waiting && waiting.toolUse.id === id && waiting.toolUse.name === "coding_question") input = (waiting.toolUse.input ?? {}) as Record<string, unknown>;
	else if (open && open.id === id && open.tool === "coding_problem") input = open.input;
	const tests = input?.tests as { code?: unknown } | undefined;
	if (!input || typeof tests?.code !== "string" || !tests.code.trim()) return jsonError(c, 404, "There are no tests to run for this");
	return c.json({ language: String(input.language ?? ""), code: tests.code });
});

/** A drawing the learner sent in this chat, as the PNG they drew. */
router.get("/chats/:id/drawings/:drawingId", async (c) => {
	const { db } = c.get("deps");
	const chat = await loadChat(db, c.get("user").id, c.req.param("id"));
	if (!chat) return jsonError(c, 404, "No such chat");
	const bytes = findDrawing(await loadMessages(db, chat.id), c.req.param("drawingId"));
	if (!bytes) return jsonError(c, 404, "No such drawing");
	return c.body(bytes as Uint8Array<ArrayBuffer>, 200, {
		"content-type": "image/png",
		"cache-control": "private, max-age=31536000, immutable",
		"x-content-type-options": "nosniff",
	});
});

export default router;
