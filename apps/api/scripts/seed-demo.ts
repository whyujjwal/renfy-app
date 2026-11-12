/**
 * Fill one learner's account with believable demo data, so every page of the local app has something to show.
 *
 *   cd apps/api
 *   PGLITE_DIR=.data/pglite pnpm exec tsx scripts/seed-demo.ts --email you@example.com [--own-ai] [--reset]
 *
 * It is for a development machine only: it refuses NODE_ENV=production and any DATABASE_URL that is not on this
 * computer. The learner must already exist (sign up in the app first). Everything it writes belongs to that one
 * learner; nothing of anyone else's is read or changed.
 *
 * This file stays small on purpose. The safety checks run before anything else is loaded, so a refusal is a clear
 * sentence even when the environment is not set up (a production NODE_ENV without secrets would otherwise fail
 * while the app's settings are being read). The work itself is in ./seed-demo/run.ts.
 */
process.env.TZ = "UTC";

import { parseArgs } from "node:util";
import { pathToFileURL } from "node:url";
import type { Db } from "@renfy/db";
import { checkSafety, SeedRefusal } from "./seed-demo/safety.ts";
import type { SeedOptions, SeedResult } from "./seed-demo/run.ts";

export { checkSafety, SeedRefusal } from "./seed-demo/safety.ts";
export type { SeedOptions, SeedResult } from "./seed-demo/run.ts";

export type MainOptions = Omit<SeedOptions, "env"> & {
	/** NODE_ENV and DATABASE_URL as the caller has them. They are checked first, before the database is read. */
	nodeEnv?: string | undefined;
	databaseUrl?: string | undefined;
	/** The API's settings (for ENCRYPTION_KEY). Default: the same ones the server reads from the environment. */
	env?: SeedOptions["env"];
};

/** Seed one learner. Throws SeedRefusal when it should not run, and returns what each page now holds. */
export async function main(db: Db, options: MainOptions): Promise<SeedResult> {
	checkSafety(options.nodeEnv, options.databaseUrl);
	const { run } = await import("./seed-demo/run.ts");
	const env = options.env ?? (await import("../src/env.ts")).env;
	return run(db, { ...options, env });
}

// ------------------------------------------------------------------ the command line

const USAGE = `Usage: pnpm exec tsx scripts/seed-demo.ts --email <learner email> [--own-ai] [--reset]

  --email    the learner to fill. They must already have signed up in the app.
  --own-ai   also switch them to the "Your own AI" plan, with one clearly fake saved connection and one paired computer.
  --reset    clear this learner's rows in the tables the script fills, then fill them again.

Set PGLITE_DIR (or DATABASE_URL, on this computer only) to say which database to use, the same as the API does.`;

async function cli(argv: string[]): Promise<number> {
	let values: { email?: string; "own-ai"?: boolean; reset?: boolean; help?: boolean };
	try {
		values = parseArgs({ args: argv, options: { email: { type: "string" }, "own-ai": { type: "boolean" }, reset: { type: "boolean" }, help: { type: "boolean", short: "h" } }, strict: true }).values;
	} catch (e) {
		console.error(`${e instanceof Error ? e.message : String(e)}\n\n${USAGE}`);
		return 2;
	}
	if (values.help || !values.email) {
		console.log(USAGE);
		return values.help ? 0 : 2;
	}

	// The API reads apps/api/.env when it starts; do the same, so the encryption key and database match the server's.
	try {
		process.loadEnvFile(".env");
	} catch {
		/* no .env here, which is fine */
	}
	const nodeEnv = process.env.NODE_ENV;
	const databaseUrl = process.env.DATABASE_URL?.trim() || undefined;
	try {
		checkSafety(nodeEnv, databaseUrl);
	} catch (e) {
		console.error((e as Error).message);
		return 1;
	}

	const { createDb, migrateDb } = await import("@renfy/db");
	const handle = createDb({ url: databaseUrl, dataDir: process.env.PGLITE_DIR });
	try {
		await migrateDb(handle);
		const result = await main(handle.db, {
			email: values.email,
			ownAi: values["own-ai"] === true,
			reset: values.reset === true,
			nodeEnv,
			databaseUrl,
			log: (line) => console.log(line),
		});
		console.log(`\nDone. ${result.lines.length} lines above say what each page now shows.`);
		return 0;
	} catch (e) {
		if (e instanceof SeedRefusal) {
			console.error(e.message);
			return 1;
		}
		console.error(e instanceof Error ? (e.stack ?? e.message) : String(e));
		return 1;
	} finally {
		await handle.close();
	}
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	process.exit(await cli(process.argv.slice(2)));
}
