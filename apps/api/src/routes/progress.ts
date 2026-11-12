import { Hono } from "hono";
import type { AppEnv } from "../http.ts";
import { nowOf } from "../lib/deps.ts";
import { progressView } from "../services/reflect.ts";

// Paths are relative to /api/v1. Sign-in is checked by routes/index.ts from the contract.
const router = new Hono<AppEnv>();

router.get("/progress", async (c) => {
	const deps = c.get("deps");
	return c.json(await progressView(deps.db, c.get("user").id, nowOf(deps)));
});

export default router;
