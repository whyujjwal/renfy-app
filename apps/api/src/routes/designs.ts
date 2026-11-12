import { Hono } from "hono";
import { DesignBody, ReviseDesignBody } from "@renfy/core/contract";
import { jsonError, notFound, validate, type AppEnv } from "../http.ts";
import { rateLimit } from "../lib/rate-limit.ts";
import { nowOf } from "../lib/deps.ts";
import { acceptDesign, cancelDesign, designView, getDesign, reviseDesign, startDesign, type Refusal } from "../services/designs.ts";

// Paths are relative to /api/v1. Sign-in is checked by routes/index.ts from the contract.
const router = new Hono<AppEnv>();

function refuse(c: Parameters<typeof jsonError>[0], r: Refusal) {
	return jsonError(c, r.status, r.error, r.extra);
}

router.post("/designs", validate(DesignBody), async (c) => {
	const deps = c.get("deps");
	const user = c.get("user");
	if (!(await rateLimit(deps.db, `design:${user.id}`, 20, 3600, nowOf(deps)))) {
		return jsonError(c, 429, "You have started a lot of plans. Try again in a while.");
	}
	const r = await startDesign(deps, user.id, c.req.valid("json"));
	if (!r.ok) return refuse(c, r);
	return c.json(designView(r.design, nowOf(deps)));
});

router.get("/designs/:id", async (c) => {
	const deps = c.get("deps");
	const row = await getDesign(deps.db, c.get("user").id, c.req.param("id"));
	if (!row) return notFound(c);
	return c.json(designView(row, nowOf(deps)));
});

router.post("/designs/:id/revise", validate(ReviseDesignBody), async (c) => {
	const deps = c.get("deps");
	const r = await reviseDesign(deps, c.get("user").id, c.req.param("id"), c.req.valid("json").feedback);
	if (!r.ok) return refuse(c, r);
	return c.json(designView(r.design, nowOf(deps)));
});

router.post("/designs/:id/accept", async (c) => {
	const r = await acceptDesign(c.get("deps"), c.get("user").id, c.req.param("id"));
	if (!r.ok) return refuse(c, r);
	return c.json({ trackId: r.trackId });
});

router.delete("/designs/:id", async (c) => {
	const found = await cancelDesign(c.get("deps"), c.get("user").id, c.req.param("id"));
	if (!found) return notFound(c);
	return c.json({ ok: true as const });
});

export default router;
