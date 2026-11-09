/**
 * "Is anything running?" for the hosted idle sweep (Renfy platform): one
 * pass over the job files and the live-turn registry, never a per-chat scan.
 * Runs on a temp data root.
 */
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { describe, it } from "node:test";

process.env.LH_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "renfy-busy-"));
const { anyRunningJob, jobStore } = await import("../src/store/jobs.ts");
const { anyTurnRunning, beginTurn, endTurn } = await import("../src/server/turn-liveness.ts");

describe("server busy", () => {
	it("knows when any job in any chat is running", () => {
		assert.equal(anyRunningJob(), false);
		const job = jobStore.createJob({ kind: "research", chatId: "c1", toolCallId: "t1" });
		assert.equal(anyRunningJob(), true);
		jobStore.updateJob(job.id, { status: "done" });
		assert.equal(anyRunningJob(), false);
	});

	it("knows when any turn is live", () => {
		assert.equal(anyTurnRunning(), false);
		assert.equal(beginTurn("c-live"), true);
		assert.equal(anyTurnRunning(), true);
		endTurn("c-live");
		assert.equal(anyTurnRunning(), false);
	});
});
