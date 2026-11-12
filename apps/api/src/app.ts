import { Hono } from "hono";
import { cors } from "hono/cors";
import { createAuth } from "./auth.ts";
import { jsonError, notFound, onError, platformOf, type AppEnv } from "./http.ts";
import type { AppDeps } from "./lib/deps.ts";
import { createApiRoutes } from "./routes/index.ts";

export type { AppDeps, AnthropicLike, StripeLike } from "./lib/deps.ts";

export function createApp(deps: AppDeps): Hono<AppEnv> {
	const { env } = deps;
	const auth = createAuth(deps);
	const app = new Hono<AppEnv>();

	const allowedOrigins = [env.WEB_ORIGIN, env.ADMIN_ORIGIN, new URL(env.BETTER_AUTH_URL).origin];

	// Headers on every response.
	app.use("*", async (c, next) => {
		await next();
		c.header("x-content-type-options", "nosniff");
		c.header("referrer-policy", "same-origin");
		c.header("x-frame-options", "DENY");
		c.header("content-security-policy", "default-src 'none'; frame-ancestors 'none'");
	});

	app.use(
		"*",
		cors({
			origin: [env.WEB_ORIGIN, env.ADMIN_ORIGIN],
			credentials: true,
			allowHeaders: ["content-type", "authorization", "x-renfy-platform"],
			allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
			exposeHeaders: ["set-auth-token"],
			maxAge: 600,
		}),
	);

	app.use("*", async (c, next) => {
		c.set("deps", deps);
		c.set("auth", auth);
		c.set("platform", platformOf(c));
		await next();
	});

	app.get("/healthz", (c) => c.json({ ok: true }));

	app.on(["GET", "POST"], "/api/auth/*", (c) => auth.handler(c.req.raw));

	// A browser request from some other site never changes anything. Phones and tools send no Origin.
	app.use("/api/v1/*", async (c, next) => {
		const origin = c.req.header("origin");
		if (origin && !["GET", "HEAD", "OPTIONS"].includes(c.req.method) && !allowedOrigins.includes(origin)) {
			return jsonError(c, 403, "That request came from somewhere Renfy does not trust");
		}
		await next();
	});

	app.route("/api/v1", createApiRoutes());

	app.notFound(notFound);
	app.onError(onError);
	return app;
}
