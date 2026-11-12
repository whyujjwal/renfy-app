import { Hono } from "hono";
import { OnboardingBody } from "@renfy/core/contract";
import { jsonError, validate, type AppEnv } from "../http.ts";
import { nowOf } from "../lib/deps.ts";
import { onboardLearner } from "../services/tracks.ts";

// Paths are relative to /api/v1. Sign-in is checked by routes/index.ts from the contract.
const router = new Hono<AppEnv>();

router.post("/me/onboarding", validate(OnboardingBody), async (c) => {
	const deps = c.get("deps");
	const result = await onboardLearner(deps.db, c.get("user").id, c.req.valid("json"), nowOf(deps));
	if (!result.ok) return jsonError(c, result.status, result.error);
	return c.json({ trackId: result.trackId });
});

export default router;
