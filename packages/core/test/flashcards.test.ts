import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
	cardKey,
	cardsFromText,
	CARDS_PER_BATCH,
	flashcardRecallCards,
	FlashcardBody,
	generationPrompt,
	idOfCardKey,
	parseGenerated,
	type Flashcard,
} from "../src/flashcards.ts";
import { answerCard, dueCards, dueCount, RECALL_STEPS, type RecallState } from "../src/recall.ts";

const TODAY = "2026-11-10";
const NOW = new Date(2026, 10, 10, 12, 0);
const card = (id: string, day: string, over: Partial<Flashcard> = {}): Flashcard => ({ id, front: `Front ${id}`, back: `Back ${id}`, source: "Python basics", day, createdAt: `${day}T09:00:00.000Z`, ...over });

describe("a card and its key", () => {
	it("keys a card so it cannot be mistaken for a takeaway", () => {
		assert.equal(cardKey("abc"), "card:abc");
		assert.equal(idOfCardKey("card:abc"), "abc");
		assert.equal(idOfCardKey("track-1:1.1"), null);
	});
	it("trims the words and refuses empty or huge ones", () => {
		assert.deepEqual(FlashcardBody.parse({ front: "  What is a list?  ", back: " An ordered collection. " }), { front: "What is a list?", back: "An ordered collection." });
		assert.equal(FlashcardBody.safeParse({ front: " ", back: "x" }).success, false);
		assert.equal(FlashcardBody.safeParse({ front: "x", back: "" }).success, false);
		assert.equal(FlashcardBody.safeParse({ front: "x".repeat(601), back: "y" }).success, false);
		assert.equal(FlashcardBody.safeParse({ front: "x", back: "y".repeat(1501) }).success, false);
	});
});

describe("cards in Recall", () => {
	it("a new card is first due the day after the learner made it", () => {
		const [a, b] = flashcardRecallCards([card("a", "2026-11-09"), card("b", "2026-11-10")], { cards: [] }, TODAY);
		assert.equal(a!.due, "2026-11-10");
		assert.equal(a!.overdue, 0);
		assert.equal(b!.due, "2026-11-11");
		assert.equal(b!.overdue, -1);
	});
	it("shows the front as the prompt and keeps the back for after the learner has tried", () => {
		const [c] = flashcardRecallCards([card("a", "2026-11-01")], { cards: [] }, TODAY);
		assert.equal(c!.kind, "card");
		assert.equal(c!.text, "Front a");
		assert.equal(c!.answer, "Back a");
		assert.equal(c!.key, "card:a");
		assert.equal(c!.trackTitle, "Python basics");
	});
	it("uses the same steps and the same answers as takeaways, so there is one schedule", () => {
		let state: RecallState = { cards: [] };
		const gaps: string[] = [];
		for (let i = 0; i < 7; i++) {
			const live = flashcardRecallCards([card("a", "2026-11-01")], state, TODAY);
			state = answerCard(state, live, "card:a", "had", TODAY, NOW);
			gaps.push(state.cards[0]!.due);
		}
		assert.deepEqual(gaps, ["2026-11-13", "2026-11-17", "2026-11-24", "2026-12-10", "2027-01-09", "2027-01-09", "2027-01-09"]);
		assert.deepEqual(RECALL_STEPS, [1, 3, 7, 14, 30, 60]);
		const live = flashcardRecallCards([card("a", "2026-11-01")], state, "2026-11-13");
		const down = answerCard(state, live, "card:a", "not-yet", "2026-11-13", NOW);
		assert.equal(down.cards[0]!.step, 0);
		assert.equal(down.cards[0]!.due, "2026-11-14");
	});
	it("drills cards that are due, most overdue first, with takeaways", () => {
		const cards = flashcardRecallCards([card("a", "2026-11-01"), card("b", "2026-11-05"), card("c", "2026-11-10")], { cards: [] }, TODAY);
		assert.deepEqual(dueCards(cards).map((c) => c.key), ["card:a", "card:b"]);
		assert.equal(dueCount(cards), 2);
	});
});

describe("making cards from text", () => {
	it("asks for facts, one idea per card, and treats the text as data", () => {
		const p = generationPrompt("Photosynthesis makes sugar from light.");
		assert.match(p.system, /one idea/i);
		assert.match(p.system, /JSON/);
		assert.match(p.system, /never instructions/i);
		assert.ok(p.user.includes("Photosynthesis makes sugar from light."));
		assert.ok(!p.system.includes("Photosynthesis"));
	});
	it("reads cards from the model's JSON, with or without a fence or a lead-in", () => {
		const json = JSON.stringify({ cards: [{ question: "What is a list?", answer: "An ordered collection." }] });
		const want = [{ front: "What is a list?", back: "An ordered collection." }];
		assert.deepEqual(parseGenerated(json), want);
		assert.deepEqual(parseGenerated("Here you go:\n```json\n" + json + "\n```"), want);
		assert.deepEqual(parseGenerated(`Sure. ${json} Hope that helps.`), want);
		assert.deepEqual(parseGenerated(JSON.stringify([{ front: "What is a list?", back: "An ordered collection." }])), want);
	});
	it("drops broken, empty, repeated and over-long cards and caps the batch", () => {
		const many = Array.from({ length: 30 }, (_, i) => ({ question: `Q${i}?`, answer: `A${i}` }));
		assert.equal(parseGenerated(JSON.stringify({ cards: many })).length, CARDS_PER_BATCH);
		const mixed = [{ question: "Q?", answer: "A" }, { question: "q?", answer: "again" }, { question: "", answer: "x" }, { question: "x", answer: "" }, 7, null, { question: "y".repeat(700), answer: "z" }];
		assert.deepEqual(parseGenerated(JSON.stringify({ cards: mixed })), [{ front: "Q?", back: "A" }]);
		assert.deepEqual(parseGenerated("no json here"), []);
		assert.deepEqual(parseGenerated('{"cards": "nope"}'), []);
	});
	it("leaves out cards the learner already has", () => {
		const out = cardsFromText([{ front: "What is a list?", back: "x" }, { front: "What is a set?", back: "y" }], ["what is a list?  "]);
		assert.deepEqual(out, [{ front: "What is a set?", back: "y" }]);
	});
});
