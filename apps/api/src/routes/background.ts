/** The Background agents list: what the tutor and the track designer are doing for this learner, and what they found. */
import { Hono } from "hono";
import type { BackgroundView } from "@renfy/core/teaching";
import { jsonError, type AppEnv } from "../http.ts";
import { listBackground, stopLearnerJob } from "../services/background.ts";

const router = new Hono<AppEnv>();

router.get("/background", async (c) => {
	const view: BackgroundView = { jobs: await listBackground(c.get("deps").db, c.get("user").id) };
	return c.json(view);
});

router.delete("/background/:id", async (c) => {
	const found = await stopLearnerJob(c.get("deps"), c.get("user").id, c.req.param("id"));
	if (!found) return jsonError(c, 404, "No such job");
	return c.json({ ok: true as const });
});

export default router;
