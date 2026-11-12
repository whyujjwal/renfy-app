/**
 * The knowledge graph routes. Everything is scoped to the signed-in learner: another learner's
 * node, source or chat is simply "not found". The graph is private and no public route reads it.
 */
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { GraphExtractBody, GraphImportBody, GraphPositionsBody, GraphRenderBody, GraphSettingsBody } from "@renfy/core/contract";
import { deleteNode, newSourceId, purgeSource } from "@renfy/core/graph";
import { graphSources } from "@renfy/db";
import { jsonError, notFound, validate, type AppEnv } from "../http.ts";
import { nowOf } from "../lib/deps.ts";
import { rateLimit } from "../lib/rate-limit.ts";
import { queueExtraction } from "../services/graph/job.ts";
import { clearBookkeeping, getSource, graphPage, loadGraph, saveDeletion, savePositions, saveRender, saveSettings } from "../services/graph/store.ts";
import { loadChat } from "../services/tutor/store.ts";

// Paths are relative to /api/v1. Sign-in is checked by routes/index.ts from the contract.
const router = new Hono<AppEnv>();

router.get("/graph", async (c) => {
	const deps = c.get("deps");
	return c.json(await graphPage(deps.db, c.get("user").id, nowOf(deps)));
});

router.patch("/graph/settings", validate(GraphSettingsBody), async (c) => {
	const deps = c.get("deps");
	return c.json(await saveSettings(deps.db, c.get("user").id, c.req.valid("json"), nowOf(deps)));
});

router.put("/graph/render-settings", validate(GraphRenderBody), async (c) => {
	const deps = c.get("deps");
	return c.json(await saveRender(deps.db, c.get("user").id, c.req.valid("json"), nowOf(deps)));
});

router.put("/graph/positions", validate(GraphPositionsBody), async (c) => {
	const deps = c.get("deps");
	const userId = c.get("user").id;
	await savePositions(deps.db, userId, c.req.valid("json").positions, await loadGraph(deps.db, userId), nowOf(deps));
	return c.json({ ok: true as const });
});

router.delete("/graph/nodes/:id", async (c) => {
	const deps = c.get("deps");
	const userId = c.get("user").id;
	const result = deleteNode(await loadGraph(deps.db, userId), c.req.param("id"));
	if (!result) return notFound(c);
	return c.json(await saveDeletion(deps.db, userId, result));
});

router.post("/graph/import", validate(GraphImportBody), async (c) => {
	const deps = c.get("deps");
	const userId = c.get("user").id;
	const now = nowOf(deps);
	if (!(await rateLimit(deps.db, `graph-import:${userId}`, 10, 3600, now))) return jsonError(c, 429, "You have imported a lot of notes. Try again in a while.");
	const body = c.req.valid("json");
	const title = body.title?.trim() || `Notes from ${now.toISOString().slice(0, 10)}`;
	const id = newSourceId();
	await deps.db.insert(graphSources).values({ id, userId, title, kind: body.kind ?? "paste", characters: body.text.length, importedAt: now });
	await queueExtraction(deps, { userId, sourceId: id, kind: "notes", text: body.text, title });
	return c.json({ sourceId: id });
});

router.delete("/graph/sources/:id", async (c) => {
	const deps = c.get("deps");
	const userId = c.get("user").id;
	const source = await getSource(deps.db, userId, c.req.param("id"));
	if (!source) return notFound(c);
	const stats = await saveDeletion(deps.db, userId, purgeSource(await loadGraph(deps.db, userId), source.id));
	await clearBookkeeping(deps.db, userId, source.id);
	await deps.db.delete(graphSources).where(eq(graphSources.id, source.id));
	return c.json(stats);
});

router.post("/graph/extract", validate(GraphExtractBody), async (c) => {
	const deps = c.get("deps");
	const userId = c.get("user").id;
	if (!(await rateLimit(deps.db, `graph-extract:${userId}`, 30, 3600, nowOf(deps)))) return jsonError(c, 429, "You have asked for a lot of readings. Try again in a while.");
	const chat = await loadChat(deps.db, userId, c.req.valid("json").chatId);
	if (!chat) return notFound(c);
	if (chat.agent === "practitioner" || chat.purpose === "workout" || chat.purpose === "review") {
		return jsonError(c, 400, "Practice sessions are not added to your graph. Add a teaching session instead.");
	}
	return c.json({ queued: await queueExtraction(deps, { userId, sourceId: chat.id, kind: "chat", force: true }) });
});

export default router;
