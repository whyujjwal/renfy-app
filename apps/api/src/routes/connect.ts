/**
 * Renfy Connect routes (paths relative to /api/v1).
 *
 *   Learner (signed in, from the contract):  GET/POST /connect/devices, DELETE /connect/devices/:id
 *   Computer (device token, not a session):  POST /connect/poll, POST /connect/jobs/:id/events
 *
 * The computer's calls are not in the contract: they are not a browser's, and the learner's
 * session cookie is never accepted on them.
 */
import { Hono, type MiddlewareHandler } from "hono";
import { CONNECT_LIMITS, ConnectEventsBody, ConnectPollBody } from "@renfy/core/connect";
import type { ConnectDeviceRow } from "@renfy/db";
import { jsonError, validate, type AppEnv } from "../http.ts";
import { nowOf } from "../lib/deps.ts";
import { rateLimit } from "../lib/rate-limit.ts";
import { CreateConnectDeviceBody } from "@renfy/core/connect";
import { appendEvents, authenticateDevice, cleanupConnect, ConnectError, createDevice, listDevices, pollForJob, revokeDevice } from "../services/connect.ts";

type DeviceEnv = AppEnv & { Variables: AppEnv["Variables"] & { device: ConnectDeviceRow } };

const router = new Hono<AppEnv>();

// ------------------------------------------------------------------ the learner's side

router.get("/connect/devices", async (c) => {
	const deps = c.get("deps");
	return c.json(await listDevices(deps.db, c.get("user").id, nowOf(deps)));
});

router.post("/connect/devices", validate(CreateConnectDeviceBody), async (c) => {
	const deps = c.get("deps");
	const user = c.get("user");
	const now = nowOf(deps);
	if (!(await rateLimit(deps.db, `connect-pair:${user.id}`, 10, 3600, now))) {
		return jsonError(c, 429, "You have paired a lot of computers in a short time. Wait a while, then try again.");
	}
	try {
		const created = await createDevice(deps.db, user.id, c.req.valid("json").name, now);
		c.header("cache-control", "no-store");
		return c.json(created, 201);
	} catch (e) {
		if (e instanceof ConnectError) return jsonError(c, e.status, e.message);
		throw e;
	}
});

router.delete("/connect/devices/:id", async (c) => {
	const deps = c.get("deps");
	if (!(await revokeDevice(deps.db, c.get("user").id, c.req.param("id"), nowOf(deps)))) return jsonError(c, 404, "That computer is not paired");
	return c.json({ ok: true as const });
});

// ------------------------------------------------------------------ the computer's side

const deviceAuth: MiddlewareHandler<DeviceEnv> = async (c, next) => {
	const header = c.req.header("authorization") ?? "";
	const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
	const found = token ? await authenticateDevice(c.get("deps").db, token) : null;
	if (!found) return jsonError(c, 401, "This computer is not paired. Make a new token in Renfy settings and start Renfy Connect again.");
	if (found.banned) return jsonError(c, 403, "This account is not available");
	c.set("device", found.device);
	c.header("cache-control", "no-store");
	await next();
};

/** Reads a JSON body, refusing anything over `max` bytes before parsing it. */
async function readJson(c: { req: { text(): Promise<string> } }, max: number): Promise<{ ok: true; value: unknown } | { ok: false; status: 400 | 413; error: string }> {
	const raw = await c.req.text();
	if (raw.length > max) return { ok: false, status: 413, error: "That request is larger than Renfy accepts" };
	try {
		return { ok: true, value: JSON.parse(raw) };
	} catch {
		return { ok: false, status: 400, error: "That request was not understood" };
	}
}

const deviceRouter = new Hono<DeviceEnv>();

deviceRouter.post("/connect/poll", deviceAuth, async (c) => {
	const deps = c.get("deps");
	const device = c.get("device");
	const now = nowOf(deps);
	// A healthy computer polls about twice a minute.
	if (!(await rateLimit(deps.db, `connect-poll:${device.id}`, 30, 60, now))) return jsonError(c, 429, "This computer is polling too often. Wait a moment.");
	const body = await readJson(c, 64_000);
	if (!body.ok) return jsonError(c, body.status, body.error);
	const parsed = ConnectPollBody.safeParse(body.value);
	if (!parsed.success) return jsonError(c, 400, parsed.error.issues[0]?.message ?? "That request was not understood");

	// Upkeep rides on polling: at most once a minute, from whichever instance gets there first.
	if (await rateLimit(deps.db, "connect-cleanup", 1, 60, now)) await cleanupConnect(deps.db, now).catch(() => 0);

	const job = await pollForJob(deps, device, parsed.data.providers, parsed.data.busy ? 0 : (parsed.data.waitSeconds ?? CONNECT_LIMITS.pollSeconds), c.req.raw.signal, 500, parsed.data.busy === true);
	return job ? c.json(job) : c.body(null, 204);
});

deviceRouter.post("/connect/jobs/:id/events", deviceAuth, async (c) => {
	const deps = c.get("deps");
	const device = c.get("device");
	const now = nowOf(deps);
	if (!(await rateLimit(deps.db, `connect-events:${device.id}`, 1500, 60, now))) return jsonError(c, 429, "This computer is posting too often. Wait a moment.");
	const body = await readJson(c, CONNECT_LIMITS.maxEventBatchBytes);
	if (!body.ok) return jsonError(c, body.status, body.error);
	const parsed = ConnectEventsBody.safeParse(body.value);
	if (!parsed.success) return jsonError(c, 400, parsed.error.issues[0]?.message ?? "That request was not understood");
	try {
		return c.json(await appendEvents(deps.db, device, c.req.param("id"), parsed.data, JSON.stringify(parsed.data.events).length, now));
	} catch (e) {
		if (e instanceof ConnectError) return jsonError(c, e.status, e.message);
		throw e;
	}
});

router.route("/", deviceRouter as unknown as Hono<AppEnv>);

export default router;
