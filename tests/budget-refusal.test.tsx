import React from "react";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { startFailure } from "../components/budget-refusal.ts";
import { StartError } from "../components/budget-notice.tsx";
import { SessionStarter } from "../components/start-session.ts";
import { budgetNotice } from "../src/core/budget.ts";

const notice = budgetNotice({ plan: "steady", ended: false, comesBack: "12 December", ownerName: "Ujjwal", state: "used" });
const refused = () => Response.json({ code: "budget_used", error: notice.title, notice }, { status: 402 });

describe("a refused start", () => {
	it("carries the notice, and anything else carries the plain fallback", async () => {
		assert.equal((await startFailure(refused(), "Could not start.")).message.includes("budget_used"), true);
		assert.equal((await startFailure(new Response("nope", { status: 500 }), "Could not start.")).message, "Could not start.");
		assert.equal((await startFailure(new Response("nope", { status: 402 }), "Could not start.")).message, "Could not start.");
	});
	it("shows as the notice card, not a red error line", async () => {
		const err = await startFailure(refused(), "Could not start.");
		const html = renderToStaticMarkup(<StartError message={err.message} />);
		assert.match(html, /data-testid="budget-notice"/);
		assert.doesNotMatch(html, /text-destructive/);
		assert.match(renderToStaticMarkup(<StartError message="Could not start." />), /text-destructive/);
	});
	it("the session starter surfaces the notice and keeps the desktop path as it was", async () => {
		const starter = new SessionStarter();
		await assert.rejects(starter.start({ title: "Fractions" }, (async () => refused()) as unknown as typeof fetch), (e: Error) => e.message.includes("budget_used"));
		const calls: string[] = [];
		const ok = (async (url: string) => { calls.push(url); return Response.json({ id: "chat_abc" }); }) as unknown as typeof fetch;
		const s2 = new SessionStarter();
		(globalThis as { sessionStorage?: unknown }).sessionStorage ??= { setItem() {}, getItem() { return null; }, removeItem() {} };
		await s2.start({ title: "Fractions" }, ok).catch(() => undefined);
		assert.deepEqual(calls, ["/api/chats"]);
	});
});
