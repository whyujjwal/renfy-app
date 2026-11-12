/** Flashcards: the learner's own cards. Reviewing them is Recall (POST /recall/answers with the key `card:<id>`). */
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { Hono } from "hono";
import { BulkCardsBody, FlashcardBody, FlashcardPatch, GenerateCardsBody } from "@renfy/core/flashcards";
import { jsonError, validate, type AppEnv } from "../http.ts";
import { nowOf } from "../lib/deps.ts";
import { addBulk, addFlashcard, deleteFlashcard, editFlashcard, generateCards, listFlashcards } from "../services/flashcards.ts";
import { TutorError } from "../services/tutor/runner.ts";

const router = new Hono<AppEnv>();

router.get("/flashcards", async (c) => {
	const deps = c.get("deps");
	return c.json(await listFlashcards(deps.db, c.get("user").id, nowOf(deps)));
});

router.post("/flashcards", validate(FlashcardBody), async (c) => {
	const deps = c.get("deps");
	const made = await addFlashcard(deps.db, c.get("user").id, c.req.valid("json"), nowOf(deps));
	return made.ok ? c.json(made.value) : jsonError(c, made.status, made.error);
});

router.post("/flashcards/bulk", validate(BulkCardsBody), async (c) => {
	const deps = c.get("deps");
	const made = await addBulk(deps.db, c.get("user").id, c.req.valid("json"), nowOf(deps));
	return made.ok ? c.json(made.value) : jsonError(c, made.status, made.error);
});

router.post("/flashcards/generate", validate(GenerateCardsBody), async (c) => {
	const deps = c.get("deps");
	try {
		return c.json({ cards: await generateCards(deps, c.get("user").id, c.req.valid("json")) });
	} catch (err) {
		if (err instanceof TutorError) {
			const e = err;
			return jsonError(c, e.status as ContentfulStatusCode, e.message, e.extra ?? {});
		}
		throw err;
	}
});

router.patch("/flashcards/:id", validate(FlashcardPatch), async (c) => {
	const deps = c.get("deps");
	const view = await editFlashcard(deps.db, c.get("user").id, c.req.param("id"), c.req.valid("json"), nowOf(deps));
	return view ? c.json(view) : jsonError(c, 404, "That card is not there");
});

router.delete("/flashcards/:id", async (c) => {
	const deps = c.get("deps");
	return (await deleteFlashcard(deps.db, c.get("user").id, c.req.param("id"))) ? c.json({ ok: true as const }) : jsonError(c, 404, "That card is not there");
});

export default router;
