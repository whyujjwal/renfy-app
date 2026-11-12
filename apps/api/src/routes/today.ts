import { Hono } from "hono";
import type { AppEnv } from "../http.ts";
import { nowOf } from "../lib/deps.ts";
import { loadLearner } from "../services/learner.ts";
import { todayPage } from "../services/tracks.ts";

// Paths are relative to /api/v1. Sign-in is checked by routes/index.ts from the contract.
const router = new Hono<AppEnv>();

router.get("/today", async (c) => {
	const deps = c.get("deps");
	const now = nowOf(deps);
	const state = await loadLearner(deps.db, c.get("user").id, now);
	return c.json(await todayPage(deps.db, state, now));
});

export default router;
