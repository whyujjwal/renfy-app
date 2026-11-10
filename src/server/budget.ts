/**
 * Hosted budgets and the model lock (Renfy). Active only when the gateway
 * started this process with RENFY_ENTITLEMENT_FILE; otherwise (desktop, tests,
 * a hosted process the new gateway did not start) every function here is a
 * no-op. The gateway writes the entitlement file, this process reads it fresh
 * (by mtime) and appends every model call to the spend ledger.
 */
import * as fs from "node:fs";
import { appendLedger, readLedger, sumLedger, type LedgerLine } from "../../hosting/ledger.ts";
import { budgetFor, periodFor, type Entitlement } from "../../hosting/plans.ts";
import { randomUUID } from "node:crypto";
import type { Usage } from "@earendil-works/pi-ai";
import { setEngineGuard } from "../agent/models.ts";
import { callCost } from "./pricing.ts";
import type { ModelSlot, UserSettings } from "../core/settings.ts";
import { budgetNotice, type BudgetNotice, type BudgetState, type PublicBudget } from "../core/budget.ts";

type Env = Record<string, string | undefined>;

export type BudgetInfo =
	| { active: false }
	| {
			active: true;
			state: BudgetState;
			/** Budgets and the lock apply (the shared AI key is in use). */
			limited: boolean;
			entitlement?: Entitlement;
			spentUsd: number;
			budgetUsd: number | null;
			ended: boolean;
			resetsAtMs: number | null;
	  };

export type Work = "turn" | "job" | "compaction" | "extraction" | "design" | "review";

const cache = new Map<string, { mtime: number; entitlement: Entitlement | null }>();
export function readEntitlement(file: string): Entitlement | null {
	try {
		const mtime = fs.statSync(file).mtimeMs;
		const hit = cache.get(file);
		if (hit && hit.mtime === mtime) return hit.entitlement;
		const parsed = JSON.parse(fs.readFileSync(file, "utf8")) as Entitlement;
		const ok = parsed && typeof parsed.plan === "string" && typeof parsed.anchor === "string" && parsed.allowedModels?.tutor && parsed.allowedModels?.helper;
		const entitlement = ok ? parsed : null;
		cache.set(file, { mtime, entitlement });
		return entitlement;
	} catch {
		return null;
	}
}

/** Ledger read incrementally: only the bytes added since last time. */
const ledgers = new Map<string, { size: number; lines: LedgerLine[] }>();
function ledgerLines(file: string): LedgerLine[] {
	let size = 0;
	try {
		size = fs.statSync(file).size;
	} catch {
		return [];
	}
	const hit = ledgers.get(file);
	if (hit && hit.size === size) return hit.lines;
	const lines = readLedger(file);
	ledgers.set(file, { size, lines });
	return lines;
}

export function budgetInfo(env: Env = process.env, now: number = Date.now()): BudgetInfo {
	const file = env.RENFY_ENTITLEMENT_FILE;
	if (!file) return { active: false };
	const entitlement = readEntitlement(file);
	// Fail closed: the gateway said there would be limits but they cannot be read.
	if (!entitlement) return { active: true, state: "unavailable", limited: true, spentUsd: 0, budgetUsd: 0, ended: false, resetsAtMs: null };
	if (!entitlement.sharedKey || entitlement.plan === "unlimited") return { active: true, state: "ok", limited: false, entitlement, spentUsd: 0, budgetUsd: null, ended: false, resetsAtMs: null };
	const cfg = { budgets: entitlement.budgets, trialDays: entitlement.trialDays };
	const period = periodFor(entitlement.plan, entitlement.anchor, now, cfg);
	const budget = budgetFor(entitlement.plan, cfg);
	if (budget === null) return { active: true, state: "ok", limited: true, entitlement, spentUsd: 0, budgetUsd: null, ended: false, resetsAtMs: null };
	const usageFile = env.RENFY_USAGE_FILE;
	const spentUsd = usageFile ? sumLedger(ledgerLines(usageFile), period.start, period.end) : 0;
	// An ended trial: new work stops, but a session in progress finishes up to the trial's own budget plus the allowance.
	const ceiling = (period.ended ? budget : period.budgetUsd ?? budget);
	const state: BudgetState = spentUsd >= ceiling + entitlement.finishAllowanceUsd ? "stopped" : period.ended || spentUsd >= ceiling ? "used" : "ok";
	return { active: true, state, limited: true, entitlement, spentUsd, budgetUsd: ceiling, ended: period.ended, resetsAtMs: entitlement.plan === "trial" ? null : period.end };
}

function comesBackLabel(ms: number | null): string | null {
	return ms === null ? null : new Date(ms).toLocaleDateString("en-GB", { day: "numeric", month: "long" });
}

export function noticeFor(info: BudgetInfo): BudgetNotice | null {
	if (!info.active || info.state === "ok") return null;
	return budgetNotice({
		plan: info.entitlement?.plan ?? "trial",
		ended: info.ended,
		comesBack: comesBackLabel(info.resetsAtMs),
		ownerName: info.entitlement?.ownerName ?? "",
		state: info.state,
	});
}

/** The learner-facing view. Percent and dates only. */
export function publicBudget(env: Env = process.env, now: number = Date.now()): PublicBudget | undefined {
	const info = budgetInfo(env, now);
	if (!info.active) return undefined;
	const notice = noticeFor(info);
	const percent = info.budgetUsd === null ? null : info.ended ? 100 : info.budgetUsd > 0 ? Math.min(100, Math.floor((info.spentUsd / info.budgetUsd) * 100)) : 100;
	return {
		state: info.state,
		plan: info.entitlement?.plan ?? "trial",
		locked: info.limited,
		percentUsed: percent,
		comesBack: comesBackLabel(info.resetsAtMs),
		ownerName: info.entitlement?.ownerName ?? "",
		...(info.entitlement?.plan === "trial" && info.limited && !info.ended
			? { trialEnds: comesBackLabel(Date.parse(info.entitlement.anchor) + info.entitlement.trialDays * 86_400_000) ?? "" }
			: {}),
		...(info.limited && info.entitlement ? { models: info.entitlement.allowedModels } : {}),
		...(notice ? { notice } : {}),
	};
}

export interface Refusal {
	code: "budget_used" | "budget_unavailable";
	status: 402;
	error: string;
	notice: BudgetNotice;
}

/**
 * Is new work allowed? "ok": yes. "used": only a turn, job or compaction that
 * belongs to a session in progress (activity within the grace window).
 * "stopped": nothing. Reading and settings are never gated.
 */
export const refusalText = (r: Refusal): string => noticeText(r.notice);

export function admit(work: Work, sessionOpen: boolean, env: Env = process.env, now: number = Date.now()): Refusal | null {
	const info = budgetInfo(env, now);
	if (!info.active || !info.limited || info.state === "ok") return null;
	if (info.state === "used" && sessionOpen && (work === "turn" || work === "job" || work === "review" || work === "compaction")) return null;
	const notice = noticeFor(info)!;
	return { code: info.state === "unavailable" ? "budget_unavailable" : "budget_used", status: 402, error: notice.title, notice };
}

/** The 402 for creating a chat while tutoring is used up, so a refused start leaves no empty session behind. Null when allowed (always on the desktop). */
export function newChatRefusal(env: Env = process.env, now: number = Date.now()): Response | null {
	const refusal = admit("turn", false, env, now);
	return refusal ? Response.json({ error: refusal.error, code: refusal.code, notice: refusal.notice }, { status: refusal.status }) : null;
}

/** True when the chat had activity within the grace window. */
export function sessionIsOpen(updatedAtIso: string | undefined, env: Env = process.env, now: number = Date.now()): boolean {
	const info = budgetInfo(env, now);
	const minutes = info.active ? info.entitlement?.sessionGraceMinutes ?? 30 : 30;
	const t = updatedAtIso ? Date.parse(updatedAtIso) : NaN;
	return Number.isFinite(t) && now - t <= minutes * 60_000;
}

/** A chat is a session in progress only once the learner has spoken in it and it was active within the grace window. A brand-new empty chat is a new start. */
export function chatInProgress(chat: { updatedAt?: string; messages?: readonly { role?: string }[] } | null | undefined, env: Env = process.env, now: number = Date.now()): boolean {
	return Boolean(chat?.messages?.some((m) => m.role === "user")) && sessionIsOpen(chat?.updatedAt, env, now);
}

// ---- the model lock ------------------------------------------------------

export function lockOf(env: Env = process.env): { tutor: string; helper: string } | null {
	const info = budgetInfo(env);
	return info.active && info.limited && info.entitlement ? info.entitlement.allowedModels : null;
}
export const splitModel = (id: string) => ({ provider: id.slice(0, id.indexOf(":")), id: id.slice(id.indexOf(":") + 1) });

export function modelAllowed(modelId: string, env: Env = process.env): boolean {
	const lock = lockOf(env);
	return !lock || modelId === lock.tutor || modelId === lock.helper;
}

/** The settings record with the slots forced to the owner's models and every role override dropped. */
export function lockSettings(record: UserSettings | null, env: Env = process.env): UserSettings | null {
	const lock = lockOf(env);
	if (!lock || !record) return record;
	const slot = (id: string, prev: ModelSlot | undefined): ModelSlot => ({ ...prev, model: splitModel(id) });
	const models = record.models ?? {};
	return {
		...record,
		models: { ...models, strong: slot(lock.tutor, models.strong), cheap: slot(lock.helper, models.cheap), vision: slot(lock.tutor, models.vision) },
		agent: { ...(record.agent ?? {}), models: {} },
	};
}

/** A chat's own model pick is dropped under the lock. */
export function lockChatSettings<S extends { model?: unknown } | undefined>(chat: S, env: Env = process.env): S {
	if (!lockOf(env) || !chat) return chat;
	const { model: _model, ...rest } = chat as { model?: unknown };
	return rest as S;
}

/** The model picker's list, cut to the owner's two models when the lock applies. */
export function lockCatalog<C extends { models: { provider: string; id: string }[] }>(catalog: C, env: Env = process.env): C {
	return lockOf(env) ? { ...catalog, models: catalog.models.filter((m) => modelAllowed(`${m.provider}:${m.id}`, env)) } : catalog;
}

export const MODEL_LOCK_ERROR = "Tutoring uses the models your plan includes. That choice can't be changed here.";

// ---- recording and the engine guard -------------------------------------

export interface CallTokens { input: number; output: number; cacheRead: number; cacheWrite: number; cacheWrite1h?: number }

/** The ledger charge for a call. Unpriceable calls cost the fixed fallback and are marked estimated. */
export function chargeFor(price: number | null, fallbackUsd: number): { usd: number; estimated: boolean } {
	return price === null ? { usd: fallbackUsd, estimated: true } : { usd: price, estimated: false };
}

export function recordSpend(line: Omit<LedgerLine, "at"> & { at?: string }, env: Env = process.env): void {
	const file = env.RENFY_USAGE_FILE;
	if (!env.RENFY_ENTITLEMENT_FILE || !file) return;
	appendLedger(file, { at: new Date().toISOString(), ...line });
}

export class BudgetStopError extends Error {
	constructor(message: string) {
		super(message);
		this.name = "BudgetStopError";
	}
}

/** The notice as one readable paragraph. */
export function noticeText(n: BudgetNotice): string {
	return `${n.title}. ${n.body} ${n.ask}`;
}

const NOTICE_STARTS = ["You've used this month's tutoring", "You've used your trial tutoring", "Your free trial has ended", "Tutoring is not available right now"];
/** The turn error handler's question: did the budget stop this call? If so, the learner reads the notice itself. */
export function turnErrorText(error: unknown): string | null {
	const text = error instanceof Error ? error.message : String(error ?? "");
	return error instanceof BudgetStopError || NOTICE_STARTS.some((t) => text.startsWith(t)) ? text : null;
}

/** What a model call may do right now, or the error that refuses it. */
export function guardBefore(modelId: string, env: Env = process.env): Error | null {
	const info = budgetInfo(env);
	if (!info.active || !info.limited) return null;
	if (!modelAllowed(modelId, env)) return new Error(MODEL_LOCK_ERROR);
	// Fail closed on a model Pi cannot price: no spend could be counted.
	if (callCost({ inputTokens: 1, outputTokens: 1 }, modelId) === null) return new Error("Tutoring isn't available right now. Please tell the person who invited you.");
	if (info.state === "stopped" || info.state === "unavailable") return new BudgetStopError(noticeText(noticeFor(info)!));
	return null;
}

export function guardAfter(modelId: string, usage: Usage, env: Env = process.env): void {
	const info = budgetInfo(env);
	if (!info.active || !info.limited) return;
	if (!usage.input && !usage.output && !usage.cacheRead && !usage.cacheWrite) return;
	const price = callCost({ inputTokens: usage.input, outputTokens: usage.output, cacheReadTokens: usage.cacheRead, cacheWriteTokens: usage.cacheWrite, cacheWrite1hTokens: usage.cacheWrite1h ?? 0 }, modelId);
	const charge = chargeFor(price, info.entitlement?.unpricedCallUsd ?? 0.1);
	if (charge.estimated) console.warn(`[budget] ${modelId}: call could not be priced, charged the fixed amount`);
	recordSpend({
		id: randomUUID(), kind: "model", model: modelId, usd: charge.usd, ...(charge.estimated ? { estimated: true } : {}),
		tokens: { input: usage.input, output: usage.output, cacheRead: usage.cacheRead, cacheWrite: usage.cacheWrite },
	}, env);
}

/** Installs the guard only when the gateway asked for limits. Anywhere else (desktop, tests) nothing is installed. */
export function installBudgetGuard(env: Env = process.env): boolean {
	if (!env.RENFY_ENTITLEMENT_FILE) {
		setEngineGuard(undefined);
		return false;
	}
	setEngineGuard({ before: (id) => guardBefore(id, env), after: (id, usage) => guardAfter(id, usage, env) });
	return true;
}

/** A 403 for a settings write that names a model outside the lock, or null. Walks any slot, role override or chat model. */
export function lockWriteRefusal(settings: unknown, env: Env = process.env): Response | null {
	if (!lockOf(env)) return null;
	const bad = (value: unknown): boolean => {
		if (!value || typeof value !== "object") return false;
		const m = (value as { model?: { provider?: unknown; id?: unknown } }).model;
		if (m && typeof m.provider === "string" && typeof m.id === "string" && !modelAllowed(`${m.provider}:${m.id}`, env)) return true;
		return Object.values(value as object).some((v) => v && typeof v === "object" && !Array.isArray(v) && bad(v));
	};
	return bad(settings) ? Response.json({ error: MODEL_LOCK_ERROR, code: "model_locked" }, { status: 403 }) : null;
}
