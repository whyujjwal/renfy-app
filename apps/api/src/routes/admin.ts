import { Hono } from "hono";
import { z } from "zod";
import { AdminPatchUserBody } from "@renfy/core/contract";
import { jsonError, validate, type AppEnv } from "../http.ts";
import { nowOf } from "../lib/deps.ts";
import * as analytics from "../services/analytics.ts";

// Paths are relative to /api/v1. routes/index.ts puts requireAdmin in front of every one of them.
const router = new Hono<AppEnv>();

const stripeOn = (c: { get(k: "deps"): { env: { STRIPE_SECRET_KEY?: string } } }) => Boolean(c.get("deps").env.STRIPE_SECRET_KEY);

router.get("/admin/overview", async (c) => {
	const deps = c.get("deps");
	return c.json(await analytics.overview(deps.db, stripeOn(c), analytics.clampDays(c.req.query("days")), nowOf(deps), !deps.env.PRICING));
});

router.get("/admin/retention", async (c) => {
	const deps = c.get("deps");
	return c.json(await analytics.retention(deps.db, analytics.clampDays(c.req.query("days")), nowOf(deps)));
});

router.get("/admin/learning", async (c) => {
	const deps = c.get("deps");
	return c.json(await analytics.learning(deps.db, analytics.clampDays(c.req.query("days")), nowOf(deps)));
});

router.get("/admin/costs", async (c) => {
	const deps = c.get("deps");
	return c.json(await analytics.costs(deps.db, analytics.clampDays(c.req.query("days")), nowOf(deps), !deps.env.PRICING));
});

router.get("/admin/users", async (c) => {
	const deps = c.get("deps");
	const q = c.req.query("q");
	const plan = c.req.query("plan");
	const cursor = c.req.query("cursor");
	return c.json(await analytics.listUsers(deps.db, deps.env, { ...(q ? { q } : {}), ...(plan ? { plan } : {}), ...(cursor ? { cursor } : {}) }, nowOf(deps)));
});

router.get("/admin/users/:id", async (c) => {
	const deps = c.get("deps");
	const detail = await analytics.userDetail(deps.db, deps.env, c.req.param("id"), nowOf(deps));
	return detail ? c.json(detail) : jsonError(c, 404, "No such learner");
});

router.patch("/admin/users/:id", validate(AdminPatchUserBody), async (c) => {
	const deps = c.get("deps");
	const id = c.req.param("id");
	const now = nowOf(deps);
	const result = await analytics.patchUser(deps.db, c.get("user").id, id, c.req.valid("json"), now);
	if (!result.ok) return jsonError(c, result.status, result.error);
	const detail = await analytics.userDetail(deps.db, deps.env, id, now);
	return detail ? c.json(detail) : jsonError(c, 404, "No such learner");
});

router.get("/admin/invite-requests", async (c) => c.json(await analytics.listInviteRequests(c.get("deps").db)));

router.patch("/admin/invite-requests/:id", validate(z.object({ status: z.enum(["invited", "dismissed"]) })), async (c) => {
	const deps = c.get("deps");
	const row = await analytics.handleInviteRequest(deps.db, c.req.param("id"), c.req.valid("json").status, nowOf(deps));
	return row ? c.json(row) : jsonError(c, 404, "No such request");
});

export default router;
