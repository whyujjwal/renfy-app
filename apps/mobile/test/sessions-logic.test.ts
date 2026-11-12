import assert from "node:assert/strict";
import { test } from "node:test";
import type { ChatSummary } from "@renfy/core/contract";
import { sessionRows } from "../components/sessions/logic.ts";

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
