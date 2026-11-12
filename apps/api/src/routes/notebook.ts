import { Hono } from "hono";
import type { AppEnv } from "../http.ts";
import { nowOf } from "../lib/deps.ts";
import { notebookMarkdown, notebookView } from "../services/reflect.ts";

// Paths are relative to /api/v1. Sign-in is checked by routes/index.ts from the contract.
const router = new Hono<AppEnv>();

router.get("/notebook", async (c) => {
	const deps = c.get("deps");
	const q = c.req.query("q")?.trim().slice(0, 200);
	const track = c.req.query("track")?.trim().slice(0, 80);
	return c.json(await notebookView(deps.db, c.get("user").id, nowOf(deps), { ...(q ? { q } : {}), ...(track ? { track } : {}) }));
});

router.get("/notebook/markdown", async (c) => {
	const deps = c.get("deps");
	const { name, text } = await notebookMarkdown(deps.db, c.get("user").id, nowOf(deps));
	c.header("content-type", "text/markdown; charset=utf-8");
	c.header("content-disposition", `attachment; filename="${name}"`);
	return c.body(text);
});

export default router;
