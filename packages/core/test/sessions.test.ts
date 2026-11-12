import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { ChatSummary } from "../src/contract.ts";
import { agoLabel, filterSessions, freeSessionBody, kindLabel, SESSION_FILTERS, sessionsEmptyLine } from "../src/sessions.ts";

describe("what a session is called", () => {
	it("says teach or practice for a free session, by who runs it", () => {
		assert.equal(kindLabel({ purpose: "free", agent: "prober" }), "Teach");
		assert.equal(kindLabel({ purpose: "free", agent: "teacher" }), "Teach");
		assert.equal(kindLabel({ purpose: "free", agent: "practitioner" }), "Practice");
	});

	it("names the sessions the daily workout makes", () => {
		assert.equal(kindLabel({ purpose: "lesson", agent: "teacher" }), "Lesson");
		assert.equal(kindLabel({ purpose: "review", agent: "practitioner" }), "Review");
		assert.equal(kindLabel({ purpose: "workout", agent: "practitioner" }), "Practice set");
	});
});

describe("the request that starts a free session", () => {
	it("is a free session of the chosen kind, with the topic trimmed", () => {
		assert.deepEqual(freeSessionBody("practice", "  Bayes rule \n"), { purpose: "free", kind: "practice", topic: "Bayes rule" });
		assert.deepEqual(freeSessionBody("teach", "Why the sky is blue"), { purpose: "free", kind: "teach", topic: "Why the sky is blue" });
	});

	it("is null while there is nothing to work on, so nothing is sent", () => {
		assert.equal(freeSessionBody("teach", ""), null);
		assert.equal(freeSessionBody("practice", "   \n\t"), null);
	});

	it("keeps to the 500 characters the server accepts", () => {
		const body = freeSessionBody("teach", "x".repeat(900));
		assert.equal(body?.topic?.length, 500);
	});
});

describe("how long ago a session was", () => {
	const now = new Date("2026-11-12T12:00:00Z");
	const ago = (ms: number) => agoLabel(new Date(now.getTime() - ms).toISOString(), now);
	const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;

	it("counts minutes, hours and days, rounding down", () => {
		assert.equal(ago(30_000), "just now");
		assert.equal(ago(59_999), "just now");
		assert.equal(ago(MIN), "1m ago");
		assert.equal(ago(59 * MIN + 59_000), "59m ago");
		assert.equal(ago(HOUR), "1h ago");
		assert.equal(ago(23 * HOUR + 59 * MIN), "23h ago");
		assert.equal(ago(DAY), "1d ago");
		assert.equal(ago(6 * DAY + 23 * HOUR), "6d ago");
	});

	it("counts weeks, months and years once it has been a while", () => {
		assert.equal(ago(7 * DAY), "1w ago");
		assert.equal(ago(34 * DAY), "4w ago");
		assert.equal(ago(35 * DAY), "1mo ago");
		assert.equal(ago(364 * DAY), "12mo ago");
		assert.equal(ago(365 * DAY), "1y ago");
		assert.equal(ago(800 * DAY), "2y ago");
	});

	it("never says a session is from the future, when a clock is a little off", () => {
		assert.equal(agoLabel("2026-11-12T12:05:00Z", now), "just now");
	});
});

describe("the Teaching, Practice and All tabs", () => {
	const chat = (id: string, purpose: ChatSummary["purpose"], agent: ChatSummary["agent"]): ChatSummary => ({ id, title: id, purpose, agent, trackId: null, sectionKey: null, updatedAt: "2026-11-12T00:00:00Z" });
	const all = [chat("lesson", "lesson", "teacher"), chat("probe", "free", "prober"), chat("drill", "free", "practitioner"), chat("review", "review", "practitioner"), chat("workout", "workout", "practitioner")];

	it("lists the tabs in the order they are shown, All last", () => {
		assert.deepEqual([...SESSION_FILTERS], ["teaching", "practice", "all"]);
	});

	it("teaching is whatever the prober or teacher runs; practice is whatever the practitioner runs", () => {
		assert.deepEqual(filterSessions(all, "teaching").map((c) => c.id), ["lesson", "probe"]);
		assert.deepEqual(filterSessions(all, "practice").map((c) => c.id), ["drill", "review", "workout"]);
	});

	it("all keeps everything, in the order given", () => {
		assert.deepEqual(filterSessions(all, "all").map((c) => c.id), ["lesson", "probe", "drill", "review", "workout"]);
		assert.deepEqual(filterSessions([], "practice"), []);
	});
});

describe("what an empty list says", () => {
	it("invites a first session, names the empty tab, or says a search found nothing", () => {
		assert.equal(sessionsEmptyLine(0, "all", false), "No sessions yet. Press + to start one.");
		assert.equal(sessionsEmptyLine(3, "practice", false), "No practice sessions yet.");
		assert.equal(sessionsEmptyLine(3, "teaching", false), "No teaching sessions yet.");
		assert.equal(sessionsEmptyLine(0, "all", true), "No sessions match.");
		assert.equal(sessionsEmptyLine(4, "practice", true), "No sessions match.");
	});
});
