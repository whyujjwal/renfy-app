import { Hono } from "hono";
import { ReflectionBody } from "@renfy/core/contract";
import { jsonError, validate, type AppEnv } from "../http.ts";
import { nowOf } from "../lib/deps.ts";
import { DAY_PATTERN, saveReflection, weekView } from "../services/reflect.ts";

// Paths are relative to /api/v1. Sign-in is checked by routes/index.ts from the contract.
const router = new Hono<AppEnv>();

router.get("/week", async (c) => {
	const deps = c.get("deps");
	const of = c.req.query("of");
	if (of !== undefined && !DAY_PATTERN.test(of)) return jsonError(c, 400, "Use a day like 2026-11-09");
	return c.json(await weekView(deps.db, c.get("user").id, nowOf(deps), of));
});

router.put("/week/reflection", validate(ReflectionBody), async (c) => {
	const deps = c.get("deps");
	const { week, text } = c.req.valid("json");
	return c.json(await saveReflection(deps.db, c.get("user").id, week, text, nowOf(deps)));
});

export default router;
