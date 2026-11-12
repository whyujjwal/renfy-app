/**
 * Workspace routes: shortcuts and appearance, dictation, the tutor's instructions, side questions.
 * Everything is scoped to the signed-in learner, so another learner's chat is just "no such chat".
 */
import { Hono } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { DictationKeyBody, PromptOverrideBody, SideQuestionBody, UpdateWorkspaceBody } from "@renfy/core/workspace";
import { jsonError, validate, type AppEnv } from "../http.ts";
import { nowOf } from "../lib/deps.ts";
import { rateLimit } from "../lib/rate-limit.ts";
import { askSideQuestion, listSideQuestions } from "../services/side-chat.ts";
import { TutorError } from "../services/tutor/runner.ts";
import {
	deleteDictationKey,
	dictationView,
	loadPrefs,
	mintDictationToken,
	promptsView,
	resetPrompt,
	savePrefs,
	savePrompt,
	saveDictationKey,
	WorkspaceError,
} from "../services/workspace.ts";

// Paths are relative to /api/v1.
const router = new Hono<AppEnv>();

function fail(c: Parameters<typeof jsonError>[0], err: unknown) {
	if (err instanceof WorkspaceError) return jsonError(c, err.status as ContentfulStatusCode, err.message);
	if (err instanceof TutorError) return jsonError(c, err.status as ContentfulStatusCode, err.message, err.extra);
	throw err;
}

const TOO_MANY = "That is a lot in a short time. Wait a minute, then try again.";

router.get("/me/workspace", async (c) => c.json(await loadPrefs(c.get("deps").db, c.get("user").id)));

router.patch("/me/workspace", validate(UpdateWorkspaceBody), async (c) => {
	const deps = c.get("deps");
	try {
		return c.json(await savePrefs(deps.db, c.get("user").id, c.req.valid("json"), nowOf(deps)));
	} catch (err) {
		return fail(c, err);
	}
});

// ------------------------------------------------------------------ dictation

router.get("/dictation", async (c) => c.json(await dictationView(c.get("deps").db, c.get("user").id)));

router.put("/dictation/key", validate(DictationKeyBody), async (c) => {
	const deps = c.get("deps");
	const userId = c.get("user").id;
	// Saving calls the speech service, so it is limited.
	if (!(await rateLimit(deps.db, `dictation-key:${userId}`, 10, 3600, nowOf(deps)))) return jsonError(c, 429, TOO_MANY);
	try {
		await saveDictationKey(deps.db, deps.env, userId, c.req.valid("json").key);
		return c.json(await dictationView(deps.db, userId));
	} catch (err) {
		return fail(c, err);
	}
});

router.delete("/dictation/key", async (c) => {
	const { db } = c.get("deps");
	const userId = c.get("user").id;
	await deleteDictationKey(db, userId);
	return c.json(await dictationView(db, userId));
});

router.post("/dictation/token", async (c) => {
	const deps = c.get("deps");
	const userId = c.get("user").id;
	// A token is minted when dictation starts and now and then while it runs: plenty at 30 a minute.
	if (!(await rateLimit(deps.db, `dictation-token:${userId}`, 30, 60, nowOf(deps)))) return jsonError(c, 429, TOO_MANY);
	try {
		return c.json(await mintDictationToken(deps.db, deps.env, userId));
	} catch (err) {
		return fail(c, err);
	}
});

// ------------------------------------------------------------------ the tutor's instructions

router.get("/me/prompts", async (c) => c.json(await promptsView(c.get("deps").db, c.get("user").id)));

router.put("/me/prompts/:key", validate(PromptOverrideBody), async (c) => {
	const deps = c.get("deps");
	const userId = c.get("user").id;
	const body = c.req.valid("json");
	try {
		await savePrompt(deps.db, userId, c.req.param("key"), body.text, body.enabled, nowOf(deps));
		return c.json(await promptsView(deps.db, userId));
	} catch (err) {
		return fail(c, err);
	}
});

router.delete("/me/prompts/:key", async (c) => {
	const { db } = c.get("deps");
	const userId = c.get("user").id;
	try {
		await resetPrompt(db, userId, c.req.param("key"));
		return c.json(await promptsView(db, userId));
	} catch (err) {
		return fail(c, err);
	}
});

// ------------------------------------------------------------------ side questions

router.get("/chats/:id/side-questions", async (c) => {
	try {
		return c.json(await listSideQuestions(c.get("deps"), c.get("user").id, c.req.param("id")));
	} catch (err) {
		return fail(c, err);
	}
});

router.post("/chats/:id/side-questions", validate(SideQuestionBody), async (c) => {
	const deps = c.get("deps");
	const userId = c.get("user").id;
	try {
		// Look the chat up first: someone else's chat is a 404, however often it is asked.
		await listSideQuestions(deps, userId, c.req.param("id"));
		if (!(await rateLimit(deps.db, `side-question:${userId}`, 30, 3600, nowOf(deps)))) return jsonError(c, 429, TOO_MANY);
		return c.json(await askSideQuestion(deps, userId, c.req.param("id"), c.req.valid("json")));
	} catch (err) {
		return fail(c, err);
	}
});

export default router;
