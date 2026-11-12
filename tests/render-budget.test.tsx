/** The tutoring meter, the pause notice and the owner's plan line. Server-rendered to HTML. */
import React from "react";
(globalThis as Record<string, unknown>).React = React;

import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { describe, it } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { BudgetNoticeCard, STILL_OPEN, TutoringMeter } from "../components/budget-notice.tsx";
import { spendLine } from "../components/settings/people-section.tsx";
import { budgetNotice, parseBudgetRefusal, type PublicBudget } from "../src/core/budget.ts";

const ok: PublicBudget = { state: "ok", plan: "steady", locked: true, percentUsed: 34, comesBack: "12 December", ownerName: "Ujjwal" };

describe("tutoring meter", () => {
	it("shows the line, a thin bar, a percentage and the refill date, and no dollars", () => {
		const html = renderToStaticMarkup(<TutoringMeter budget={ok} />);
		assert.match(html, /Tutoring this month/);
		assert.match(html, /34% used\./);
		assert.match(html, /Comes back 12 December\./);
		assert.match(html, /h-1\.5/);
		assert.match(html, /width:34%/);
		assert.doesNotMatch(html, /\$/);
		assert.doesNotMatch(html, /uppercase/);
	});
	it("tells a trial member when the trial ends, never dollars", () => {
		const html = renderToStaticMarkup(<TutoringMeter budget={{ ...ok, plan: "trial", comesBack: null, trialEnds: "17 November" }} />);
		assert.match(html, /34% used\./);
		assert.match(html, /Your free trial ends on 17 November\./);
		assert.doesNotMatch(html, /Comes back/);
		assert.doesNotMatch(html, /\$/);
	});
	it("shows nothing for the desktop app or for a plan with no limit", () => {
		assert.equal(renderToStaticMarkup(<TutoringMeter budget={null} />), "");
		assert.equal(renderToStaticMarkup(<TutoringMeter budget={{ ...ok, percentUsed: null, comesBack: null }} />), "");
	});
	it("adds the notice once tutoring is paused", () => {
		const notice = budgetNotice({ plan: "steady", ended: false, comesBack: "12 December", ownerName: "Ujjwal", state: "used" });
		const html = renderToStaticMarkup(<TutoringMeter budget={{ ...ok, state: "used", percentUsed: 100, notice }} />);
		assert.match(html, /You(&#x27;|')ve used this month(&#x27;|')s tutoring/);
		assert.match(html, /Your tutoring comes back on 12 December\./);
		assert.match(html, /ask Ujjwal to move you up to Daily\./);
	});
});

describe("pause notice, what still works", () => {
	const notice = budgetNotice({ plan: "steady", ended: false, comesBack: "12 December", ownerName: "Ujjwal", state: "used" });
	const html = renderToStaticMarkup(<BudgetNoticeCard notice={notice} />);
	it("says when it comes back, offers a good use of today, and links the pages that still work", () => {
		assert.match(html, /Your tutoring comes back on 12 December\./);
		assert.match(html, /A good use of today: go back over your takeaways\. Recalling them is practice too, and needs no tutor\./);
		for (const [href, label] of [["/recall", "A recall drill"], ["/notebook", "Your notebook"], ["/progress", "Your progress"], ["/tracks", "Your tracks"]]) {
			assert.match(html, new RegExp(`href="${href}"[^>]*>${label}</a>`), href);
		}
		assert.equal(STILL_OPEN.length, 4);
	});
	it("ends with the one next step, and never shows dollars", () => {
		assert.ok(html.indexOf("move you up to Daily") > html.indexOf("Your tracks"), "the ask comes last");
		assert.doesNotMatch(html, /\$/);
		assert.doesNotMatch(html, /uppercase/);
		assert.doesNotMatch(html.replace(/<[^>]+>/g, " "), /!/);
	});
	it("every linked page exists in the app", () => {
		for (const { href } of STILL_OPEN) assert.ok(fs.existsSync(path.join(import.meta.dirname, "..", "app", href.slice(1), "page.tsx")), href);
	});
});

describe("pause notice", () => {
	it("reads back a refused send and a mid-turn stop alike", () => {
		const notice = budgetNotice({ plan: "daily", ended: false, comesBack: "12 December", ownerName: "Ujjwal", state: "used" });
		assert.equal(parseBudgetRefusal(JSON.stringify({ code: "budget_used", error: notice.title, notice }))?.title, notice.title);
		const midTurn = parseBudgetRefusal(`${notice.title}. ${notice.body} ${notice.ask}`)!;
		assert.equal(midTurn.title, notice.title);
		assert.match(midTurn.body, /Your tutoring comes back on 12 December/);
		assert.equal(parseBudgetRefusal("Something else broke"), null);
		assert.match(renderToStaticMarkup(<BudgetNoticeCard notice={notice} />), /role="status"/);
	});
});

describe("owner's plan line", () => {
	it("shows dollars of the budget, and no limit for Own key", () => {
		assert.equal(spendLine({ plan: "steady", budgetUsd: 10, spentUsd: 3.4, periodEnd: null }), "Steady. AI used this month: $3.40 of $10.00.");
		assert.equal(spendLine({ plan: "trial", budgetUsd: 3, spentUsd: 0.5, periodEnd: null }), "Free trial. AI used in the trial: $0.50 of $3.00.");
		assert.equal(spendLine({ plan: "own_key", budgetUsd: null, spentUsd: 0, periodEnd: null }), "Own key. No limit. AI used so far: $0.00.");
	});
});
