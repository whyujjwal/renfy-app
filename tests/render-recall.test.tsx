/**
 * The Recall page (Renfy): the card and its prompt, the two answer buttons once
 * the takeaway is shown, the finished set, and the empty states. Server-rendered
 * to HTML (classic-JSX shim as render-cards.test.tsx).
 */
import React from "react";
(globalThis as Record<string, unknown>).React = React;

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { RecallBody, type RecallData } from "../components/recall-view.tsx";
import { answerDrill, startDrill, type RecallCard } from "../src/core/recall.ts";

const card = (n: number): RecallCard => ({
	key: `t:${n}`, trackId: "t", trackTitle: "Linear Algebra", source: `Section 1.${n}: Topic ${n}`, text: `Takeaway ${n}`, step: 0, due: "2026-11-09", overdue: 1,
});
const data = (over: Partial<RecallData> = {}): RecallData => ({ cards: [card(1), card(2)], due: 2, total: 2, nextDue: null, today: "2026-11-10", ...over });
const noop = () => {};
function render(d: RecallData, drill: ReturnType<typeof startDrill> | null, revealed = false, after: RecallData | null = null) {
	return renderToStaticMarkup(<RecallBody data={d} drill={drill} revealed={revealed} after={after} onReveal={noop} onAnswer={noop} onAgain={noop} />);
}

describe("recall page", () => {
	it("asks about the section and hides the takeaway until it is shown", () => {
		const html = render(data(), startDrill(data().cards));
		assert.match(html, /What did you take away from Section 1\.1: Topic 1\?/);
		assert.match(html, /Show my takeaway/);
		assert.match(html, /Space/);
		assert.doesNotMatch(html, /Takeaway 1/);
		assert.doesNotMatch(html, /Had it/);
		assert.match(html, /1 of 2/);
		assert.match(html, /role="progressbar"/);
	});
	it("offers the two answers with their keys once shown", () => {
		const html = render(data(), startDrill(data().cards), true);
		assert.match(html, /Takeaway 1/);
		assert.match(html, /Not yet/);
		assert.match(html, /Had it/);
		assert.match(html, /left arrow/);
		assert.doesNotMatch(html, /Show my takeaway/);
	});
	it("finishes with a calm summary, the ones that come back tomorrow and a way back", () => {
		let d = startDrill(data().cards);
		d = answerDrill(d, "had").drill;
		d = answerDrill(d, "not-yet").drill;
		d = answerDrill(d, "had").drill;
		const html = render(data(), d, false, data({ cards: [], due: 0, nextDue: "2026-11-11" }));
		assert.match(html, /You had 1 of 2/);
		assert.match(html, /These come back tomorrow/);
		assert.match(html, /Section 1\.2: Topic 2/);
		assert.match(html, /due tomorrow/);
		assert.match(html, /Back to Today/);
		assert.doesNotMatch(html, /Another set/);
		assert.doesNotMatch(html, /!/);
	});
	it("offers another set when more are waiting", () => {
		let d = startDrill([card(1)]);
		d = answerDrill(d, "had").drill;
		const html = render(data(), d, false, data({ due: 4, cards: [] }));
		assert.match(html, /You had it\./);
		assert.match(html, /4 more takeaways are waiting/);
		assert.match(html, /Another set/);
	});
	it("says when the next card comes back when none is due", () => {
		const html = render(data({ cards: [], due: 0, nextDue: "2026-11-12" }), null);
		assert.match(html, /Nothing to recall right now/);
		assert.match(html, /in 2 days/);
		assert.match(html, /written when you finish a section/);
		assert.match(html, /href="\/tracks"/);
	});
	it("says how to make the first takeaway when there are none", () => {
		const html = render(data({ cards: [], due: 0, total: 0 }), null);
		assert.match(html, /No takeaways yet/);
		assert.match(html, /when you finish a section/);
		assert.match(html, /href="\/tracks"/);
	});
});
