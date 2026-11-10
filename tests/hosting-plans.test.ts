import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { addMonthsUtc, anchorAfterChange, budgetFor, DEFAULT_BUDGETS, parseAllowedModels, parseBudgets, periodFor, planOf } from "../hosting/plans.ts";

const cfg = { budgets: DEFAULT_BUDGETS, trialDays: 7 };
const T = (s: string) => Date.parse(s);

describe("plan arithmetic", () => {
	it("clamps to the last day of a short month, from the original day", () => {
		assert.equal(new Date(addMonthsUtc("2026-01-31T10:00:00Z", 1)).toISOString(), "2026-02-28T10:00:00.000Z");
		assert.equal(new Date(addMonthsUtc("2026-01-31T10:00:00Z", 2)).toISOString(), "2026-03-31T10:00:00.000Z");
		assert.equal(new Date(addMonthsUtc("2024-01-31T10:00:00Z", 1)).toISOString(), "2024-02-29T10:00:00.000Z");
		assert.equal(new Date(addMonthsUtc("2026-11-12T00:00:00Z", 13)).toISOString(), "2027-12-12T00:00:00.000Z");
	});
	it("finds the monthly period the person is in", () => {
		const p = periodFor("steady", "2026-10-12T08:00:00Z", T("2026-11-20T00:00:00Z"), cfg);
		assert.equal(new Date(p.start).toISOString(), "2026-11-12T08:00:00.000Z");
		assert.equal(new Date(p.end).toISOString(), "2026-12-12T08:00:00.000Z");
		assert.equal(p.budgetUsd, 10);
		assert.equal(p.ended, false);
	});
	it("rolls over exactly at the boundary", () => {
		const before = periodFor("daily", "2026-10-12T08:00:00Z", T("2026-11-12T07:59:59Z"), cfg);
		const at = periodFor("daily", "2026-10-12T08:00:00Z", T("2026-11-12T08:00:00Z"), cfg);
		assert.equal(new Date(before.start).toISOString(), "2026-10-12T08:00:00.000Z");
		assert.equal(new Date(at.start).toISOString(), "2026-11-12T08:00:00.000Z");
		assert.equal(at.budgetUsd, 20);
	});
	it("gives the trial $3 over 7 days and never refills it", () => {
		const live = periodFor("trial", "2026-11-10T00:00:00Z", T("2026-11-16T23:00:00Z"), cfg);
		assert.equal(live.budgetUsd, 3);
		assert.equal(live.ended, false);
		assert.equal(new Date(live.end).toISOString(), "2026-11-17T00:00:00.000Z");
		const over = periodFor("trial", "2026-11-10T00:00:00Z", T("2026-11-17T00:00:00Z"), cfg);
		assert.equal(over.budgetUsd, 0);
		assert.equal(over.ended, true);
		assert.equal(over.start, live.start);
	});
	it("has no budget for own key or unlimited", () => {
		assert.equal(budgetFor("own_key", cfg), null);
		assert.equal(budgetFor("unlimited", cfg), null);
		assert.equal(periodFor("own_key", "2026-11-10T00:00:00Z", T("2026-11-11T00:00:00Z"), cfg).budgetUsd, null);
	});
	it("keeps the anchor between paid plans and restarts it otherwise", () => {
		const a = "2026-10-12T08:00:00.000Z";
		const now = "2026-11-20T00:00:00.000Z";
		assert.equal(anchorAfterChange("steady", "daily", a, now), a);
		assert.equal(anchorAfterChange("trial", "steady", a, now), now);
		assert.equal(anchorAfterChange("own_key", "daily", a, now), now);
		assert.equal(anchorAfterChange("daily", "own_key", a, now), now);
	});
	it("reads settings and falls back on bad plan names", () => {
		assert.deepEqual(parseBudgets("trial=2, steady=8,daily=16"), { trial: 2, steady: 8, daily: 16 });
		assert.throws(() => parseBudgets("steady=abc"));
		assert.deepEqual(parseAllowedModels("anthropic:a,anthropic:b"), { tutor: "anthropic:a", helper: "anthropic:b" });
		assert.throws(() => parseAllowedModels("anthropic:a"));
		assert.equal(planOf(undefined), "trial");
		assert.equal(planOf("bogus"), "trial");
	});
});
