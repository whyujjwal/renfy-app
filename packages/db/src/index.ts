/**
 * Database access for the API (the only app that may import this package).
 *
 *   DATABASE_URL=postgres://...   real Postgres (production, docker)
 *   DATABASE_URL unset            embedded Postgres (PGlite) in ./.data/pglite
 *   createDb({ memory: true })    a fresh in-memory database (tests)
 *
 * Migrations live in ../drizzle and are applied by migrateDb().
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import { migrate as migratePg } from "drizzle-orm/node-postgres/migrator";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { migrate as migratePglite } from "drizzle-orm/pglite/migrator";
import pg from "pg";
import * as schema from "./schema.ts";

export * from "./schema.ts";
export { schema };

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

export interface DbHandle {
	db: Db;
	kind: "postgres" | "pglite";
	close(): Promise<void>;
}

const MIGRATIONS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "drizzle");

export function createDb(opts: { url?: string; memory?: boolean; dataDir?: string } = {}): DbHandle {
	const url = opts.url ?? (opts.memory ? undefined : process.env.DATABASE_URL);
	if (url && /^postgres(ql)?:\/\//.test(url)) {
		const pool = new pg.Pool({ connectionString: url, max: Number(process.env.DATABASE_POOL_MAX ?? 10) });
		const db = drizzlePg(pool, { schema }) as unknown as Db;
		return { db, kind: "postgres", close: () => pool.end() };
	}
	const client = opts.memory ? new PGlite() : new PGlite(opts.dataDir ?? process.env.PGLITE_DIR ?? path.resolve(process.cwd(), ".data", "pglite"));
	const db = drizzlePglite(client, { schema }) as unknown as Db;
	return { db, kind: "pglite", close: () => client.close() };
}

/** Apply every pending migration. Safe to call on each start. */
export async function migrateDb(handle: DbHandle): Promise<void> {
	if (handle.kind === "postgres") await migratePg(handle.db as never, { migrationsFolder: MIGRATIONS });
	else await migratePglite(handle.db as never, { migrationsFolder: MIGRATIONS });
}
