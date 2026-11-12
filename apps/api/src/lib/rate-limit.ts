import { sql } from "drizzle-orm";
import { rateLimits, type Db } from "@renfy/db";

/**
 * A fixed-window counter. Returns true when this call is allowed, false once
 * `limit` calls have been made in the current `windowSec` window for `key`.
 */
export async function rateLimit(db: Db, key: string, limit: number, windowSec: number, now: Date = new Date()): Promise<boolean> {
	const cutoff = new Date(now.getTime() - windowSec * 1000);
	const rows = await db
		.insert(rateLimits)
		.values({ key, count: 1, windowStart: now })
		.onConflictDoUpdate({
			target: rateLimits.key,
			set: {
				count: sql`case when ${rateLimits.windowStart} <= ${cutoff.toISOString()}::timestamptz then 1 else ${rateLimits.count} + 1 end`,
				windowStart: sql`case when ${rateLimits.windowStart} <= ${cutoff.toISOString()}::timestamptz then ${now.toISOString()}::timestamptz else ${rateLimits.windowStart} end`,
			},
		})
		.returning({ count: rateLimits.count });
	return (rows[0]?.count ?? 1) <= limit;
}
