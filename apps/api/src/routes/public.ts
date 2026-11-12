import { count, eq } from "drizzle-orm";
import { Hono } from "hono";
import type { Context } from "hono";
import { InviteRequestBody, type PublicConfig } from "@renfy/core/contract";
import { PLAN_FACTS } from "@renfy/core/pricing";
import { inviteRequests } from "@renfy/db";
import { jsonError, type AppEnv } from "../http.ts";
import { nowOf } from "../lib/deps.ts";
import { rateLimit } from "../lib/rate-limit.ts";
import { publicProfileFor } from "../services/reflect.ts";

// Paths are relative to /api/v1. Nothing here needs a sign-in.
const router = new Hono<AppEnv>();

/** Who is calling. Behind a proxy the last forwarded address is the one the proxy saw. */
function clientIp(c: Context): string {
	const forwarded = c.req.header("x-forwarded-for");
	const last = forwarded?.split(",").at(-1)?.trim();
	return last || c.req.header("x-real-ip") || "local";
}

router.get("/public/config", (c) => {
	const { env, stripe } = c.get("deps");
	const body: PublicConfig = {
		signups: env.SIGNUPS,
		pricing: env.PRICING,
		stripeEnabled: stripe !== undefined,
		googleSignIn: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
		sourceUrl: env.SOURCE_URL ?? null,
		plans: [...PLAN_FACTS],
	};
	c.header("cache-control", "public, max-age=60");
	return c.json(body);
});

router.get("/public/profiles/:handle", async (c) => {
	const deps = c.get("deps");
	const now = nowOf(deps);
	if (!(await rateLimit(deps.db, `profile:${clientIp(c)}`, 60, 60, now))) {
		c.header("retry-after", "60");
		return jsonError(c, 429, "Too many requests. Please wait a moment.");
	}
	const handle = c.req.param("handle").replace(/^@/, "").toLowerCase();
	const profile = /^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/.test(handle) ? await publicProfileFor(deps.db, handle, now) : null;
	if (!profile) return jsonError(c, 404, "No profile here");
	c.header("cache-control", "public, max-age=300");
	return c.json(profile);
});

const MAX_OPEN_REQUESTS = 500;

router.post("/public/invite-requests", async (c) => {
	const deps = c.get("deps");
	const now = nowOf(deps);
	const ok = () => c.json({ ok: true as const });
	let raw: unknown = null;
	try {
		raw = await c.req.json();
	} catch {
		return jsonError(c, 400, "That request was not understood");
	}
	// A bot that fills the hidden field is told it worked and nothing is saved.
	if (typeof raw === "object" && raw !== null && typeof (raw as { website?: unknown }).website === "string" && (raw as { website: string }).website !== "") return ok();
	const parsed = InviteRequestBody.safeParse(raw);
	if (!parsed.success) return jsonError(c, 400, parsed.error.issues[0]?.message ?? "That request was not understood");

	if (!(await rateLimit(deps.db, `invite:${clientIp(c)}`, 5, 3600, now))) return ok();
	const [open] = await deps.db.select({ n: count() }).from(inviteRequests).where(eq(inviteRequests.status, "open"));
	if ((open?.n ?? 0) >= MAX_OPEN_REQUESTS) return ok();
	// One row per email, so asking twice (or after being handled) adds nothing and reveals nothing.
	await deps.db
		.insert(inviteRequests)
		.values({ id: crypto.randomUUID(), email: parsed.data.email, note: parsed.data.note || null, createdAt: now })
		.onConflictDoNothing({ target: inviteRequests.email });
	return ok();
});

export default router;
