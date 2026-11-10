import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
	answerCard, answerDrill, buildRecallCards, drillCurrent, drillDone, drillSummary, dueCards, dueCount, nextDueDay,
	parseRecallState, pruneRecall, recallLine, startDrill, type RecallCard,
} from "../src/core/recall.ts";
import type { NotebookItem } from "../src/core/notebook.ts";

const TODAY = "2026-11-10";
const NOW = new Date(2026, 10, 10, 12, 0);
const item = (key: string, text: string, at: string | null, kind: "section" | "log" = "section"): NotebookItem => ({
	id: kind === "log" ? `log:${key}` : key, text, at, trackId: kind === "log" ? null : key.split(":")[0]!, trackTitle: kind === "log" ? null : "Linear Algebra",
	unit: "section", source: "Section 1.1: Vectors", kind, href: null,
});
const written = (d: number, h = 10) => new Date(2026, 10, d, h, 0).toISOString();

describe("recall cards", () => {
	it("makes a card of every section takeaway, not of log entries", () => {
		const cards = buildRecallCards([item("a:1.1", "x", written(9)), item("z", "log one", written(9), "log")], { cards: [] }, TODAY);
		assert.deepEqual(cards.map((c) => c.key), ["a:1.1"]);
	});
	it("a new takeaway is first due the day after it was written", () => {
		const [c1, c2, c3] = buildRecallCards([item("a:1", "x", written(9)), item("a:2", "y", written(10)), item("a:3", "z", null)], { cards: [] }, TODAY);
		assert.equal(c1!.due, "2026-11-10");
		assert.equal(c1!.overdue, 0);
		assert.equal(c2!.due, "2026-11-11");
		assert.equal(c2!.overdue, -1);
		assert.equal(c3!.overdue, 0, "an undated takeaway is due now");
	});
	it("drills the most overdue first and at most ten", () => {
		const items = Array.from({ length: 14 }, (_, i) => item(`a:${i}`, "t", written(1 + (i % 9))));
		const due = dueCards(buildRecallCards(items, { cards: [] }, TODAY));
		assert.equal(due.length, 10);
		for (let i = 1; i < due.length; i++) assert.ok(due[i - 1]!.overdue >= due[i]!.overdue);
		assert.equal(dueCount(buildRecallCards(items, { cards: [] }, TODAY)), 14);
	});
	it("finds the next day cards come back", () => {
		const cards = buildRecallCards([item("a:1", "x", written(10)), item("a:2", "y", written(10, 18))], { cards: [] }, TODAY);
		assert.equal(nextDueDay(cards), "2026-11-11");
		assert.equal(nextDueDay([]), null);
	});
});

describe("answering", () => {
	const cards = () => buildRecallCards([item("a:1", "x", written(1))], { cards: [] }, TODAY);
	it("had it climbs the steps 1, 3, 7, 14, 30, 60 and stays at the top", () => {
		let state = { cards: [] as ReturnType<typeof parseRecallState>["cards"] };
		const gaps: string[] = [];
		for (let i = 0; i < 8; i++) {
			state = answerCard(state, buildRecallCards([item("a:1", "x", written(1))], state, TODAY), "a:1", "had", TODAY, NOW);
			gaps.push(state.cards[0]!.due);
		}
		assert.deepEqual(gaps, ["2026-11-13", "2026-11-17", "2026-11-24", "2026-12-10", "2027-01-09", "2027-01-09", "2027-01-09", "2027-01-09"]);
		assert.equal(state.cards.length, 1);
	});
	it("not yet goes back to the first step, due tomorrow", () => {
		const up = answerCard({ cards: [] }, cards(), "a:1", "had", TODAY, NOW);
		const live = buildRecallCards([item("a:1", "x", written(1))], up, "2026-11-13");
		const down = answerCard(up, live, "a:1", "not-yet", "2026-11-13", NOW);
		assert.equal(down.cards[0]!.step, 0);
		assert.equal(down.cards[0]!.due, "2026-11-14");
	});
	it("an unknown key changes nothing", () => {
		const s = { cards: [] };
		assert.equal(answerCard(s, cards(), "nope", "had", TODAY, NOW), s);
	});
	it("a card whose takeaway is gone is dropped", () => {
		const state = answerCard({ cards: [] }, cards(), "a:1", "had", TODAY, NOW);
		assert.deepEqual(pruneRecall(state, new Set(["other"])).cards, []);
		assert.equal(buildRecallCards([], state, TODAY).length, 0);
	});
	it("editing a takeaway keeps its place", () => {
		const state = answerCard({ cards: [] }, cards(), "a:1", "had", TODAY, NOW);
		const [c] = buildRecallCards([item("a:1", "edited", written(1))], state, TODAY);
		assert.equal(c!.text, "edited");
		assert.equal(c!.step, 1);
	});
});

describe("stored file", () => {
	it("tolerates junk and skips bad cards", () => {
		assert.deepEqual(parseRecallState(null).cards, []);
		assert.deepEqual(parseRecallState("x").cards, []);
		assert.deepEqual(parseRecallState({ cards: "no" }).cards, []);
		const ok = { key: "a:1", step: 2, due: "2026-11-12", lastAt: NOW.toISOString() };
		const s = parseRecallState({ cards: [ok, { ...ok, step: 9 }, { ...ok, key: "" }, { ...ok, key: "b", due: "soon" }, 4, ok] });
		assert.deepEqual(s.cards, [ok]);
	});
});

describe("the drill", () => {
	const mk = (n: number): RecallCard[] => buildRecallCards(Array.from({ length: n }, (_, i) => item(`a:${i}`, `t${i}`, written(1 + i))), { cards: [] }, TODAY);
	it("shows a not yet card once more at the end and records only the first answer", () => {
		let d = startDrill(mk(3));
		const order: string[] = [];
		const recorded: string[] = [];
		const answers = ["had", "not-yet", "had", "had"] as const;
		for (let i = 0; !drillDone(d); i++) {
			order.push(drillCurrent(d)!.key);
			const r = answerDrill(d, answers[i] ?? "had");
			if (r.record) recorded.push(drillCurrent(d)!.key);
			d = r.drill;
		}
		assert.equal(order.length, 4);
		assert.equal(order[3], order[1]);
		assert.equal(recorded.length, 3);
		const sum = drillSummary(d);
		assert.equal(sum.total, 3);
		assert.equal(sum.held, 2);
		assert.deepEqual(sum.notYet.map((c) => c.key), [order[1]]);
	});
	it("a card missed twice is not shown a third time", () => {
		let d = startDrill(mk(1));
		d = answerDrill(d, "not-yet").drill;
		d = answerDrill(d, "not-yet").drill;
		assert.ok(drillDone(d));
	});
	it("an empty drill is done at once", () => assert.ok(drillDone(startDrill([]))));
});

describe("the line", () => {
	it("says how many and how long", () => {
		assert.equal(recallLine(1), "1 takeaway to recall, about 1 minute");
		assert.equal(recallLine(5), "5 takeaways to recall, about 1 minute");
		assert.equal(recallLine(14), "14 takeaways to recall, about 2 minutes");
	});
});
