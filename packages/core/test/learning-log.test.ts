/**
 * The learning log (Renfy learning centre): the parse rules, the store round
 * trip on a temp root, and the /api/log handlers on a temp data folder.
 */
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { describe, it } from "node:test";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "renfy-log-"));
process.env.RENFY_DATA_DIR = path.join(tmp, "data");
process.env.RENFY_COURSE_FILE = path.join(tmp, "no-such-sections.json");

const core = await import("../src/learning-log.ts");
const { parseCourseDefinition } = await import("../src/course.ts");

const NOW = new Date("2026-11-09T12:00:00.000Z");

describe("parseLogInput", () => {
	it("accepts a plain entry and trims the text", () => {
		const r = core.parseLogInput({ what: "  Read about attention  ", kind: "read", minutes: 30, takeaway: " Queries ask, keys answer. " }, NOW);
		assert.deepEqual(r, { what: "Read about attention", kind: "read", minutes: 30, takeaway: "Queries ask, keys answer." });
	});

	it("defaults the kind to other and leaves out empty optional fields", () => {
		const r = core.parseLogInput({ what: "Walked through a proof", minutes: "", takeaway: "  ", trackId: "" }, NOW);
		assert.deepEqual(r, { what: "Walked through a proof", kind: "other" });
	});

	it("says plainly what is wrong", () => {
		const err = (body: unknown) => {
			const r = core.parseLogInput(body, NOW);
			assert.ok("error" in r, JSON.stringify(body));
			return r.error;
		};
		assert.match(err(null), /what you did/i);
		assert.match(err({ what: "   " }), /what you did/i);
		assert.match(err({ what: "x".repeat(201) }), /200/);
		assert.match(err({ what: "ok", kind: "dance" }), /kind/i);
		assert.match(err({ what: "ok", minutes: 0 }), /1 and 600/);
		assert.match(err({ what: "ok", minutes: 601 }), /1 and 600/);
		assert.match(err({ what: "ok", minutes: 2.5 }), /whole/i);
		assert.match(err({ what: "ok", takeaway: "y".repeat(501) }), /500/);
		assert.match(err({ what: "ok", trackId: 7 }), /track/i);
	});

	it("labels the kinds the way learners see them", () => {
		assert.deepEqual(core.LOG_KINDS.map((k) => core.LOG_KIND_LABELS[k]), ["Read", "Watched", "Practised", "Built", "Other"]);
	});
});

describe("groupLogByDay", () => {
	it("groups newest day first, newest entry first within a day", () => {
		const entry = (id: string, at: string, day: string) => ({ id, at, day, kind: "read" as const, what: id });
		const groups = core.groupLogByDay([
			entry("a", "2026-11-07T09:00:00.000Z", "2026-11-07"),
			entry("b", "2026-11-09T09:00:00.000Z", "2026-11-09"),
			entry("c", "2026-11-09T11:00:00.000Z", "2026-11-09"),
		]);
		assert.deepEqual(groups.map((g) => [g.day, g.entries.map((e) => e.id)]), [["2026-11-09", ["c", "b"]], ["2026-11-07", ["a"]]]);
	});
});
