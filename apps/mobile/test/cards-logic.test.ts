import assert from "node:assert/strict";
import { test } from "node:test";
import type { ChatSummary, FlashcardView } from "@renfy/core/contract";
import { addLabel, cardDraftError, cardRows, makeReady, reviewLabel, sessionChoices, toggleSkipped, kept, noProposalsLine, CARDS_EMPTY, DELETE_BODY } from "../components/cards/logic.ts";

const card = (id: string, due: string, source = ""): FlashcardView => ({ id, front: `Front ${id}`, back: `Back ${id}`, source, day: "2026-11-01", createdAt: "2026-11-01T10:00:00Z", due, step: 0 });

test("each row shows the card, where it came from and when it is due", () => {
	const rows = cardRows([card("a", "2026-11-12", "Photosynthesis"), card("b", "2026-11-11"), card("c", "2026-11-13")], "2026-11-12");
	assert.deepEqual(rows[0], { id: "a", front: "Front a", back: "Back a", source: "Photosynthesis", dueLine: "Due now", due: true });
	assert.equal(rows[1]?.dueLine, "Due now");
	assert.equal(rows[1]?.source, "Cards");
	assert.equal(rows[2]?.dueLine, "Back tomorrow");
	assert.equal(rows[2]?.due, false);
});

test("the review button counts the due cards", () => {
	assert.equal(reviewLabel(0), null);
	assert.equal(reviewLabel(1), "Review 1 card");
	assert.equal(reviewLabel(7), "Review 7 cards");
});

test("a card needs both a question and an answer", () => {
	assert.equal(cardDraftError("", "b"), "Write the question.");
	assert.equal(cardDraftError("a", "  "), "Write the answer.");
	assert.equal(cardDraftError("a", "b"), null);
	assert.match(cardDraftError("x".repeat(601), "b") ?? "", /too long/);
	assert.match(cardDraftError("a", "x".repeat(1501)) ?? "", /too long/);
});

test("making cards needs a session picked", () => {
	assert.equal(makeReady(""), false);
	assert.equal(makeReady("c1"), true);
});

test("sessions offered for making cards are the learner's own, newest first as the server sends them", () => {
	const chat = (id: string): ChatSummary => ({ id, title: `T${id}`, agent: "teacher", purpose: "lesson", trackId: null, sectionKey: null, updatedAt: "2026-11-01T00:00:00Z" });
	assert.deepEqual(sessionChoices([chat("1"), chat("2")]), [{ id: "1", title: "T1" }, { id: "2", title: "T2" }]);
});

test("the learner keeps the proposals they leave ticked", () => {
	const proposals = [{ front: "a", back: "1" }, { front: "b", back: "2" }, { front: "c", back: "3" }];
	let skipped = new Set<number>();
	skipped = toggleSkipped(skipped, 1);
	assert.deepEqual(kept(proposals, skipped).map((p) => p.front), ["a", "c"]);
	skipped = toggleSkipped(skipped, 1);
	assert.equal(kept(proposals, skipped).length, 3);
});

test("the add button says how many", () => {
	assert.equal(addLabel(0, false), "Add cards");
	assert.equal(addLabel(1, false), "Add 1 card");
	assert.equal(addLabel(3, false), "Add 3 cards");
	assert.equal(addLabel(3, true), "Adding");
});

test("the fixed lines say what happens", () => {
	assert.match(CARDS_EMPTY, /question and its answer/);
	assert.match(DELETE_BODY, /cannot be undone/);
	assert.match(noProposalsLine, /No new cards/);
});
