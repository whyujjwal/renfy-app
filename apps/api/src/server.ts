process.env.TZ = "UTC";

import { serve } from "@hono/node-server";
import Anthropic from "@anthropic-ai/sdk";
import Stripe from "stripe";
import { createDb, migrateDb } from "@renfy/db";
import { createApp } from "./app.ts";
import { env } from "./env.ts";
import type { AppDeps } from "./lib/deps.ts";
import { startJobRunner } from "./services/jobs.ts";

const handle = createDb({ url: env.DATABASE_URL, dataDir: env.PGLITE_DIR });
await migrateDb(handle);

const deps: AppDeps = {
	db: handle.db,
	env,
	...(env.ANTHROPIC_API_KEY ? { anthropic: new Anthropic({ apiKey: env.ANTHROPIC_API_KEY }) as unknown as AppDeps["anthropic"] } : {}),
	makeAnthropic: (apiKey) => new Anthropic({ apiKey }) as unknown as NonNullable<AppDeps["anthropic"]>,
	...(env.STRIPE_SECRET_KEY ? { stripe: new Stripe(env.STRIPE_SECRET_KEY) as unknown as AppDeps["stripe"] } : {}),
};

const app = createApp(deps);
const runner = startJobRunner(deps);

const server = serve({ fetch: app.fetch, port: env.PORT }, (info) => {
	console.log(`[api] listening on http://localhost:${info.port} (${handle.kind})`);
});

async function shutdown() {
	runner.stop();
	server.close();
	await handle.close();
	process.exit(0);
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
