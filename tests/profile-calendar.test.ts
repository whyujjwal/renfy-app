/** The Profile calendar grid: column count survives daylight saving, and a future start month means no start month. */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { describe, it } from "node:test";
import { calendarLayout } from "../components/profile-view.tsx";

const none = { since: "", days: [] as { day: string; level: 0 | 1 | 2 }[] };

describe("calendarLayout", () => {
	it("every cell sits inside the counted columns", () => {
		const l = calendarLayout(none, "2026-08-24");
		assert.equal(l.weeks, 26);
		assert.ok(l.cells.every((c) => c.week < l.weeks));
		assert.equal(Math.max(...l.cells.map((c) => c.week)) + 1, l.weeks);
	});
	it("counts 26 columns in a time zone with daylight saving inside the range", () => {
		const script = `import { calendarLayout } from "./components/profile-view.tsx"; const l = calendarLayout({ since: "", days: [] }, "2026-08-24"); console.log(JSON.stringify({ weeks: l.weeks, max: Math.max(...l.cells.map((c) => c.week)) + 1 }));`;
		for (const tz of ["America/New_York", "Europe/London", "Australia/Sydney"]) {
			const r = spawnSync(process.execPath, ["--import", "tsx", "--input-type=module", "-e", script], { env: { ...process.env, TZ: tz, NODE_ENV: "test" }, encoding: "utf8", cwd: process.cwd() });
			assert.equal(r.status, 0, r.stderr);
			assert.deepEqual(JSON.parse(r.stdout.trim()), { weeks: 26, max: 26 }, tz);
		}
	});
	it("a start month after today behaves like no start month", () => {
		const future = calendarLayout({ since: "2027-01", days: [] }, "2026-08-24");
		const plain = calendarLayout(none, "2026-08-24");
		assert.deepEqual(future, plain);
		assert.ok(future.weeks >= 1 && future.cells.length > 0);
	});
	it("a start month in the current month starts that week, never zero columns", () => {
		const l = calendarLayout({ since: "2026-08", days: [] }, "2026-08-24");
		assert.ok(l.weeks >= 1 && l.weeks <= 5);
	});
});
