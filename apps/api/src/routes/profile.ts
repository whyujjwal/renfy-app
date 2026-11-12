import { Hono } from "hono";
import { ProfileBody } from "@renfy/core/contract";
import { jsonError, platformOf, validate, type AppEnv } from "../http.ts";
import { nowOf } from "../lib/deps.ts";
import { profilePage, updateProfile } from "../services/reflect.ts";

// Paths are relative to /api/v1. Sign-in is checked by routes/index.ts from the contract.
const router = new Hono<AppEnv>();

router.get("/profile", async (c) => {
	const deps = c.get("deps");
	return c.json(await profilePage(deps.db, c.get("user").id, nowOf(deps), deps.env.WEB_ORIGIN));
});

router.patch("/profile", validate(ProfileBody), async (c) => {
	const deps = c.get("deps");
	const r = await updateProfile(deps.db, c.get("user").id, c.req.valid("json"), nowOf(deps), deps.env.WEB_ORIGIN, platformOf(c));
	if (!r.ok) return jsonError(c, r.status, r.error);
	return c.json(r.page);
});

export default router;
