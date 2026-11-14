import { Hono } from "hono";
import { ProfileBody } from "@renfy/core/contract";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { jsonError, platformOf, validate, type AppEnv } from "../http.ts";
import { nowOf } from "../lib/deps.ts";
import { removeProfileNote, writeProfileNote } from "../services/profile-note.ts";
import { profilePage, updateProfile } from "../services/reflect.ts";
import { TutorError } from "../services/tutor/runner.ts";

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

// The learner asks for the tutor's note; it is one helper-model call inside the request.
router.post("/profile/note", async (c) => {
	const deps = c.get("deps");
	try {
		return c.json(await writeProfileNote(deps, c.get("user").id, deps.env.WEB_ORIGIN));
	} catch (err) {
		if (err instanceof TutorError) return jsonError(c, err.status as ContentfulStatusCode, err.message, err.extra ?? {});
		throw err;
	}
});

router.delete("/profile/note", async (c) => {
	const deps = c.get("deps");
	return c.json(await removeProfileNote(deps.db, c.get("user").id, nowOf(deps), deps.env.WEB_ORIGIN));
});

export default router;
