import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { eq } from "drizzle-orm";
import { createDb, migrateDb, tracks, user } from "../src/index.ts";

describe("database", () => {
	it("migrates a fresh in-memory database and enforces per-learner track codes", async () => {
		const h = createDb({ memory: true });
		await migrateDb(h);
		await h.db.insert(user).values({ id: "u1", name: "Maya", email: "maya@example.test" });
		const def = { id: "t1", code: "PY", title: "Python", sections: [] };
		await h.db.insert(tracks).values({ id: "t1", userId: "u1", code: "PY", title: "Python", origin: "library", definition: def });
		await assert.rejects(h.db.insert(tracks).values({ id: "t2", userId: "u1", code: "PY", title: "Again", origin: "library", definition: def }));
		const rows = await h.db.select().from(tracks).where(eq(tracks.userId, "u1"));
		assert.equal(rows.length, 1);
		assert.deepEqual(rows[0]!.definition, def);
		await h.db.delete(user).where(eq(user.id, "u1"));
		assert.equal((await h.db.select().from(tracks)).length, 0, "a learner's tracks go with them");
		await h.close();
	});
});
