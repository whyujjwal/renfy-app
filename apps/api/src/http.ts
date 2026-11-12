/**
 * Request plumbing shared by every route: who is signed in, which platform
 * called, JSON errors and body validation.
 *
 * Route modules never check sign-in themselves. routes/index.ts reads the
 * contract and puts requireLearner / requireAdmin in front of every endpoint
 * that is not public, so a handler can rely on c.get("user").
 */
import { zValidator } from "@hono/zod-validator";
import type { Context, MiddlewareHandler } from "hono";
import { HTTPException } from "hono/http-exception";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { z } from "zod";
import { PLATFORM_HEADER, Platforms, type Platform } from "@renfy/core/contract";
import type { BetterAuthInstance } from "./auth.ts";
import type { AppDeps } from "./lib/deps.ts";
import { isValidTimeZone } from "./lib/time.ts";

export interface SessionUser {
	id: string;
	name: string;
	email: string;
	role: "learner" | "admin";
	banned: boolean;
	timeZone: string;
	image: string | null;
	emailVerified: boolean;
}

export type AppEnv = {
	Variables: {
		user: SessionUser;
		platform: Platform;
		deps: AppDeps;
		auth: BetterAuthInstance;
	};
};

export function platformOf(c: Context): Platform {
	const header = c.req.header(PLATFORM_HEADER);
	return (Platforms as readonly string[]).includes(header ?? "") ? (header as Platform) : "web";
}

export function jsonError(c: Context, status: ContentfulStatusCode, error: string, extra: Record<string, unknown> = {}) {
	return c.json({ ...extra, error }, status);
}

/** The placeholder every unbuilt endpoint answers with. */
export function notBuilt(c: Context) {
	return jsonError(c, 501, "Not built yet");
}

async function sessionUser(c: Context<AppEnv>): Promise<SessionUser | null> {
	const result = await c.get("auth").api.getSession({ headers: c.req.raw.headers });
	if (!result) return null;
	const u = result.user as typeof result.user & { role?: string | null; banned?: boolean | null; timeZone?: string | null };
	return {
		id: u.id,
		name: u.name,
		email: u.email,
		role: (u.role ?? "").split(",").includes("admin") ? "admin" : "learner",
		banned: u.banned === true,
		timeZone: isValidTimeZone(u.timeZone) ? u.timeZone : "UTC",
		image: u.image ?? null,
		emailVerified: u.emailVerified,
	};
}

export const requireLearner: MiddlewareHandler<AppEnv> = async (c, next) => {
	const u = await sessionUser(c);
	if (!u) return jsonError(c, 401, "Sign in to continue");
	if (u.banned) return jsonError(c, 403, "This account is not available");
	c.set("user", u);
	await next();
};

export const requireAdmin: MiddlewareHandler<AppEnv> = async (c, next) => {
	const u = await sessionUser(c);
	if (!u) return jsonError(c, 401, "Sign in to continue");
	if (u.banned) return jsonError(c, 403, "This account is not available");
	if (u.role !== "admin") return jsonError(c, 403, "This area is for the Renfy team");
	c.set("user", u);
	await next();
};

/** Validate a JSON body. A bad body answers 400 { error: "<first problem>" }. */
export function validate<T extends z.ZodType>(schema: T) {
	return zValidator("json", schema, (result, c) => {
		if (!result.success) {
			const issue = result.error.issues[0];
			return jsonError(c, 400, issue?.message ?? "That request was not understood");
		}
	});
}

export function onError(err: Error, c: Context) {
	if (err instanceof HTTPException) {
		return jsonError(c, err.status as ContentfulStatusCode, err.message || "Request failed");
	}
	console.error(`[api] ${c.req.method} ${c.req.path} failed:`, err);
	return jsonError(c, 500, "Something went wrong");
}

export function notFound(c: Context) {
	return jsonError(c, 404, "Not found");
}
