import { Hono } from "hono";
import { LogBody } from "@renfy/core/contract";
import { jsonError, validate, type AppEnv } from "../http.ts";
import { nowOf } from "../lib/deps.ts";
import { addLogEntry, deleteLogEntry, editLogEntry } from "../services/reflect.ts";

// Paths are relative to /api/v1. Sign-in is checked by routes/index.ts from the contract.
const router = new Hono<AppEnv>();

router.post("/log", validate(LogBody), async (c) => {
	const deps = c.get("deps");
	const r = await addLogEntry(deps.db, c.get("user").id, c.req.valid("json"), nowOf(deps));
	if (!r.ok) return jsonError(c, r.status, r.error);
	return c.json(r.entry, 201);
});

router.patch("/log/:id", validate(LogBody.partial()), async (c) => {
	const deps = c.get("deps");
	const r = await editLogEntry(deps.db, c.get("user").id, c.req.param("id"), c.req.valid("json"), nowOf(deps));
	if (!r.ok) return jsonError(c, r.status, r.error);
	return c.json(r.entry);
});

router.delete("/log/:id", async (c) => {
	const deps = c.get("deps");
	if (!(await deleteLogEntry(deps.db, c.get("user").id, c.req.param("id")))) return jsonError(c, 404, "That entry is not there");
	return c.json({ ok: true as const });
});

export default router;
