import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { beforeEach, describe, it } from "node:test";
import { appendLedger } from "../hosting/ledger.ts";
import { DEFAULT_BUDGETS, type Entitlement } from "../hosting/plans.ts";
import { getEngineGuard, piEngineForSpec } from "../src/agent/models.ts";
import { admit, budgetInfo, guardAfter, guardBefore, installBudgetGuard, lockChatSettings, lockSettings, chatInProgress, lockCatalog, newChatRefusal, modelAllowed, publicBudget, sessionIsOpen, turnErrorText } from "../src/server/budget.ts";

const NOW = Date.parse("2026-11-20T12:00:00Z");
let dir = "";
let env: Record<string, string> = {};
const TUTOR = "anthropic:claude-sonnet-5-5";
const HELPER = "anthropic:claude-haiku-5-5";

function ent(over: Partial<Entitlement> = {}): Entitlement {
	return {
		plan: "steady", anchor: "2026-10-12T08:00:00.000Z", sharedKey: true, budgets: DEFAULT_BUDGETS, trialDays: 7,
		allowedModels: { tutor: TUTOR, helper: HELPER }, ownerName: "Ujjwal", finishAllowanceUsd: 1, sessionGraceMinutes: 30,
		unpricedCallUsd: 0.1, updatedAt: "x", ...over,
	};
}
let n = 0;
const write = (e: Entitlement | string) => {
	fs.writeFileSync(env.RENFY_ENTITLEMENT_FILE!, typeof e === "string" ? e : JSON.stringify(e));
	n++;
	const t = new Date(Date.now() + n * 2000);
	fs.utimesSync(env.RENFY_ENTITLEMENT_FILE!, t, t);
};
const spend = (usd: number, at = "2026-11-15T00:00:00Z") => appendLedger(env.RENFY_USAGE_FILE!, { id: `s${n++}`, at, kind: "model", model: TUTOR, usd });

beforeEach(() => {
	dir = fs.mkdtempSync(path.join(os.tmpdir(), "renfy-budget-"));
	env = { RENFY_ENTITLEMENT_FILE: path.join(dir, "entitlement.json"), RENFY_USAGE_FILE: path.join(dir, "usage.jsonl") };
	write(ent());
});

describe("budget states and admission", () => {
	it("is off with no entitlement variable", () => {
		assert.deepEqual(budgetInfo({}), { active: false });
		assert.equal(admit("turn", false, {}), null);
		assert.equal(publicBudget({}), undefined);
		assert.equal(lockSettings({ version: 1, models: { strong: { model: { provider: "openai", id: "x" } } } } as never, {})?.models?.strong?.model?.provider === "openai", true);
		assert.equal(modelAllowed("openai:gpt-5", {}), true);
	});
	it("counts only this period and shows a percentage and the refill date", () => {
		spend(3.4);
		spend(9, "2026-11-01T00:00:00Z"); // last period
		const pub = publicBudget(env, NOW)!;
		assert.equal(pub.state, "ok");
		assert.equal(pub.percentUsed, 34);
		assert.equal(pub.comesBack, "12 December");
		assert.equal(JSON.stringify(pub).includes("3.4"), false);
		assert.equal(admit("turn", false, env, NOW), null);
	});
	it("at the budget a session in progress may finish but nothing new starts", () => {
		spend(10.2);
		assert.equal(budgetInfo(env, NOW).active && (budgetInfo(env, NOW) as { state: string }).state, "used");
		assert.equal(admit("turn", true, env, NOW), null);
		assert.equal(admit("job", true, env, NOW), null);
		assert.equal(admit("turn", false, env, NOW)?.code, "budget_used");
		assert.equal(admit("design", true, env, NOW)?.code, "budget_used");
		assert.equal(admit("extraction", true, env, NOW)?.code, "budget_used");
		const notice = admit("turn", false, env, NOW)!.notice;
		assert.equal(notice.title, "You've used this month's tutoring");
		assert.equal(notice.body, "Your tutoring comes back on 12 December. Everything you've done is still here: you can read your lessons and see your progress.");
		assert.equal(notice.ask, "To keep going now, ask Ujjwal to move you up to Daily.");
	});
	it("past the finish allowance everything stops", () => {
		spend(11.1);
		assert.equal(admit("turn", true, env, NOW)?.code, "budget_used");
	});
	it("treats a session as open only within the grace window", () => {
		assert.equal(sessionIsOpen("2026-11-20T11:40:00Z", env, NOW), true);
		assert.equal(sessionIsOpen("2026-11-20T11:00:00Z", env, NOW), false);
		assert.equal(sessionIsOpen(undefined, env, NOW), false);
	});
	it("a chat with no learner message yet is not a session in progress, however new", () => {
		const fresh = { updatedAt: "2026-11-20T11:59:00Z", messages: [] as { role: string }[] };
		assert.equal(chatInProgress(fresh, env, NOW), false);
		assert.equal(chatInProgress({ ...fresh, messages: [{ role: "custom" }] }, env, NOW), false);
		assert.equal(chatInProgress({ ...fresh, messages: [{ role: "user" }] }, env, NOW), true);
		assert.equal(chatInProgress({ updatedAt: "2026-11-20T11:00:00Z", messages: [{ role: "user" }] }, env, NOW), false);
		assert.equal(chatInProgress(undefined, env, NOW), false);
	});
	it("a running trial reports its last day, an ended one does not", () => {
		write(ent({ plan: "trial", anchor: "2026-11-18T08:00:00.000Z" }));
		assert.equal(publicBudget(env, NOW)!.trialEnds, "25 November");
		write(ent({ plan: "trial", anchor: "2026-11-02T08:00:00.000Z" }));
		assert.equal(publicBudget(env, NOW)!.trialEnds, undefined);
		write(ent());
		assert.equal(publicBudget(env, NOW)!.trialEnds, undefined);
	});
	it("the model picker's list holds only the two allowed models under the lock", () => {
		const catalog = { providers: [], models: [{ provider: "anthropic", id: "claude-sonnet-5-5" }, { provider: "anthropic", id: "claude-haiku-5-5" }, { provider: "anthropic", id: "claude-opus-4-5" }, { provider: "openai", id: "gpt-5" }] };
		assert.deepEqual(lockCatalog(catalog, env).models.map((m) => m.id), ["claude-sonnet-5-5", "claude-haiku-5-5"]);
		assert.equal(lockCatalog(catalog, {}).models.length, 4);
	});
	it("a used-up member cannot even create a chat; everyone else and the desktop can", async () => {
		assert.equal(newChatRefusal(env, NOW), null);
		assert.equal(newChatRefusal({}, NOW), null, "the desktop app has no entitlement variable");
		spend(10.2);
		const res = newChatRefusal(env, NOW)!;
		assert.equal(res.status, 402);
		const body = (await res.json()) as { code: string; notice: { title: string } };
		assert.equal(body.code, "budget_used");
		assert.equal(body.notice.title, "You've used this month's tutoring");
		assert.equal(newChatRefusal({}, NOW), null, "still nothing on the desktop");
		write(ent({ plan: "own_key", sharedKey: false }));
		assert.equal(newChatRefusal(env, NOW), null, "own key is never limited");
		write(ent({ plan: "unlimited" }));
		assert.equal(newChatRefusal(env, NOW), null, "the owner is never limited");
	});
	it("an ended trial reads as fully used, never 0%", () => {
		write(ent({ plan: "trial", anchor: "2026-11-02T08:00:00.000Z" }));
		const pub = publicBudget(env, NOW)!;
		assert.equal(pub.state, "used");
		assert.equal(pub.percentUsed, 100);
	});
	it("adjusts the last sentence for Daily and the trial", () => {
		write(ent({ plan: "daily" }));
		spend(21);
		assert.equal(admit("turn", false, env, NOW)!.notice.ask, "If you need more before then, ask Ujjwal.");
		write(ent({ plan: "trial", anchor: "2026-11-01T00:00:00Z" }));
		const t = admit("turn", false, env, NOW)!.notice;
		assert.equal(t.title, "Your free trial has ended");
		assert.match(t.ask, /put you on a plan/);
	});
	it("does not limit own key or unlimited people", () => {
		write(ent({ plan: "own_key", sharedKey: false }));
		spend(500);
		assert.equal(admit("turn", false, env, NOW), null);
		assert.equal(lockSettings({ version: 1, models: { strong: { model: { provider: "openai", id: "x" } } } } as never, env)?.models?.strong?.model?.provider === "openai", true);
		assert.equal(modelAllowed("openai:gpt-5", env), true);
		assert.equal(publicBudget(env, NOW)!.locked, false);
		write(ent({ plan: "unlimited" }));
		assert.equal(admit("turn", false, env, NOW), null);
	});
	it("fails closed when the variable is set but the file is gone or unreadable", () => {
		write("not json");
		assert.equal(admit("turn", true, env, NOW)?.code, "budget_unavailable");
		fs.rmSync(env.RENFY_ENTITLEMENT_FILE!);
		assert.equal(admit("turn", true, env, NOW)?.code, "budget_unavailable");
		assert.equal(publicBudget(env, NOW)!.state, "unavailable");
	});
	it("picks up a plan change by the owner without a restart", () => {
		spend(10.5);
		assert.equal(admit("turn", false, env, NOW)?.code, "budget_used");
		write(ent({ plan: "daily" }));
		assert.equal(admit("turn", false, env, NOW), null);
	});
});

describe("model lock", () => {
	it("forces the slots to the owner's models, tutor for vision, and drops overrides", () => {
		const locked = lockSettings({ version: 1, models: { strong: { model: { provider: "anthropic", id: "claude-opus-4-5" }, thinkingLevel: "high" } }, agent: { models: { extractor: { model: { provider: "openai", id: "x" } } } } } as never, env) as unknown as { models: Record<string, { model: { id: string }; thinkingLevel?: string }>; agent: { models: object } };
		assert.equal(locked.models.strong!.model.id, "claude-sonnet-5-5");
		assert.equal(locked.models.strong!.thinkingLevel, "high");
		assert.equal(locked.models.cheap!.model.id, "claude-haiku-5-5");
		assert.equal(locked.models.vision!.model.id, "claude-sonnet-5-5");
		assert.deepEqual(locked.agent.models, {});
		assert.equal((lockChatSettings({ model: { provider: "anthropic", id: "claude-opus-4-5" }, thinkingLevel: "low" } as { model?: unknown }, env) as { model?: unknown }).model, undefined);
	});
	it("refuses a model outside the list and one Pi cannot price", () => {
		assert.ok(guardBefore("anthropic:claude-opus-4-5", env));
		assert.ok(guardBefore("anthropic:claude-nonexistent-9", env));
		assert.equal(guardBefore(TUTOR, env), null);
		assert.equal(guardBefore(HELPER, env), null);
	});
	it("records each call once, priced from Pi's catalog", () => {
		guardAfter(TUTOR, { input: 1_000_000, output: 100_000, cacheRead: 0, cacheWrite: 0, cacheWrite1h: 0 } as never, env);
		const lines = fs.readFileSync(env.RENFY_USAGE_FILE!, "utf8").trim().split("\n").map((l) => JSON.parse(l));
		assert.equal(lines.length, 1);
		assert.ok(Math.abs(lines[0].usd - 3) < 1e-9);
	});
});

describe("stopping part-way", () => {
	it("a stopped call becomes the same notice, not a raw error, and the turn ends", async () => {
		write(ent({ anchor: new Date(Date.now() - 3 * 86_400_000).toISOString() }));
		spend(12, new Date().toISOString());
		installBudgetGuard(env);
		const process_ = process.env;
		process_.RENFY_ENTITLEMENT_FILE = env.RENFY_ENTITLEMENT_FILE;
		process_.RENFY_USAGE_FILE = env.RENFY_USAGE_FILE;
		try {
			const engine = piEngineForSpec({ provider: "anthropic", id: "claude-sonnet-5-5" });
			const stream = engine.streamFn(engine.model, { messages: [] } as never, {});
			const result = await stream.result();
			assert.equal(result.stopReason, "error");
			const text = turnErrorText(result.errorMessage)!;
			assert.match(text, /^You've used this month's tutoring\. Your tutoring comes back on \d+ \w+\./);
			assert.match(text, /ask Ujjwal to move you up to Daily\.$/);
		} finally {
			delete process_.RENFY_ENTITLEMENT_FILE;
			delete process_.RENFY_USAGE_FILE;
			installBudgetGuard({});
		}
	});
	it("the guard is not installed on the desktop", () => {
		assert.equal(installBudgetGuard({}), false);
		assert.equal(getEngineGuard(), undefined);
	});
});
