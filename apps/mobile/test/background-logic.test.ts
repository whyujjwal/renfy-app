import assert from "node:assert/strict";
import { test } from "node:test";
import type { BackgroundJob } from "@renfy/core/teaching";
import { BACKGROUND_EMPTY, DEMO_LINE, STOP_BODY, jobRows, pollMs } from "../components/background/logic.ts";

const NOW = new Date("2026-11-12T12:00:00Z");
const job = (over: Partial<BackgroundJob>): BackgroundJob => ({
	id: "j1", kind: "research", label: "Research", title: "Tides", status: "done", activity: null, summary: null, text: null, error: null,
	chatId: "c1", trackId: null, designId: null, createdAt: "2026-11-12T11:55:00Z", updatedAt: "2026-11-12T11:56:00Z", ...over,
});

test("a row says what it is, when it started and its state in the web's words", () => {
	const [r] = jobRows([job({ status: "running", activity: "Reading two papers" })], NOW);
	assert.equal(r?.meta, "Research, started 5m ago");
	assert.equal(r?.state, "working");
	assert.equal(r?.stateLabel, "Working");
	assert.equal(r?.activity, "Reading two papers");
	assert.equal(jobRows([job({ status: "queued" })], NOW)[0]?.stateLabel, "Waiting to start");
	assert.equal(jobRows([job({ status: "error", error: "The search failed." })], NOW)[0]?.stateLabel, "Stopped");
	assert.equal(jobRows([job({ status: "done" })], NOW)[0]?.stateLabel, "Done");
});

test("activity shows only while it is working, and the error only when it stopped", () => {
	assert.equal(jobRows([job({ status: "done", activity: "old" })], NOW)[0]?.activity, null);
	assert.equal(jobRows([job({ status: "error", error: "Out of time." })], NOW)[0]?.error, "Out of time.");
	assert.equal(jobRows([job({ status: "done", error: "x" })], NOW)[0]?.error, null);
});

test("finished research gives its notes; otherwise the short summary", () => {
	assert.equal(jobRows([job({ text: "## Notes" })], NOW)[0]?.notes, "## Notes");
	const s = jobRows([job({ summary: "Found three sources." })], NOW)[0];
	assert.equal(s?.notes, null);
	assert.equal(s?.summary, "Found three sources.");
});

test("a demonstration is never shown: the row says it opens on the web", () => {
	const [r] = jobRows([job({ kind: "demo", label: "Demonstration", text: "<html>", summary: "<script>x</script>" })], NOW);
	assert.equal(r?.webOnly, DEMO_LINE);
	assert.equal(r?.notes, null);
	assert.equal(r?.summary, null);
	assert.match(DEMO_LINE, /opens on the web/);
});

test("each row opens the session, the track or the plan it belongs to", () => {
	assert.deepEqual(jobRows([job({})], NOW)[0]?.open, { label: "Open the session", target: { kind: "chat", id: "c1" } });
	assert.deepEqual(jobRows([job({ chatId: null, trackId: "t1", kind: "design" })], NOW)[0]?.open, { label: "Open the track", target: { kind: "track", id: "t1" } });
	assert.deepEqual(jobRows([job({ chatId: null, designId: "d1", kind: "design" })], NOW)[0]?.open, { label: "Open the plan on the web", target: { kind: "design", id: "d1" } });
	assert.equal(jobRows([job({ chatId: null })], NOW)[0]?.open, null);
});

test("only work in a session that has not finished can be stopped", () => {
	assert.equal(jobRows([job({ status: "running" })], NOW)[0]?.stoppable, true);
	assert.equal(jobRows([job({ status: "queued" })], NOW)[0]?.stoppable, true);
	assert.equal(jobRows([job({ status: "done" })], NOW)[0]?.stoppable, false);
	assert.equal(jobRows([job({ status: "running", chatId: null })], NOW)[0]?.stoppable, false);
});

test("the list refreshes on its own only while something is working", () => {
	assert.equal(pollMs([job({ status: "running" })]), 3000);
	assert.equal(pollMs([job({ status: "done" })]), false);
	assert.match(BACKGROUND_EMPTY, /looks something up/);
	assert.match(STOP_BODY, /carries on without it/);
});
