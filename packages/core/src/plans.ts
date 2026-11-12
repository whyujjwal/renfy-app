/**
 * Plans, budgets and billing periods for hosted Renfy. No imports: both the
 * gateway (Node, no build) and each person's Renfy process load this file.
 */
export const PLANS = ["trial", "steady", "daily", "own_key", "unlimited", "free"] as const;
export type Plan = (typeof PLANS)[number];
export const PAID_PLANS: readonly Plan[] = ["steady", "daily"];

export interface PlanConfig {
	/** Dollars of AI per period, by plan name (trial, steady, daily, free). */
	budgets: Record<string, number>;
	trialDays: number;
}
export const DEFAULT_BUDGETS: Record<string, number> = { trial: 3, steady: 10, daily: 20, free: 10 };
export const DEFAULT_ALLOWED_MODELS = "anthropic:claude-sonnet-5-5,anthropic:claude-haiku-5-5";

const DAY_MS = 24 * 60 * 60 * 1000;

export function planOf(value: unknown): Plan {
	return (PLANS as readonly unknown[]).includes(value) ? (value as Plan) : "trial";
}

/**
 * The plan a learner is on. With pricing off (free mode) anyone who is not on a paid, own key or
 * unlimited plan is on "free"; existing paid and own key learners keep theirs.
 */
export function effectivePlan(value: unknown, freeMode: boolean): Plan {
	const plan = planOf(value);
	if (!freeMode) return plan;
	return plan === "steady" || plan === "daily" || plan === "own_key" || plan === "unlimited" ? plan : "free";
}

export function parseBudgets(text: string | undefined): Record<string, number> {
	const out = { ...DEFAULT_BUDGETS };
	for (const part of (text ?? "").split(",").map((s) => s.trim()).filter(Boolean)) {
		const [name, value] = part.split("=").map((s) => s.trim());
		const n = Number(value);
		if (!name || !["trial", "steady", "daily", "free"].includes(name) || value === "" || !Number.isFinite(n) || n < 0) {
			throw new Error(`RENFY_PLAN_BUDGETS has a bad entry "${part}". Use for example trial=3,steady=10,daily=20,free=10.`);
		}
		out[name] = n;
	}
	return out;
}

/** The first model teaches, the second helps (and reads images with the tutor model). */
export function parseAllowedModels(text: string | undefined): { tutor: string; helper: string } {
	const parts = (text || DEFAULT_ALLOWED_MODELS).split(",").map((s) => s.trim()).filter(Boolean);
	if (parts.length !== 2 || parts.some((p) => !p.includes(":"))) {
		throw new Error("RENFY_ALLOWED_MODELS needs two models as provider:id, tutor first then helper.");
	}
	return { tutor: parts[0]!, helper: parts[1]! };
}

/** Add whole months in UTC to the anchor, always from the anchor's own day, clamped to the month's last day. */
export function addMonthsUtc(anchorIso: string, months: number): number {
	const a = new Date(anchorIso);
	const first = Date.UTC(a.getUTCFullYear(), a.getUTCMonth() + months, 1);
	const target = new Date(first);
	const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
	return Date.UTC(target.getUTCFullYear(), target.getUTCMonth(), Math.min(a.getUTCDate(), last), a.getUTCHours(), a.getUTCMinutes(), a.getUTCSeconds(), a.getUTCMilliseconds());
}

export function budgetFor(plan: Plan, cfg: PlanConfig): number | null {
	if (plan === "own_key" || plan === "unlimited") return null;
	return cfg.budgets[plan] ?? 0;
}

export interface Period {
	/** Epoch ms. */
	start: number;
	end: number;
	/** null = no budget. A finished trial has 0. */
	budgetUsd: number | null;
	/** A trial past its last day: nothing more until the owner moves the person to a plan. */
	ended: boolean;
}

export function periodFor(plan: Plan, anchorIso: string, nowMs: number, cfg: PlanConfig): Period {
	const anchor = Date.parse(anchorIso);
	if (plan === "trial") {
		const end = anchor + cfg.trialDays * DAY_MS;
		const ended = nowMs >= end;
		return { start: anchor, end, budgetUsd: ended ? 0 : (cfg.budgets.trial ?? 0), ended };
	}
	const budgetUsd = budgetFor(plan, cfg);
	if (budgetUsd === null) return { start: anchor, end: Number.POSITIVE_INFINITY, budgetUsd: null, ended: false };
	let k = Math.max(0, (new Date(nowMs).getUTCFullYear() - new Date(anchor).getUTCFullYear()) * 12 + new Date(nowMs).getUTCMonth() - new Date(anchor).getUTCMonth() - 1);
	while (addMonthsUtc(anchorIso, k + 1) <= nowMs) k++;
	while (k > 0 && addMonthsUtc(anchorIso, k) > nowMs) k--;
	return { start: addMonthsUtc(anchorIso, k), end: addMonthsUtc(anchorIso, k + 1), budgetUsd, ended: false };
}

/** Steady to Daily (and back) keeps the date, so this month's spend carries. Anything else starts fresh. */
export function anchorAfterChange(from: Plan, to: Plan, anchorIso: string, nowIso: string): string {
	return PAID_PLANS.includes(from) && PAID_PLANS.includes(to) ? anchorIso : nowIso;
}

/** What the gateway writes for a person's process. */
export interface Entitlement {
	plan: Plan;
	anchor: string;
	/** Whether this process holds the shared AI key (and so is budgeted and locked). */
	sharedKey: boolean;
	budgets: Record<string, number>;
	trialDays: number;
	allowedModels: { tutor: string; helper: string };
	ownerName: string;
	finishAllowanceUsd: number;
	sessionGraceMinutes: number;
	unpricedCallUsd: number;
	updatedAt: string;
}
