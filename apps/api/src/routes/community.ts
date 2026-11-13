import { Hono } from "hono";
import { DecisionBody, ReportTrackBody, ShareTrackBody } from "@renfy/core/contract";
import { REPORTS_PER_DAY, SHARES_PER_DAY } from "@renfy/core/community";
import { jsonError, validate, type AppEnv } from "../http.ts";
import { nowOf } from "../lib/deps.ts";
import { rateLimit } from "../lib/rate-limit.ts";
import * as community from "../services/community.ts";

// Paths are relative to /api/v1. routes/index.ts puts requireLearner (or requireAdmin) in front of every one of them.
const router = new Hono<AppEnv>();

const DAY = 86_400;
const notFound = (c: Parameters<typeof jsonError>[0]) => jsonError(c, 404, "That track was not found");

// ---- a learner's own shares

router.get("/tracks/:id/share", async (c) => {
	const info = await community.trackShareInfo(c.get("deps").db, c.get("user").id, c.req.param("id"));
	return info ? c.json(info) : notFound(c);
});

router.post("/tracks/:id/share", validate(ShareTrackBody), async (c) => {
	const deps = c.get("deps");
	const userId = c.get("user").id;
	const id = c.req.param("id");
	const now = nowOf(deps);
	const checked = await community.checkShare(deps.db, userId, id, c.req.valid("json").description);
	if (!checked.ok) return jsonError(c, checked.status, checked.error);
	if (!(await rateLimit(deps.db, `share:${userId}`, SHARES_PER_DAY, DAY, now))) return jsonError(c, 429, `You can share ${SHARES_PER_DAY} tracks a day. Try again tomorrow.`);
	const result = await community.shareTrack(deps.db, userId, id, checked.text, now);
	return result.ok ? c.json(result.info) : jsonError(c, result.status, result.error);
});

router.get("/me/shared", async (c) => c.json(await community.mySharedTracks(c.get("deps").db, c.get("user").id)));

router.delete("/me/shared/:id", async (c) => {
	const deps = c.get("deps");
	const found = await community.withdrawShare(deps.db, c.get("user").id, c.req.param("id"), nowOf(deps));
	return found ? c.json({ ok: true as const }) : notFound(c);
});

// ---- browsing, adding and reporting

router.get("/community", async (c) => {
	const q = c.req.query("q");
	const limit = c.req.query("limit");
	const offset = c.req.query("offset");
	return c.json(await community.communityList(c.get("deps").db, c.get("user").id, { ...(q ? { q } : {}), ...(limit ? { limit: Number(limit) } : {}), ...(offset ? { offset: Number(offset) } : {}) }));
});

router.get("/community/:id", async (c) => {
	const detail = await community.communityDetail(c.get("deps").db, c.get("user").id, c.req.param("id"));
	return detail ? c.json(detail) : jsonError(c, 404, "That track is not shared any more");
});

router.post("/community/:id/add", async (c) => {
	const deps = c.get("deps");
	const result = await community.addCommunityTrack(deps.db, c.get("user").id, c.req.param("id"), nowOf(deps));
	if (!result.ok) return jsonError(c, result.status, result.error);
	return c.json({ trackId: result.trackId, existing: result.existing }, result.existing ? 200 : 201);
});

router.post("/community/:id/report", validate(ReportTrackBody), async (c) => {
	const deps = c.get("deps");
	const userId = c.get("user").id;
	const now = nowOf(deps);
	const checked = await community.checkReport(deps.db, userId, c.req.param("id"), c.req.valid("json").reason);
	if (!checked.ok) return jsonError(c, checked.status, checked.error);
	if (!(await rateLimit(deps.db, `report:${userId}`, REPORTS_PER_DAY, DAY, now))) return jsonError(c, 429, `You can send ${REPORTS_PER_DAY} reports a day. Try again tomorrow.`);
	const result = await community.reportCommunityTrack(deps.db, userId, c.req.param("id"), checked.text, now);
	return result.ok ? c.json({ ok: true as const }) : jsonError(c, result.status, result.error);
});

// ---- the owner's review

router.get("/admin/community", async (c) => c.json(await community.adminCommunity(c.get("deps").db)));

router.post("/admin/community/:id/approve", async (c) => {
	const deps = c.get("deps");
	const result = await community.approveShare(deps.db, c.get("user").id, c.req.param("id"), nowOf(deps));
	return result.ok ? c.json({ ok: true as const }) : jsonError(c, result.status, result.error);
});

router.post("/admin/community/:id/reject", validate(DecisionBody), async (c) => {
	const deps = c.get("deps");
	const result = await community.rejectShare(deps.db, c.get("user").id, c.req.param("id"), c.req.valid("json").reason, nowOf(deps));
	return result.ok ? c.json({ ok: true as const }) : jsonError(c, result.status, result.error);
});

router.post("/admin/community/:id/take-down", validate(DecisionBody), async (c) => {
	const deps = c.get("deps");
	const result = await community.takeDownShare(deps.db, c.get("user").id, c.req.param("id"), c.req.valid("json").reason, nowOf(deps));
	return result.ok ? c.json({ ok: true as const }) : jsonError(c, result.status, result.error);
});

export default router;
