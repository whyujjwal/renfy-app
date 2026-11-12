import { Hono } from "hono";
import { RecallAnswerBody, RecallFinishBody } from "@renfy/core/contract";
import { jsonError, platformOf, validate, type AppEnv } from "../http.ts";
import { nowOf } from "../lib/deps.ts";
import { answerRecall, finishRecall, recallView } from "../services/reflect.ts";

// Paths are relative to /api/v1. Sign-in is checked by routes/index.ts from the contract.
const router = new Hono<AppEnv>();

router.get("/recall", async (c) => {
	const deps = c.get("deps");
	return c.json(await recallView(deps.db, c.get("user").id, nowOf(deps)));
});

router.post("/recall/answers", validate(RecallAnswerBody), async (c) => {
	const deps = c.get("deps");
	const { key, answer } = c.req.valid("json");
	const found = await answerRecall(deps.db, c.get("user").id, key, answer, nowOf(deps));
	if (!found) return jsonError(c, 404, "That takeaway is not there any more");
	return c.json({ ok: true as const });
});

router.post("/recall/finish", validate(RecallFinishBody), async (c) => {
	const deps = c.get("deps");
	const { answered } = c.req.valid("json");
	await finishRecall(deps.db, c.get("user").id, answered, nowOf(deps), platformOf(c));
	return c.json({ ok: true as const });
});

export default router;
