import assert from "node:assert/strict";
import { test } from "node:test";
import type { ChatSummary } from "@renfy/core/contract";
import { ALL_SESSIONS, emptyLine, inScope, scopeFromKey, scopeKey, scopeOptions, sessionRows } from "../components/sessions/logic.ts";

const NOW = new Date("2026-11-12T12:00:00Z");
const chat = (id: string, agent: ChatSummary["agent"], purpose: ChatSummary["purpose"], updatedAt: string): ChatSummary => ({ id, title: `Title ${id}`, agent, purpose, trackId: null, sectionKey: null, updatedAt });
const chats = [chat("t", "prober", "free", "2026-11-12T11:59:30Z"), chat("p", "practitioner", "free", "2026-11-11T12:00:00Z"), chat("l", "teacher", "lesson", "2026-11-05T12:00:00Z")];

test("each row says what kind of session it is and how long ago, in plain words", () => {
	assert.deepEqual(sessionRows(chats, "all", NOW), [
		{ id: "t", title: "Title t", detail: "Teach, just now" },
		{ id: "p", title: "Title p", detail: "Practice, 1d ago" },
		{ id: "l", title: "Title l", detail: "Lesson, 1w ago" },
	]);
});

test("the tabs narrow the rows the same way as on the web", () => {
	assert.deepEqual(sessionRows(chats, "practice", NOW).map((r) => r.id), ["p"]);
	assert.deepEqual(sessionRows(chats, "teaching", NOW).map((r) => r.id), ["t", "l"]);
});

const inTrack = (id: string, trackId: string | null): ChatSummary => ({ ...chat(id, "teacher", trackId ? "lesson" : "free", "2026-11-12T11:00:00Z"), trackId });
const mixed = [inTrack("a", "t1"), inTrack("b", "t2"), inTrack("f", null), inTrack("old", "gone")];

test("the list narrows to one track or to Other topics, the free sessions with no track", () => {
	assert.deepEqual(sessionRows(mixed, "all", NOW, { kind: "track", id: "t1" }).map((r) => r.id), ["a"]);
	assert.deepEqual(sessionRows(mixed, "all", NOW, { kind: "free" }).map((r) => r.id), ["f"]);
	assert.deepEqual(sessionRows(mixed, "all", NOW).map((r) => r.id), ["a", "b", "f", "old"]);
	assert.deepEqual(inScope(mixed, ALL_SESSIONS).length, 4);
});

test("the choices are All, the learner's tracks, then Other topics; an archived track only while it has sessions", () => {
	const tracks = { active: [{ id: "t1", title: "Linear algebra" }], archived: [{ id: "t2", title: "Old one" }, { id: "t3", title: "Unused" }] };
	assert.deepEqual(scopeOptions(tracks, mixed), [
		{ value: "all", label: "All" },
		{ value: "track:t1", label: "Linear algebra" },
		{ value: "track:t2", label: "Old one" },
		{ value: "free", label: "Other topics" },
	]);
	assert.deepEqual(scopeOptions(undefined, []).map((o) => o.label), ["All", "Other topics"]);
	// The picked archived track stays a choice while a search hides its sessions.
	assert.ok(scopeOptions(tracks, [], "t3").some((o) => o.value === "track:t3"));
});

test("a scope round-trips through its chip value", () => {
	for (const s of [ALL_SESSIONS, { kind: "free" } as const, { kind: "track", id: "abc" } as const]) assert.deepEqual(scopeFromKey(scopeKey(s)), s);
	assert.deepEqual(scopeFromKey("nonsense"), ALL_SESSIONS);
});

test("an empty list names the track or Other topics", () => {
	assert.equal(emptyLine(mixed, "all", { kind: "track", id: "nope" }, false), "No sessions in this track yet.");
	assert.equal(emptyLine([], "all", { kind: "free" }, false), "No sessions on other topics yet.");
	assert.equal(emptyLine([], "all", ALL_SESSIONS, false), "No sessions yet. Press New session to start one.");
	assert.equal(emptyLine(mixed, "all", ALL_SESSIONS, true), "No sessions match.");
	assert.equal(emptyLine(mixed, "practice", ALL_SESSIONS, false), "No practice sessions yet.");
});
